import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getManaCaptures, isDivinerWorkingState } from '../manaSystem.js';
import { getJobWarnings } from '../jobWarnings.js';
import { JOBS } from '../../data/jobs.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { formatNumber } from '../../utils/formatNumber.js';
import { RESOURCES } from '../../data/resources.js';
import { createInitialVillages, describeFriendlyCondition } from '../../data/villages.js';
import { SPECIES } from '../../data/species.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import type { WorldState } from '../../types/worldState.js';

/** A world with diviners and the huts to house them, and an aether pool. */
const divinerWorld = (
  diviners: number,
  pool: number,
  extra: Parameters<typeof createTestWorld>[0] = {},
): WorldState => {
  const world = createTestWorld({
    population: 10,
    buildings: Array.from({ length: diviners }, () => 'scrying_pavilion'),
    workers: { 'diviner': diviners },
    researchedTechs: ['diviner_dedication', 'divination_heavens', 'divination_deep'],
    ...extra,
  });

  world.worldMana = pool;
  world.lastPulseTime = 1e9;
  world.prestige.boostPreferences = {
    'diviner': { divination_heavens: true, divination_deep: true },
  };

  return world;
};

const SHAMAN_PULL = JOBS['shaman']!.aetherPull!;
const DIVINER_PULL = JOBS['diviner']!.aetherPull!;

describe('Diviner Dedication', () => {
  it('shows and researches only while the world wears the Diviner\'s Staff', () => {
    expect.assertions(4);
    const bare = new GameEngine(createTestWorld({ resources: { research: 1e9, scientific_influence: 1e12 } }));

    expect(bare.canResearch('diviner_dedication')).toBe(false);
    expect(bare.researchTechnology('diviner_dedication')).toBe(false);

    const world = createTestWorld({ researchedTechs: ['salon'], resources: { research: 1e9, scientific_influence: 1e12 } });
    world.equipment = { 'proto_diviners_staff': 1 };
    const engine = new GameEngine(world);

    expect(engine.canResearch('diviner_dedication')).toBe(true);
    expect(engine.researchTechnology('diviner_dedication')).toBe(true);
  });

  it('costs research and scientific influence, each 2.5x the last per level', () => {
    expect.assertions(8);
    const divinerTech = TECHNOLOGIES['diviner_dedication'];
    const world = createTestWorld({ researchedTechs: ['salon'], resources: { research: 1e9, scientific_influence: 1e12 } });
    world.equipment = { 'proto_diviners_staff': 1 };
    const engine = new GameEngine(world);

    engine.researchTechnology('diviner_dedication');

    const state = engine.getState();

    expect(state.resources.research).toBeCloseTo(1e9 - divinerTech.researchCost, 3);
    expect(state.resources.scientific_influence).toBeCloseTo(1e12 - divinerTech.materialCost!.scientific_influence, 3);
    expect(engine.getTechLevel('diviner_dedication')).toBe(1);
    expect(engine.getTechResearchCost('diviner_dedication')).toBeCloseTo(divinerTech.researchCost * divinerTech.scaleFactor!, 6);

    const before = { ...state.resources };

    engine.researchTechnology('diviner_dedication');

    expect(engine.getTechLevel('diviner_dedication')).toBe(2);
    expect(before.research - state.resources.research).toBeCloseTo(divinerTech.researchCost * divinerTech.scaleFactor!, 6);
    expect(before.scientific_influence - state.resources.scientific_influence)
      .toBeCloseTo(divinerTech.materialCost!.scientific_influence * divinerTech.scaleFactor!, 3);
    expect(engine.canAffordResearch('diviner_dedication')).toBe(true);
  });

  it('cannot be bought without the influence', () => {
    expect.assertions(1);
    const divinerTech = TECHNOLOGIES['diviner_dedication'];
    const world = createTestWorld({ researchedTechs: ['salon'], resources: { research: 1e9, scientific_influence: divinerTech.materialCost!.scientific_influence - 1 } });
    world.equipment = { 'proto_diviners_staff': 1 };

    expect(new GameEngine(world).canAffordResearch('diviner_dedication')).toBe(false);
  });

  it('leads to two divinations, researched like any tech, and allows a Scrying Pavilion per level', () => {
    expect.assertions(5);
    const world = createTestWorld({ researchedTechs: ['salon'], resources: { research: 1e9, scientific_influence: 1e12 } });
    world.equipment = { 'proto_diviners_staff': 1 };
    const engine = new GameEngine(world);

    expect(engine.canResearch('divination_heavens')).toBe(false);

    engine.researchTechnology('diviner_dedication');

    expect(engine.researchTechnology('divination_heavens')).toBe(true);
    expect(engine.researchTechnology('divination_deep')).toBe(true);
    expect(engine.getState().unlockedBuildings).toContain('scrying_pavilion');
    expect(engine.getBoostTargets('diviner')?.targets.map((t) => t.techId))
      .toEqual(['divination_heavens', 'divination_deep']);
  });
});

