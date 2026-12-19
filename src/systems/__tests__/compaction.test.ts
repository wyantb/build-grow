import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import type { WorldOverrides } from './testWorld.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { getJobFactor } from '../stats.js';
import { isTechRememberedState } from '../engineLogic.js';
import { COMPACTION_BASE_INFLUENCE_COST, COMPACTION_PROGRESS_PER_SECOND, COMPACTION_SOURCE_INFLUENCES } from '../../data/compaction.js';
import { JOB_STATS, JOBS } from '../../data/jobs.js';
import { getBuildingType } from '../../data/buildings.js';
import { COMPACTED_INFLUENCE_EQUIPMENT } from '../../data/equipment.js';
import { SPECIES, STAT_NAMES, getSpecies } from '../../data/species.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { REBIRTH_STATS } from '../rebirth.js';

const TICK_SECONDS = 1 / TICKS_PER_SECOND;
const FORGE = 'temple_of_the_grand_forge';

/** A world with `workers` staffed compactors, building toggled on, and ample influence. */
const compactionWorld = (
  workers: number,
  extra: WorldOverrides = {},
  mutate?: (world: ReturnType<typeof createTestWorld>) => void,
) => {
  const world = createTestWorld({
    population: Math.max(5, workers + 2),
    buildings: Array.from({ length: workers }, () => 'compactor_hut'),
    workers: { 'compactor': workers },
    researchedTechs: ['influence_compaction'],
    ...extra,
  });

  world.compaction.building = true;
  for (const key of COMPACTION_SOURCE_INFLUENCES) {
    world.resources[key] = 1e12;
  }
  mutate?.(world);

  return world;
};

/** Run one tick on a world and on a control with the build toggled off; return both engines. */
const tickWithControl = (build: () => ReturnType<typeof compactionWorld>) => {
  const engine = new GameEngine(build());
  const controlWorld = build();

  controlWorld.compaction.building = false;

  const control = new GameEngine(controlWorld);

  engine.runTicks(1);
  control.runTicks(1);

  return { engine, control };
};

describe('the faith efficiency stat', () => {
  it('is listed, labelled and held by every species', () => {
    expect.assertions(1 + SPECIES.length);
    expect(STAT_NAMES).toContain('faithEfficiency');

    for (const species of SPECIES) {
      expect(typeof species.baseStats.faithEfficiency).toBe('number');
    }
  });

  it('puts elves ahead on aether and gnomes ahead on faith', () => {
    expect.assertions(4);
    const elf = getSpecies('elf')!.baseStats;
    const gnome = getSpecies('gnome')!.baseStats;

    expect(elf.manaSensitivity).toBeGreaterThan(elf.faithEfficiency);
    expect(gnome.faithEfficiency).toBeGreaterThan(gnome.manaSensitivity);
    expect(gnome.faithEfficiency).toBeGreaterThan(elf.faithEfficiency);
    expect(elf.manaSensitivity).toBeGreaterThan(gnome.manaSensitivity);
  });

  it('is never raised by the rebirth roll, like aether efficiency', () => {
    expect.assertions(1);
    expect(REBIRTH_STATS).not.toContain('faithEfficiency');
  });

  it('is a secondary mechanic: the compactor job leans on regular stats', () => {
    expect.assertions(2);
    expect(JOB_STATS['compactor']).toEqual({ primary: 'intelligence', secondary: 'dexterity', requires: { stat: 'faithEfficiency', min: 50 } });
    expect(getJobFactor(JOB_STATS['compactor']!, getSpecies('gnome')!.baseStats))
      .toBeGreaterThan(getJobFactor(JOB_STATS['compactor']!, getSpecies('elf')!.baseStats));
  });

  it('loads from a save written before the stat existed with the catalog value', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({ population: 5 }));
    const payload = serializeState(engine.getState());

    for (const entry of Object.values(payload.species ?? {})) {
      delete entry.stats.faithEfficiency;
    }

    const loaded = deserializePayload(payload);

    expect(loaded.species['elf']!.stats.faithEfficiency).toBe(getSpecies('elf')!.baseStats.faithEfficiency);
  });
});

