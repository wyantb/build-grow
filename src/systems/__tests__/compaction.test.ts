import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import type { WorldOverrides } from './testWorld.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { getJobFactor } from '../stats.js';
import { isTechRememberedState } from '../engineLogic.js';
import {
  COMPACTION_BASE_INFLUENCE_COST,
  COMPACTION_PROGRESS_PER_SECOND,
  COMPACTION_SOURCE_INFLUENCES,
  COMPACTION_TECH_BASE_COST,
  COMPACTION_TECH_COST_MULTIPLIER,
  COMPACTION_TECH_ID,
  COMPACTOR_BUILDING_ID,
  COMPACTOR_JOB_ID,
} from '../../data/compaction.js';
import { getMonumentCostMultiplier } from '../../data/monuments.js';
import { JOB_STATS, JOBS } from '../../data/jobs.js';
import { getBuildingType } from '../../data/buildings.js';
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
    buildings: Array.from({ length: workers }, () => COMPACTOR_BUILDING_ID),
    workers: { [COMPACTOR_JOB_ID]: workers },
    researchedTechs: [COMPACTION_TECH_ID],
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
    expect(JOB_STATS[COMPACTOR_JOB_ID]).toEqual({ primary: 'intelligence', secondary: 'dexterity', requires: { stat: 'faithEfficiency', min: 50 } });
    expect(getJobFactor(JOB_STATS[COMPACTOR_JOB_ID]!, getSpecies('gnome')!.baseStats))
      .toBeGreaterThan(getJobFactor(JOB_STATS[COMPACTOR_JOB_ID]!, getSpecies('elf')!.baseStats));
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
    const hut = getBuildingType(COMPACTOR_BUILDING_ID)!;

    expect(hut.housingBonus).toBe(1);
    expect(hut.maxBuildings).toBe(1);
    expect(hut.requiresTechs).toEqual([COMPACTION_TECH_ID]);
    expect(JOBS[COMPACTOR_JOB_ID]!.buildingId).toBe(COMPACTOR_BUILDING_ID);
  });

  it('raises the hut limit by one with each level of the compaction tech', () => {
    expect.assertions(4);
    const limit = (level: number) => {
      const world = createTestWorld({ researchedTechs: level > 0 ? [COMPACTION_TECH_ID] : [] });

      if (level > 0) {world.techLevels[COMPACTION_TECH_ID] = level;}

      return new GameEngine(world).getBuildingCap(COMPACTOR_BUILDING_ID);
    };

    expect(limit(1)).toBe(1);
    expect(limit(2)).toBe(2);
    expect(limit(3)).toBe(3);
    expect(limit(6)).toBe(6);
  });

  it('is one infinite tech that costs the scale factor times the level before', () => {
    expect.assertions(5);
    const tech = TECHNOLOGIES[COMPACTION_TECH_ID];
    const world = createTestWorld({ skills: ['faith_production_knowledge'] });

    world.resources.research = 1e9;
    world.cityCenter.storage.research = 1e9;

    const engine = new GameEngine(world);

    expect(tech.infinite).toBe(true);
    expect(tech.scaleFactor).toBe(COMPACTION_TECH_COST_MULTIPLIER);

    const costs: number[] = [];

    for (let level = 1; level <= 3; level++) {
      costs.push(engine.getTechResearchCost(COMPACTION_TECH_ID));
      engine.researchTechnology(COMPACTION_TECH_ID);
    }

    expect(costs).toEqual([
      COMPACTION_TECH_BASE_COST,
      COMPACTION_TECH_BASE_COST * COMPACTION_TECH_COST_MULTIPLIER,
      COMPACTION_TECH_BASE_COST * COMPACTION_TECH_COST_MULTIPLIER ** 2,
    ]);
    expect(engine.getTechLevel(COMPACTION_TECH_ID)).toBe(3);
    expect(engine.getBuildingCap(COMPACTOR_BUILDING_ID)).toBe(3);
  });

  it('charges the level price from research and counts as researched from level 1', () => {
    expect.assertions(4);
    const world = createTestWorld({ skills: ['faith_production_knowledge'] });

    world.resources.research = COMPACTION_TECH_BASE_COST * (1 + COMPACTION_TECH_COST_MULTIPLIER) - 1;
    world.cityCenter.storage.research = 1e9;

    const engine = new GameEngine(world);

    expect(engine.isTechnologyResearched(COMPACTION_TECH_ID)).toBe(false);
    expect(engine.researchTechnology(COMPACTION_TECH_ID)).toBe(true);
    expect(engine.isTechnologyResearched(COMPACTION_TECH_ID)).toBe(true);
    // One research short of the level 2 price.
    expect(engine.canAffordResearch(COMPACTION_TECH_ID)).toBe(false);
  });

  it('keeps the tech in the researched list once, however many levels', () => {
    expect.assertions(1);
    const world = createTestWorld({ skills: ['faith_production_knowledge'] });

    world.resources.research = 1e9;
    world.cityCenter.storage.research = 1e9;

    const engine = new GameEngine(world);

    engine.researchTechnology(COMPACTION_TECH_ID);
    engine.researchTechnology(COMPACTION_TECH_ID);

    expect(engine.getState().researchedTechnologies.filter((id) => id === COMPACTION_TECH_ID)).toHaveLength(1);
  });

  it('is locked behind the Faith Production Knowledge skill', () => {
    expect.assertions(3);
    expect(TECHNOLOGIES[COMPACTION_TECH_ID].prereqs).toEqual([]);

    const world = (skills: string[]) => {
      const w = createTestWorld({ skills });
      w.resources.research = 1e9;
      w.cityCenter.storage.research = 1e9;

      return new GameEngine(w);
    };

    expect(world([]).canResearch(COMPACTION_TECH_ID)).toBe(false);
    expect(world(['faith_production_knowledge']).canResearch(COMPACTION_TECH_ID)).toBe(true);
  });
});