describe('the diviner', () => {
  it('pulls aether alongside the shamans, in job priority order', () => {
    expect.assertions(4);
    const pool = 100;
    const first = divinerWorld(1, pool, {
      workers: { 'diviner': 1, shaman: 1 },
      buildings: ['scrying_pavilion', 'shaman_hut'],
      jobOrder: ['diviner', 'shaman'],
    });
    first.prestige.boostPreferences = { 'diviner': { divination_heavens: true, divination_deep: false } };
    const captures = getManaCaptures(first);

    expect(captures.get('diviner')).toBeCloseTo(DIVINER_PULL * pool, 8);
    expect(captures.get('shaman')).toBeCloseTo(SHAMAN_PULL * (pool - DIVINER_PULL * pool), 8);

    const second = divinerWorld(1, pool, {
      workers: { 'diviner': 1, shaman: 1 },
      buildings: ['scrying_pavilion', 'shaman_hut'],
      jobOrder: ['shaman', 'diviner'],
    });

    second.prestige.boostPreferences = { 'diviner': { divination_heavens: true, divination_deep: false } };

    expect(getManaCaptures(second).get('shaman')).toBeCloseTo(SHAMAN_PULL * pool, 8);
    expect(getManaCaptures(second).get('diviner')).toBeCloseTo(DIVINER_PULL * (pool - SHAMAN_PULL * pool), 8);
  });

  describe('species for a required-stat job', () => {
    /** Assign one worker to `jobId` with `free` people of each listed species, and report who took it. */
    const staffed = (jobId: string, building: string, free: Record<string, number>): Record<string, number> => {
      const world = createTestWorld({
        population: 10,
        buildings: [building],
        species: Object.fromEntries(SPECIES.map((species) => [species.id, species.baseStats])),
      });

      for (const id of Object.keys(world.species)) {
        world.species[id]!.count = free[id] ?? 0;
      }

      const engine = new GameEngine(world);

      engine.assignWorkers(jobId, 1);

      return engine.getState().jobs[jobId]!.species;
    };

    it('prefers a species that meets the stat over one that does not', () => {
      expect.assertions(1);

      expect(staffed('diviner', 'scrying_pavilion', { human: 5, elf: 5 })).toEqual({ elf: 1 });
    });

    it('ranks the species that meet it by that stat first', () => {
      expect.assertions(2);

      expect(staffed('diviner', 'scrying_pavilion', { elf: 5, gnome: 5 })).toEqual({ elf: 1 });
      expect(staffed('compactor', 'compactor_hut', { elf: 5, gnome: 5 })).toEqual({ gnome: 1 });
    });

    it('still fills the job when only species below the minimum remain', () => {
      expect.assertions(2);

      expect(staffed('diviner', 'scrying_pavilion', { human: 5 })).toEqual({ human: 1 });
      expect(staffed('shaman', 'shaman_hut', { human: 5 })).toEqual({ human: 1 });
    });
  });

  it('works only while each diviner captures at least its need', () => {
    expect.assertions(4);
    const enough = JOBS['diviner']!.aetherNeed!.need / DIVINER_PULL;

    expect(isDivinerWorkingState(divinerWorld(1, enough + 1))).toBe(true);
    expect(isDivinerWorkingState(divinerWorld(1, enough - 1))).toBe(false);
    expect(isDivinerWorkingState(divinerWorld(1, 0))).toBe(false);
    expect(isDivinerWorkingState(divinerWorld(0, 1000))).toBe(false);
  });

  it('warns while starved, and not while working', () => {
    expect.assertions(2);
    const starved = getJobWarnings(divinerWorld(1, 0)).filter((w) => w.kind === 'starved_diviner');
    const working = getJobWarnings(divinerWorld(1, 1000)).filter((w) => w.kind === 'starved_diviner');

    expect(starved).toEqual([{ kind: 'starved_diviner', jobId: 'diviner' }]);
    expect(working).toEqual([]);
  });

  it('draws the pool down by what the diviners capture', () => {
    expect.assertions(1);
    const engine = new GameEngine(divinerWorld(2, 100));

    engine.runTicks(1);

    expect(engine.getWorldMana()).toBeLessThan(100);
  });

  describe('divination time', () => {
    it('builds one second per second while working', () => {
      expect.assertions(1);
      const engine = new GameEngine(divinerWorld(1, 1000));

      engine.runTicks(5 * TICKS_PER_SECOND);

      expect(engine.getState().resources.divination_time).toBeCloseTo(5, 6);
    });

    it('does not build while the diviners are starved', () => {
      expect.assertions(1);
      const engine = new GameEngine(divinerWorld(1, 0));

      engine.runTicks(5 * TICKS_PER_SECOND);

      expect(engine.getState().resources.divination_time).toBe(0);
    });
  });

  describe('boosts', () => {
    const rate = (engine: GameEngine, resource: 'geo_knowledge' | 'copper'): number =>
      engine.getTickRates()[resource];

    it('lifts astronomers and explorers, and rare miners, by each divination\'s per-diviner rate', () => {
      expect.assertions(2);
      const workers = { astronomer: 1, explorer: 1, copper_miner: 1 };
      const plain = new GameEngine(createTestWorld({ population: 10, workers }));
      const boosted = new GameEngine(divinerWorld(1, 1000, { workers: { ...workers, 'diviner': 1 } }));

      const byTech = JOBS['diviner']!.boosts!.byTech as Record<string, Record<string, number>>;

      expect(rate(boosted, 'copper') / rate(plain, 'copper')).toBeCloseTo(1 + byTech['divination_deep']!['copper_miner']!, 6);
      // Astronomer and explorer both lift geo_knowledge by the same rate.
      expect(rate(boosted, 'geo_knowledge') / rate(plain, 'geo_knowledge'))
        .toBeCloseTo(1 + byTech['divination_heavens']!['explorer']!, 6);
    });

    it('lifts nothing while starved or while the divination is off', () => {
      expect.assertions(2);
      const workers = { copper_miner: 1, 'diviner': 1 };
      const plain = new GameEngine(createTestWorld({ population: 10, workers: { copper_miner: 1 } }));
      const starved = new GameEngine(divinerWorld(1, 0, { workers }));
      const off = divinerWorld(1, 1000, { workers });

      off.prestige.boostPreferences = { 'diviner': { divination_deep: false } };

      expect(rate(starved, 'copper')).toBeCloseTo(rate(plain, 'copper'), 8);
      expect(rate(new GameEngine(off), 'copper')).toBeCloseTo(rate(plain, 'copper'), 8);
    });
  });
});

