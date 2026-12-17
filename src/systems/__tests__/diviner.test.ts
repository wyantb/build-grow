import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getManaCaptures, isDivinerWorkingState } from '../manaSystem.js';
import { getJobWarnings } from '../jobWarnings.js';
import {
  DIVINATION_DEEP_TECH_ID,
  DIVINATION_HEAVENS_TECH_ID,
  DIVINER_AETHER_NEED,
  DIVINER_BUILDING_ID,
  DIVINER_EQUIPMENT_ID,
  DIVINER_JOB_ID,
  DIVINER_PULL_RATE,
  DIVINER_TECH_BASE_COST,
  DIVINER_TECH_COST_MULTIPLIER,
  DIVINER_TECH_ID,
  DIVINER_TECH_INFLUENCE_COST,
  VILLAGE_5_DIVINATION_TIME,
} from '../../data/divination.js';
import { MANA_PULL_RATE } from '../../data/mana.js';
import { createInitialVillages } from '../../data/villages.js';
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
    buildings: Array.from({ length: diviners }, () => DIVINER_BUILDING_ID),
    workers: { [DIVINER_JOB_ID]: diviners },
    researchedTechs: [DIVINER_TECH_ID, DIVINATION_HEAVENS_TECH_ID, DIVINATION_DEEP_TECH_ID],
    ...extra,
  });

  world.worldMana = pool;
  world.lastPulseTime = 1e9;
  world.prestige.boostPreferences = {
    [DIVINER_JOB_ID]: { [DIVINATION_HEAVENS_TECH_ID]: true, [DIVINATION_DEEP_TECH_ID]: true },
  };

  return world;
};

describe('Diviner Dedication', () => {
  it('shows and researches only while the world wears the Diviner\'s Staff', () => {
    expect.assertions(4);
    const bare = new GameEngine(createTestWorld({ resources: { research: 1e9, scientific_influence: 1e12 } }));

    expect(bare.canResearch(DIVINER_TECH_ID)).toBe(false);
    expect(bare.researchTechnology(DIVINER_TECH_ID)).toBe(false);

    const world = createTestWorld({ resources: { research: 1e9, scientific_influence: 1e12 } });
    world.equipment = { [DIVINER_EQUIPMENT_ID]: 1 };
    const engine = new GameEngine(world);

    expect(engine.canResearch(DIVINER_TECH_ID)).toBe(true);
    expect(engine.researchTechnology(DIVINER_TECH_ID)).toBe(true);
  });

  it('costs research and scientific influence, each 2.5x the last per level', () => {
    expect.assertions(8);
    const world = createTestWorld({ resources: { research: 1e9, scientific_influence: 1e12 } });
    world.equipment = { [DIVINER_EQUIPMENT_ID]: 1 };
    const engine = new GameEngine(world);

    engine.researchTechnology(DIVINER_TECH_ID);

    const state = engine.getState();

    expect(state.resources.research).toBeCloseTo(1e9 - DIVINER_TECH_BASE_COST, 3);
    expect(state.resources.scientific_influence).toBeCloseTo(1e12 - DIVINER_TECH_INFLUENCE_COST, 3);
    expect(engine.getTechLevel(DIVINER_TECH_ID)).toBe(1);
    expect(engine.getTechResearchCost(DIVINER_TECH_ID)).toBeCloseTo(DIVINER_TECH_BASE_COST * DIVINER_TECH_COST_MULTIPLIER, 6);

    const before = { ...state.resources };

    engine.researchTechnology(DIVINER_TECH_ID);

    expect(engine.getTechLevel(DIVINER_TECH_ID)).toBe(2);
    expect(before.research - state.resources.research).toBeCloseTo(DIVINER_TECH_BASE_COST * DIVINER_TECH_COST_MULTIPLIER, 6);
    expect(before.scientific_influence - state.resources.scientific_influence)
      .toBeCloseTo(DIVINER_TECH_INFLUENCE_COST * DIVINER_TECH_COST_MULTIPLIER, 3);
    expect(engine.canAffordResearch(DIVINER_TECH_ID)).toBe(true);
  });

  it('cannot be bought without the influence', () => {
    expect.assertions(1);
    const world = createTestWorld({ resources: { research: 1e9, scientific_influence: DIVINER_TECH_INFLUENCE_COST - 1 } });
    world.equipment = { [DIVINER_EQUIPMENT_ID]: 1 };

    expect(new GameEngine(world).canAffordResearch(DIVINER_TECH_ID)).toBe(false);
  });

  it('leads to two divinations, researched like any tech, and allows a Scrying Pavilion per level', () => {
    expect.assertions(5);
    const world = createTestWorld({ resources: { research: 1e9, scientific_influence: 1e12 } });
    world.equipment = { [DIVINER_EQUIPMENT_ID]: 1 };
    const engine = new GameEngine(world);

    expect(engine.canResearch(DIVINATION_HEAVENS_TECH_ID)).toBe(false);

    engine.researchTechnology(DIVINER_TECH_ID);

    expect(engine.researchTechnology(DIVINATION_HEAVENS_TECH_ID)).toBe(true);
    expect(engine.researchTechnology(DIVINATION_DEEP_TECH_ID)).toBe(true);
    expect(engine.getState().unlockedBuildings).toContain(DIVINER_BUILDING_ID);
    expect(engine.getBoostTargets(DIVINER_JOB_ID)?.targets.map((t) => t.techId))
      .toEqual([DIVINATION_HEAVENS_TECH_ID, DIVINATION_DEEP_TECH_ID]);
  });
});