describe('the compactor hut and its techs', () => {
  it('is a cheap one-pop house with a single compactor slot', () => {
    expect.assertions(4);
    const hut = getBuildingType('compactor_hut')!;

    expect(hut.housingBonus).toBe(1);
    expect(hut.maxBuildings).toBe(1);
    expect(hut.requiresTechs).toEqual(['influence_compaction']);
    expect(JOBS['compactor']!.buildingId).toBe('compactor_hut');
  });

  it('raises the hut limit by one with each level of the compaction tech', () => {
    expect.assertions(4);
    const limit = (level: number) => {
      const world = createTestWorld({ researchedTechs: level > 0 ? ['influence_compaction'] : [] });

      if (level > 0) {world.techLevels['influence_compaction'] = level;}

      return new GameEngine(world).getBuildingCap('compactor_hut');
    };

    expect(limit(1)).toBe(1);
    expect(limit(2)).toBe(2);
    expect(limit(3)).toBe(3);
    expect(limit(6)).toBe(6);
  });

  it('is one infinite tech that costs the scale factor times the level before', () => {
    expect.assertions(5);
    const tech = TECHNOLOGIES['influence_compaction'];
    const world = createTestWorld({ skills: ['faith_production_knowledge'], researchedTechs: [...TECHNOLOGIES['influence_compaction'].prereqs] });

    world.resources.research = 1e9;
    world.cityCenter.storage.research = 1e9;

    const engine = new GameEngine(world);

    expect(tech.infinite).toBe(true);
    expect(tech.scaleFactor).toBeGreaterThan(1);

    const costs: number[] = [];

    for (let level = 1; level <= 3; level++) {
      costs.push(engine.getTechResearchCost('influence_compaction'));
      engine.researchTechnology('influence_compaction');
    }

    expect(costs).toEqual([
      tech.researchCost,
      tech.researchCost * tech.scaleFactor!,
      tech.researchCost * tech.scaleFactor! ** 2,
    ]);
    expect(engine.getTechLevel('influence_compaction')).toBe(3);
    expect(engine.getBuildingCap('compactor_hut')).toBe(3);
  });

  it('charges the level price from research and counts as researched from level 1', () => {
    expect.assertions(4);
    const world = createTestWorld({ skills: ['faith_production_knowledge'], researchedTechs: [...TECHNOLOGIES['influence_compaction'].prereqs] });

    const tech = TECHNOLOGIES['influence_compaction'];

    world.resources.research = tech.researchCost * (1 + tech.scaleFactor!) - 1;
    world.cityCenter.storage.research = 1e9;

    const engine = new GameEngine(world);

    expect(engine.isTechnologyResearched('influence_compaction')).toBe(false);
    expect(engine.researchTechnology('influence_compaction')).toBe(true);
    expect(engine.isTechnologyResearched('influence_compaction')).toBe(true);
    // One research short of the level 2 price.
    expect(engine.canAffordResearch('influence_compaction')).toBe(false);
  });

  it('keeps the tech in the researched list once, however many levels', () => {
    expect.assertions(1);
    const world = createTestWorld({ skills: ['faith_production_knowledge'], researchedTechs: [...TECHNOLOGIES['influence_compaction'].prereqs] });

    world.resources.research = 1e9;
    world.cityCenter.storage.research = 1e9;

    const engine = new GameEngine(world);

    engine.researchTechnology('influence_compaction');
    engine.researchTechnology('influence_compaction');

    expect(engine.getState().researchedTechnologies.filter((id) => id === 'influence_compaction')).toHaveLength(1);
  });

  it('is locked behind the Faith Production Knowledge skill', () => {
    expect.assertions(3);
    expect(TECHNOLOGIES['influence_compaction'].prereqs).toEqual(['monuments']);

    const world = (skills: string[]) => {
      const w = createTestWorld({ skills, researchedTechs: [...TECHNOLOGIES['influence_compaction'].prereqs] });
      w.resources.research = 1e9;
      w.cityCenter.storage.research = 1e9;

      return new GameEngine(w);
    };

    expect(world([]).canResearch('influence_compaction')).toBe(false);
    expect(world(['faith_production_knowledge']).canResearch('influence_compaction')).toBe(true);
  });
});