describe('village 5', () => {
  const geoWorld = (diviners: number, pool: number, time = 0): GameEngine => {
    const world = divinerWorld(diviners, pool, { resources: { geo_knowledge: 1e9, divination_time: time } });

    for (const village of world.exploration.villages) {
      if (village.id !== 'village-5') {village.status = 'friendly';}
    }

    return new GameEngine(world);
  };

  const status = (engine: GameEngine) => engine.getVillages().find((v) => v.id === 'village-5')?.status;

  it('stays hidden past its threshold until the divination time is present', () => {
    expect.assertions(2);
    const short = geoWorld(0, 1000, 300 - 1);
    short.runTicks(5);

    expect(status(short)).toBe('undiscovered');

    const enough = geoWorld(0, 1000, 300);
    enough.runTicks(5);

    expect(status(enough)).not.toBe('undiscovered');
  });

  it('is not spent by finding the village', () => {
    expect.assertions(1);
    const engine = geoWorld(0, 0, 300);
    engine.runTicks(5);

    expect(engine.getState().resources.divination_time).toBe(300);
  });

  it('has a discovery hint on every village, and village 5 hints at something else', () => {
    expect.assertions(2);
    const villages = createInitialVillages();

    expect(villages.every((v) => v.discoveryHint.length > 0)).toBe(true);
    expect(villages[4]?.discoveryHint).not.toBe(villages[3]?.discoveryHint);
  });
});