describe('the diviner', () => {
  it('pulls aether alongside the shamans, in job priority order', () => {
    expect.assertions(4);
    const pool = 100;
    const first = divinerWorld(1, pool, {
      workers: { [DIVINER_JOB_ID]: 1, shaman: 1 },
      buildings: [DIVINER_BUILDING_ID, 'shaman_hut'],
      jobOrder: [DIVINER_JOB_ID, 'shaman'],
    });
    const captures = getManaCaptures(first);

    expect(captures.get(DIVINER_JOB_ID)).toBeCloseTo(DIVINER_PULL_RATE * pool, 8);
    expect(captures.get('shaman')).toBeCloseTo(MANA_PULL_RATE * (pool - DIVINER_PULL_RATE * pool), 8);

    const second = divinerWorld(1, pool, {
      workers: { [DIVINER_JOB_ID]: 1, shaman: 1 },
      buildings: [DIVINER_BUILDING_ID, 'shaman_hut'],
      jobOrder: ['shaman', DIVINER_JOB_ID],
    });

    expect(getManaCaptures(second).get('shaman')).toBeCloseTo(MANA_PULL_RATE * pool, 8);
    expect(getManaCaptures(second).get(DIVINER_JOB_ID)).toBeCloseTo(DIVINER_PULL_RATE * (pool - MANA_PULL_RATE * pool), 8);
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

      expect(staffed(DIVINER_JOB_ID, DIVINER_BUILDING_ID, { human: 5, elf: 5 })).toEqual({ elf: 1 });
    });

    it('ranks the species that meet it by that stat first', () => {
      expect.assertions(2);

      expect(staffed(DIVINER_JOB_ID, DIVINER_BUILDING_ID, { elf: 5, gnome: 5 })).toEqual({ elf: 1 });
      expect(staffed('compactor', 'compactor_hut', { elf: 5, gnome: 5 })).toEqual({ gnome: 1 });
    });

    it('still fills the job when only species below the minimum remain', () => {
      expect.assertions(2);

      expect(staffed(DIVINER_JOB_ID, DIVINER_BUILDING_ID, { human: 5 })).toEqual({ human: 1 });
      expect(staffed('shaman', 'shaman_hut', { human: 5 })).toEqual({ human: 1 });
    });
  });

  it('works only while each diviner captures at least its need', () => {
    expect.assertions(4);
    const enough = DIVINER_AETHER_NEED / DIVINER_PULL_RATE;

    expect(isDivinerWorkingState(divinerWorld(1, enough + 1))).toBe(true);
    expect(isDivinerWorkingState(divinerWorld(1, enough - 1))).toBe(false);
    expect(isDivinerWorkingState(divinerWorld(1, 0))).toBe(false);
    expect(isDivinerWorkingState(divinerWorld(0, 1000))).toBe(false);
  });

  it('warns while starved, and not while working', () => {
    expect.assertions(2);
    const starved = getJobWarnings(divinerWorld(1, 0)).filter((w) => w.kind === 'starved_diviner');
    const working = getJobWarnings(divinerWorld(1, 1000)).filter((w) => w.kind === 'starved_diviner');

    expect(starved).toEqual([{ kind: 'starved_diviner', jobId: DIVINER_JOB_ID }]);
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

    it('lifts astronomers and explorers by 1.5x per diviner, and rare miners by 1.1x', () => {
      expect.assertions(2);
      const workers = { astronomer: 1, explorer: 1, copper_miner: 1 };
      const plain = new GameEngine(createTestWorld({ population: 10, workers }));
      const boosted = new GameEngine(divinerWorld(1, 1000, { workers: { ...workers, [DIVINER_JOB_ID]: 1 } }));

      expect(rate(boosted, 'copper') / rate(plain, 'copper')).toBeCloseTo(1.1, 6);
      expect(rate(boosted, 'geo_knowledge') / rate(plain, 'geo_knowledge')).toBeCloseTo(1.5, 6);
    });

    it('lifts nothing while starved or while the divination is off', () => {
      expect.assertions(2);
      const workers = { copper_miner: 1, [DIVINER_JOB_ID]: 1 };
      const plain = new GameEngine(createTestWorld({ population: 10, workers: { copper_miner: 1 } }));
      const starved = new GameEngine(divinerWorld(1, 0, { workers }));
      const off = divinerWorld(1, 1000, { workers });

      off.prestige.boostPreferences = { [DIVINER_JOB_ID]: { [DIVINATION_DEEP_TECH_ID]: false } };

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
    const short = geoWorld(0, 1000, VILLAGE_5_DIVINATION_TIME - 1);
    short.runTicks(5);

    expect(status(short)).toBe('undiscovered');

    const enough = geoWorld(0, 1000, VILLAGE_5_DIVINATION_TIME);
    enough.runTicks(5);

    expect(status(enough)).not.toBe('undiscovered');
  });

  it('is not spent by finding the village', () => {
    expect.assertions(1);
    const engine = geoWorld(0, 0, VILLAGE_5_DIVINATION_TIME);
    engine.runTicks(5);

    expect(engine.getState().resources.divination_time).toBe(VILLAGE_5_DIVINATION_TIME);
  });

  it('has a discovery hint on every village, and village 5 hints at something else', () => {
    expect.assertions(2);
    const villages = createInitialVillages();

    expect(villages.every((v) => v.discoveryHint.length > 0)).toBe(true);
    expect(villages[4]?.discoveryHint).not.toBe(villages[3]?.discoveryHint);
  });
});