describe('the compaction rate', () => {
  it('is the staffed workers times their faith efficiency over 100', () => {
    expect.assertions(1);
    const elf = getSpecies('elf')!.baseStats.faithEfficiency;
    const gnome = getSpecies('gnome')!.baseStats.faithEfficiency;
    const engine = new GameEngine(compactionWorld(2, {
      species: { elf: { faithEfficiency: elf }, gnome: { faithEfficiency: gnome } },
      jobSpecies: { 'compactor': { elf: 1, gnome: 1 } },
    }));

    expect(engine.getCompactionRatePerSecond())
      .toBeCloseTo(COMPACTION_PROGRESS_PER_SECOND * (elf + gnome) / 100, 12);
  });

  it('is zero with no compactor at work, and the project reports it', () => {
    expect.assertions(2);
    const engine = new GameEngine(compactionWorld(0));

    expect(engine.getCompactionRatePerSecond()).toBe(0);
    expect(engine.getCompactionStatus()).toBe('unstaffed');
  });

  it('adds a tick of progress to the copy, scaled by faith efficiency', () => {
    expect.assertions(1);
    const engine = new GameEngine(compactionWorld(1, {
      species: { human: { faithEfficiency: 50 } },
    }));

    engine.runTicks(1);

    expect(engine.getCompactionProgress()).toBeCloseTo(COMPACTION_PROGRESS_PER_SECOND * 0.5 * TICK_SECONDS, 12);
  });
});

describe('the compaction bill', () => {
  it('draws the tick\'s share from the single largest non-world influence', () => {
    expect.assertions(4);
    const build = () => compactionWorld(1, {}, (world) => {
      world.resources.cultural_influence = 3e12;
      world.resources.production_influence = 2e12;
      world.resources.scientific_influence = 1e12;
    });
    const { engine, control } = tickWithControl(build);
    const draw = COMPACTION_BASE_INFLUENCE_COST * COMPACTION_PROGRESS_PER_SECOND * TICK_SECONDS;
    const spent = (key: typeof COMPACTION_SOURCE_INFLUENCES[number]) =>
      control.getState().resources[key] - engine.getState().resources[key];

    expect(engine.getCompactionSource()).toBe('cultural_influence');
    expect(spent('cultural_influence')).toBeCloseTo(draw, 3);
    expect(spent('production_influence')).toBe(0);
    expect(spent('scientific_influence')).toBe(0);
  });

  it('follows whichever influence is largest at that moment', () => {
    expect.assertions(2);
    const build = () => compactionWorld(1, {}, (world) => {
      world.resources.cultural_influence = 1e12;
      world.resources.production_influence = 1e12;
      world.resources.scientific_influence = 5e12;
    });
    const { engine, control } = tickWithControl(build);

    expect(engine.getCompactionSource()).toBe('scientific_influence');
    expect(control.getState().resources.scientific_influence - engine.getState().resources.scientific_influence)
      .toBeGreaterThan(0);
  });

  it('draws from aetheric influence when it is the largest', () => {
    expect.assertions(2);
    const build = () => compactionWorld(1, {}, (world) => {
      world.resources.aetheric_influence = 9e12;
    });
    const { engine, control } = tickWithControl(build);

    expect(engine.getCompactionSource()).toBe('aetheric_influence');
    expect(control.getState().resources.aetheric_influence - engine.getState().resources.aetheric_influence)
      .toBeGreaterThan(0);
  });

  it('makes no progress when the largest stock cannot cover the tick, even if the three together could', () => {
    expect.assertions(3);
    const draw = COMPACTION_BASE_INFLUENCE_COST * COMPACTION_PROGRESS_PER_SECOND * TICK_SECONDS;
    const engine = new GameEngine(compactionWorld(1, {}, (world) => {
      world.resources.cultural_influence = draw * 0.9;
      world.resources.production_influence = draw * 0.8;
      world.resources.scientific_influence = draw * 0.7;
      world.resources.aetheric_influence = draw * 0.6;
    }));

    engine.runTicks(1);

    expect(engine.getCompactionProgress()).toBe(0);
    expect(engine.getState().resources.cultural_influence).toBeCloseTo(draw * 0.9, 6);
    expect(engine.getCompactionStatus()).toBe('waiting');
  });

  it('prices each further copy at 10x the last', () => {
    expect.assertions(4);
    for (const copies of [0, 1, 2, 3]) {
      const world = compactionWorld(1, {}, (w) => {
        w.compaction.completed = copies;
      });

      expect(new GameEngine(world).getCompactionCopyCost())
        .toBe(COMPACTION_BASE_INFLUENCE_COST * 10 ** copies);
    }
  });
});