describe('village 6', () => {
  const village6 = () => createInitialVillages().find((v) => v.id === 'village-6')!;
  const village5 = () => createInitialVillages().find((v) => v.id === 'village-5')!;
  const oilNeeded = () => village6().friendlyRequiresResources!['infused_oil']!;
  const timeNeeded = () => village6().requiresResources!['divination_time']!;

  // Every other village is friendly; village 6 is discovered-eligible by
  // geo-knowledge and holds the given divination time and infused oil, with
  // influence far past its friendly threshold.
  const world6 = (time: number, oil: number, discovered = false): GameEngine => {
    const world = divinerWorld(0, 1000, {
      researchedTechs: ['aether_infusion'],
      resources: {
        geo_knowledge: 1e9,
        divination_time: time,
        infused_oil: oil,
        cultural_influence: village6().friendlyThreshold * 2,
      },
    });

    for (const village of world.exploration.villages) {
      if (village.id !== 'village-6') {
        village.status = 'friendly';
      } else if (discovered) {
        village.status = 'discovered';
      }
    }

    return new GameEngine(world);
  };

  const status = (engine: GameEngine) => engine.getVillages().find((v) => v.id === 'village-6')?.status;

  it('follows village 5 in the catalog with its hint and a 15x influence cost', () => {
    expect.assertions(3);
    const villages = createInitialVillages();

    expect(villages.findIndex((v) => v.id === village6().id))
      .toBe(villages.findIndex((v) => v.id === village5().id) + 1);
    expect(village6().discoveryHint).toBe(village5().discoveryHint);
    expect(village6().friendlyThreshold).toBe(village5().friendlyThreshold * 15);
  });

  it('words the oil requirement into its friendly condition, and leaves plain villages without one', () => {
    expect.assertions(3);
    const oil = RESOURCES['infused_oil']!.name;

    expect(describeFriendlyCondition(village6())).toContain(`${formatNumber(oilNeeded())} ${oil}`);
    expect(describeFriendlyCondition(village6())).toContain('while holding');
    expect(describeFriendlyCondition(village5())).not.toContain('holding');
  });

  it('is found on divination time alone, without needing infused oil', () => {
    expect.assertions(2);
    const short = world6(timeNeeded() - 1, oilNeeded());
    short.runTicks(1);

    expect(status(short)).toBe('undiscovered');

    const enough = world6(timeNeeded(), 0);
    enough.runTicks(1);

    expect(status(enough)).not.toBe('undiscovered');
  });

  it('turns friendly only while the infused oil is held', () => {
    expect.assertions(2);
    const short = world6(timeNeeded(), oilNeeded() - 1, true);
    short.runTicks(1);

    expect(status(short)).toBe('discovered');

    const enough = world6(timeNeeded(), oilNeeded(), true);
    enough.runTicks(1);

    expect(status(enough)).toBe('friendly');
  });

  it('does not spend the infused oil when it turns friendly', () => {
    expect.assertions(1);
    const engine = world6(timeNeeded(), oilNeeded(), true);
    engine.runTicks(1);

    expect(engine.getState().resources.infused_oil).toBe(oilNeeded());
  });
});

describe('the diviner aether pull rate', () => {
  it('grows by consumptionPerExtraTarget for each divination past the first', () => {
    expect.assertions(3);
    const extra = JOBS['diviner']!.targetConfig!.consumptionPerExtraTarget;
    const pool = 100;
    const pull = (prefs: Record<string, boolean>): number => {
      const world = divinerWorld(1, pool);
      world.prestige.boostPreferences = { 'diviner': prefs };

      return getManaCaptures(world).get('diviner') ?? 0;
    };
    const one = pull({ divination_heavens: true, divination_deep: false });
    const two = pull({ divination_heavens: true, divination_deep: true });

    expect(one).toBeCloseTo(DIVINER_PULL * pool, 8);
    expect(two / one).toBeCloseTo(1 + extra, 8);
    expect(new GameEngine(divinerWorld(1, pool)).getBoostTargets('diviner')?.aetherPullMultiplier)
      .toBeCloseTo(1 + extra, 8);

  });
});