describe('the compaction rate', () => {
  it('is the staffed workers times their faith efficiency over 100', () => {
    expect.assertions(1);
    const elf = getSpecies('elf')!.baseStats.faithEfficiency;
    const gnome = getSpecies('gnome')!.baseStats.faithEfficiency;
    const engine = new GameEngine(compactionWorld(2, {
      species: { elf: { faithEfficiency: elf }, gnome: { faithEfficiency: gnome } },
      jobSpecies: { [COMPACTOR_JOB_ID]: { elf: 1, gnome: 1 } },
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

  it('makes no progress when the largest stock cannot cover the tick, even if the three together could', () => {
    expect.assertions(3);
    const draw = COMPACTION_BASE_INFLUENCE_COST * COMPACTION_PROGRESS_PER_SECOND * TICK_SECONDS;
    const engine = new GameEngine(compactionWorld(1, {}, (world) => {
      world.resources.cultural_influence = draw * 0.9;
      world.resources.production_influence = draw * 0.8;
      world.resources.scientific_influence = draw * 0.7;
    }));

    engine.runTicks(1);

    expect(engine.getCompactionProgress()).toBe(0);
    expect(engine.getState().resources.cultural_influence).toBeCloseTo(draw * 0.9, 6);
    expect(engine.getCompactionStatus()).toBe('waiting');
  });

  it('prices each further copy by the monument copy ladder', () => {
    expect.assertions(4);
    for (const copies of [0, 1, 2, 3]) {
      const world = compactionWorld(1, {}, (w) => {
        w.compaction.completed = copies;
      });

      expect(new GameEngine(world).getCompactionCopyCost())
        .toBe(COMPACTION_BASE_INFLUENCE_COST * getMonumentCostMultiplier(copies));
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
    expect(engine.confirmRebirth()).toBe(true);
  };

  const gatedWorld = (completed: number, charges: number) => {
    const world = compactionWorld(1, { monuments: { [FORGE]: 1 }, gameTime: REBIRTH_SPRING_DAY_TIME, friendlyVillages: 1 }, (w) => {
      w.compaction.completed = completed;
      w.compaction.progress = 0.4;
      w.prestige.compactionCharges = charges;
    });

    return new GameEngine(world);
  };

  it('turns this loop\'s finished copies into the next loop\'s charges and resets the project', () => {
    expect.assertions(7);
    const engine = gatedWorld(2, 0);

    travel(engine);

    expect(engine.getCompactionCharges()).toBe(2);
    expect(engine.getCompactionCompleted()).toBe(0);
    expect(engine.getCompactionProgress()).toBe(0);
    expect(engine.isCompactionBuilding()).toBe(false);
    expect(engine.getState().prestige.compactionCharges).toBe(2);
  });

  it('replaces unspent charges at the following time travel instead of stacking them', () => {
    expect.assertions(3);
    const engine = gatedWorld(0, 4);

    travel(engine);

    expect(engine.getCompactionCharges()).toBe(0);
  });

  it('saves and loads the project and the charges', () => {
    expect.assertions(4);
    const engine = gatedWorld(2, 3);
    const loaded = deserializePayload(serializeState(engine.getState()));

    expect(loaded.compaction).toEqual({ completed: 2, progress: 0.4, building: true });
    expect(loaded.prestige.compactionCharges).toBe(3);

    const payload = serializeState(engine.getState());

    delete payload.compaction;

    expect(deserializePayload(payload).compaction).toEqual({ completed: 0, progress: 0, building: false });
    expect(engine.isCompactionAvailable()).toBe(true);
  });
});

describe('compaction tech levels and Instinctive Memory', () => {
  const memoryWorld = (research = 0) => {
    const world = createTestWorld({
      skills: ['faith_production_knowledge', 'instinctive_memory'],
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

    expect(engine.canQueueTechnology(COMPACTION_TECH_ID)).toBe(true);
    expect(engine.queueTechnology(COMPACTION_TECH_ID)).toBe(true);

    engine.getState().resources.research = COMPACTION_TECH_BASE_COST;
    engine.runTicks(1);

    expect(engine.getTechLevel(COMPACTION_TECH_ID)).toBe(1);
    expect(engine.canQueueTechnology(COMPACTION_TECH_ID)).toBe(false);
  });

  it('does not track levels across loops: the next loop re-offers level 1 at the base price', () => {
    expect.assertions(9);
    const engine = memoryWorld(1e9);

    engine.researchTechnology(COMPACTION_TECH_ID);
    engine.researchTechnology(COMPACTION_TECH_ID);

    expect(engine.getTechLevel(COMPACTION_TECH_ID)).toBe(2);
    expect(engine.getDiscoveredTechnologies().filter((id) => id === COMPACTION_TECH_ID)).toHaveLength(1);
    expect(engine.beginRebirth()).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);

    expect(engine.getState().techLevels).toEqual({});
    expect(engine.getTechLevel(COMPACTION_TECH_ID)).toBe(0);
    expect(isTechRememberedState(engine.getState(), COMPACTION_TECH_ID)).toBe(true);
    expect(engine.getTechResearchCost(COMPACTION_TECH_ID)).toBe(COMPACTION_TECH_BASE_COST);
    expect(engine.canQueueTechnology(COMPACTION_TECH_ID)).toBe(true);
  });

  it('saves and loads the level, and reads a researched tech with no level as level 1', () => {
    expect.assertions(3);
    const engine = memoryWorld(1e9);

    engine.researchTechnology(COMPACTION_TECH_ID);
    engine.researchTechnology(COMPACTION_TECH_ID);

    const payload = serializeState(engine.getState());

    expect(deserializePayload(payload).techLevels).toEqual({ [COMPACTION_TECH_ID]: 2 });

    delete payload.techLevels;

    const loaded = deserializePayload(payload);

    expect(loaded.techLevels).toEqual({});
    expect(new GameEngine(loaded).getTechLevel(COMPACTION_TECH_ID)).toBe(1);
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
    expect(warnings[0]!.jobId).toBe(COMPACTOR_JOB_ID);
  });

  it('does not warn while the project is toggled on', () => {
    expect.assertions(1);
    expect(idleWarnings(1, true)).toHaveLength(0);
  });

  it('does not warn with no staffed compactor', () => {
    expect.assertions(2);
    expect(idleWarnings(0, false)).toHaveLength(0);
    expect(new GameEngine(createTestWorld({ buildings: [COMPACTOR_BUILDING_ID] }))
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