describe('the compaction toggle', () => {
  it('turns itself off when a copy finishes, drawing only what was left', () => {
    expect.assertions(4);
    const tick = COMPACTION_PROGRESS_PER_SECOND * TICK_SECONDS;
    const world = compactionWorld(1, {}, (w) => {
      w.resources.cultural_influence = 1e12;
      w.compaction.progress = 1 - tick / 4;
    });
    const engine = new GameEngine(world);

    engine.runTicks(1);

    expect(engine.getCompactionCompleted()).toBe(1);
    expect(engine.getCompactionProgress()).toBe(0);
    expect(engine.isCompactionBuilding()).toBe(false);
    expect(1e12 - engine.getState().resources.cultural_influence)
      .toBeCloseTo(COMPACTION_BASE_INFLUENCE_COST * (tick / 4), 3);
  });

  it('keeps its progress when paused and makes none while paused', () => {
    expect.assertions(3);
    const engine = new GameEngine(compactionWorld(1));

    engine.runTicks(3);

    const progress = engine.getCompactionProgress();

    expect(progress).toBeGreaterThan(0);
    expect(engine.setCompactionBuilding(false)).toBe(false);

    engine.runTicks(3);

    expect(engine.getCompactionProgress()).toBe(progress);
  });

  it('cannot be turned on before the tech is researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({ population: 5 }));

    expect(engine.setCompactionBuilding(true)).toBe(false);
    expect(engine.isCompactionBuilding()).toBe(false);
  });
});

describe('compaction across time travel', () => {
  const travel = (engine: GameEngine) => {
    expect(engine.beginRebirth()).toBe(true);
    // Finished copies are compacted influence to spend before time travel.
    if (engine.getUnallocatedCompactedInfluence() > 0) {
      engine.setEquipmentAllocation(COMPACTED_INFLUENCE_EQUIPMENT, 1);
    }
    expect(engine.confirmRebirth()).toBe(true);
  };

  const gatedWorld = (completed: number) => {
    const world = compactionWorld(1, { monuments: { [FORGE]: 1 }, gameTime: REBIRTH_SPRING_DAY_TIME, friendlyVillages: 1 }, (w) => {
      w.compaction.completed = completed;
      w.compaction.progress = 0.4;
    });

    return new GameEngine(world);
  };

  it('spends this loop\'s finished copies at time travel and resets the project', () => {
    expect.assertions(5);
    const engine = gatedWorld(1);

    travel(engine);

    expect(engine.getCompactionCompleted()).toBe(0);
    expect(engine.getCompactionProgress()).toBe(0);
    expect(engine.isCompactionBuilding()).toBe(false);
  });

  it('saves and loads the project', () => {
    expect.assertions(3);
    const engine = gatedWorld(2);
    const loaded = deserializePayload(serializeState(engine.getState()));

    expect(loaded.compaction).toEqual({ completed: 2, progress: 0.4, building: true });

    const payload = serializeState(engine.getState());

    delete payload.compaction;

    expect(deserializePayload(payload).compaction).toEqual({ completed: 0, progress: 0, building: false });
    expect(engine.isCompactionAvailable()).toBe(true);
  });
});

describe('compaction tech levels and Instinctive Memory', () => {
  const memoryWorld = (research = 0) => {
    const world = createTestWorld({
      skills: ['faith_production_knowledge', 'instinctive_memory', 'faith_instinct', 'research_skill'],
      researchedTechs: [...TECHNOLOGIES['influence_compaction'].prereqs],
      monuments: { [FORGE]: 1 },
      gameTime: REBIRTH_SPRING_DAY_TIME,
      friendlyVillages: 1,
    });

    world.resources.research = research;
    world.cityCenter.storage.research = 1e9;

    return new GameEngine(world);
  };

  it('can queue level 1 only: a researched level never goes back on the queue', () => {
    expect.assertions(4);
    const engine = memoryWorld();

    expect(engine.canQueueTechnology('influence_compaction')).toBe(true);
    expect(engine.queueTechnology('influence_compaction')).toBe(true);

    engine.getState().resources.research = TECHNOLOGIES['influence_compaction'].researchCost;
    engine.runTicks(1);

    expect(engine.getTechLevel('influence_compaction')).toBe(1);
    expect(engine.canQueueTechnology('influence_compaction')).toBe(false);
  });

  it('does not track levels across loops: the next loop re-offers level 1 at the base price', () => {
    expect.assertions(9);
    const engine = memoryWorld(1e9);

    engine.researchTechnology('influence_compaction');
    engine.researchTechnology('influence_compaction');

    expect(engine.getTechLevel('influence_compaction')).toBe(2);
    expect(engine.getDiscoveredTechnologies().filter((id) => id === 'influence_compaction')).toHaveLength(1);
    expect(engine.beginRebirth()).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);

    expect(engine.getState().techLevels).toEqual({});
    expect(engine.getTechLevel('influence_compaction')).toBe(0);
    expect(isTechRememberedState(engine.getState(), 'influence_compaction')).toBe(true);
    expect(engine.getTechResearchCost('influence_compaction')).toBe(TECHNOLOGIES['influence_compaction'].researchCost);
    expect(engine.canQueueTechnology('influence_compaction')).toBe(true);
  });

  it('saves and loads the level, and reads a researched tech with no level as level 1', () => {
    expect.assertions(3);
    const engine = memoryWorld(1e9);

    engine.researchTechnology('influence_compaction');
    engine.researchTechnology('influence_compaction');

    const payload = serializeState(engine.getState());

    expect(deserializePayload(payload).techLevels).toEqual({ influence_compaction: 2 });

    delete payload.techLevels;

    const loaded = deserializePayload(payload);

    expect(loaded.techLevels).toEqual({});
    expect(new GameEngine(loaded).getTechLevel('influence_compaction')).toBe(1);
  });
});

describe('the idle compactor warning', () => {
  const idleWarnings = (workers: number, building: boolean) => {
    const world = compactionWorld(workers, {}, (w) => {
      w.compaction.building = building;
    });

    return new GameEngine(world).getJobWarnings().filter((w) => w.kind === 'idle_compactor');
  };

  it('warns with a staffed compactor and the project toggled off', () => {
    expect.assertions(2);
    const warnings = idleWarnings(1, false);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]!.jobId).toBe('compactor');
  });

  it('does not warn while the project is toggled on', () => {
    expect.assertions(1);
    expect(idleWarnings(1, true)).toHaveLength(0);
  });

  it('does not warn with no staffed compactor', () => {
    expect.assertions(2);
    expect(idleWarnings(0, false)).toHaveLength(0);
    expect(new GameEngine(createTestWorld({ buildings: ['compactor_hut'] }))
      .getJobWarnings()).toHaveLength(0);
  });

  it('warns again when a finished copy turns the toggle off', () => {
    expect.assertions(2);
    const tick = COMPACTION_PROGRESS_PER_SECOND * TICK_SECONDS;
    const engine = new GameEngine(compactionWorld(1, {}, (w) => {
      w.compaction.progress = 1 - tick / 4;
    }));

    expect(engine.getJobWarnings().filter((w) => w.kind === 'idle_compactor')).toHaveLength(0);

    engine.runTicks(1);

    expect(engine.getJobWarnings().filter((w) => w.kind === 'idle_compactor')).toHaveLength(1);
  });
});
