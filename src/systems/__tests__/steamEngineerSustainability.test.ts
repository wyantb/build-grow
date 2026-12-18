import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, getBuildingCap, getBuildingScaledCost } from '../../data/buildings.js';
import { BUILDING_FOR_JOB, JOBS } from '../../data/jobs.js';
import { CAPPED_RESOURCES, RESOURCES, RESOURCE_DISPLAY_ORDER } from '../../data/resources.js';
import type { CappedResource, ResourceEnum } from '../../data/resources.js';
import type { Resource, WorldState } from '../../types/worldState.js';
import GameEngine from '../gameEngine.js';
import { buildDebugState } from '../../utils/debugState.js';

/**
 * A review aid, not a correctness test: can one steam engineer power every
 * target at once (the engineer's upkeep is then
 * `1 + consumptionPerExtraTarget * (targets - 1)` times its base), or do the
 * inputs run short? For each resource in the engineer's supply chain, the
 * snapshot holds consumption / production (C/P) at a steady rate. A ratio
 * above 1 is a shortfall; stocks are set huge, so buffers are ignored.
 *
 * Two worlds, both from the `brian3RbReady` debug state:
 *  - `save`: the buildings and workers the save has.
 *  - `maxBuildingsAllElves`: every building the player can build, at the
 *    largest count whose next copy still fits the resource storage caps the
 *    save's storage buildings give (those stay at the save's counts, so the
 *    caps do not move), within each building's own cap. Every job position
 *    those buildings grant is staffed with elves. The engineer is a single
 *    worker in both worlds.
 *
 * The snapshot also holds the staffed population and the housing capacity,
 * so it shows whether housing could carry that many people.
 */

const ENGINEER = 'steam_engineer';
const BUILD_LIMIT = 1000;

/** Resources the engineer's upkeep needs, and everything those need in turn. */
const supplyChain = (): ResourceEnum[] => {
  const chain = new Set<ResourceEnum>(Object.keys(JOBS[ENGINEER]?.consumption ?? {}) as ResourceEnum[]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const job of Object.values(JOBS)) {
      const makes = Object.keys(job.production ?? {}).some((key) => chain.has(key as ResourceEnum));
      if (!makes) {continue;}
      for (const key of Object.keys(job.consumption ?? {}) as ResourceEnum[]) {
        if (!chain.has(key)) {
          chain.add(key);
          grew = true;
        }
      }
    }
  }

  return RESOURCE_DISPLAY_ORDER.filter((key) => chain.has(key));
};

/** The save's world, with every building at the largest count that fits the caps. */
const maxBuildingsWorld = (): WorldState => {
  const state = new GameEngine(buildDebugState('brian3RbReady')).getState();
  const researched = new Set(state.researchedTechnologies);
  const engine = new GameEngine(state);
  const caps = new Map<string, number>(
    CAPPED_RESOURCES.map((key: CappedResource) => [key, engine.getMaxStorage(key)]),
  );
  const buildable = BUILDING_TYPES.filter((type) =>
    state.unlockedBuildings.includes(type.id) && !type.storageBonus && !type.storageBonusUpgrades);
  // Two passes: a building capped by another building's count (the library by
  // the academia) sees that building's final count on the second pass.
  for (let pass = 0; pass < 2; pass++) {
    for (const type of buildable) {
      let count = 0;
      while (count < BUILD_LIMIT && count < getBuildingCap(type, researched, state.buildingCounts)) {
        const cost = getBuildingScaledCost(type, count, researched);
        const fits = Object.entries(cost).every(([key, amount]) =>
          !caps.has(key) || amount <= (caps.get(key) ?? 0));
        if (!fits) {break;}
        count++;
      }
      state.buildingCounts[type.id] = count;
    }
  }

  return state;
};

// A tech whose rates are all 0 only lets a job work (the oil driller); it is not a manufacturer boost.
const ALL_TECHS = Object.entries(JOBS[ENGINEER]?.boosts?.byTech ?? {})
  .filter(([, targets]) => Object.values(targets).some((rate) => rate > 0))
  .map(([techId]) => techId);

const analyse = (state: WorldState, staffWithElves: boolean, techs: string[] = ALL_TECHS) => {
  const engine = new GameEngine(state);
  const world = engine.getState();
  for (const techId of ALL_TECHS) {
    engine.setBoostTarget(ENGINEER, techId, techs.includes(techId));
  }
  if (staffWithElves) {
    for (const job of Object.values(world.jobs)) {
      const staffed = job.id === 'unemployed' ? 0 : job.capacity;
      job.workers = staffed;
      job.species = staffed > 0 ? { elf: staffed } : {};
    }
  }
  const engineer = world.jobs[ENGINEER]!;
  engineer.workers = 1;
  engineer.species = { human: 1 };
  for (const key of RESOURCE_DISPLAY_ORDER) {
    world.resources[key] = 1e9;
  }
  const population = Object.values(world.jobs).reduce((sum, job) => sum + job.workers, 0);
  const market = engine.getMarketTickRates();
  // Gross production: no job consumes. Gross consumption: no job produces.
  const consumption = Object.fromEntries(Object.values(world.jobs).map((job) => [job.id, job.consumption]));
  const production = Object.fromEntries(Object.values(world.jobs).map((job) => [job.id, job.production]));
  for (const job of Object.values(world.jobs)) {
    job.consumption = Object.fromEntries(Object.keys(job.consumption).map((key) => [key, 0])) as typeof job.consumption;
  }
  const produced = engine.getTickRates();
  for (const job of Object.values(world.jobs)) {
    job.consumption = consumption[job.id]!;
    job.production = Object.fromEntries(Object.keys(job.production).map((key) => [key, 0])) as typeof job.production;
  }
  const consumed = engine.getTickRates();
  for (const job of Object.values(world.jobs)) {
    job.production = production[job.id]!;
  }

  const ratios: Record<string, number> = {};
  for (const key of supplyChain()) {
    const made = produced[key] - market[key];
    const used = market[key] - consumed[key];
    ratios[key] = made > 0 ? Number((used / made).toFixed(2)) : Number.NaN;
  }

  const staffing = Object.fromEntries(
    Object.values(world.jobs).filter((job) => job.workers > 0).map((job) => [job.id, job.workers]),
  );

  return { population, housing: engine.getPopulationCapacity(), ratios, staffing };
};

const engineerByTech = JOBS[ENGINEER]?.boosts?.byTech ?? {};
const jobsOf = (techId: string): string[] => {
  const targets = engineerByTech[techId] ?? [];

  return Array.isArray(targets) ? targets : Object.keys(targets);
};
const TARGETS = ALL_TECHS.flatMap((techId) => jobsOf(techId).map((jobId) => ({ techId, jobId })));

const maxWorld = maxBuildingsWorld();

/** The max-buildings world, every job staffed with elves, as engine rates. */
const maxRates = (techs: string[], jobId: string, elves: number, engineers: number): Resource => {
  const engine = new GameEngine(structuredClone(maxWorld));
  const world = engine.getState();
  for (const job of Object.values(world.jobs)) {
    const staffed = job.id === 'unemployed' ? 0 : job.capacity;
    job.workers = staffed;
    job.species = staffed > 0 ? { elf: staffed } : {};
  }
  for (const key of RESOURCE_DISPLAY_ORDER) {
    world.resources[key] = 1e9;
  }
  world.jobs[jobId]!.workers = elves;
  world.jobs[jobId]!.species = { elf: elves };
  world.jobs[ENGINEER]!.workers = engineers;
  world.jobs[ENGINEER]!.species = engineers > 0 ? { human: engineers } : {};
  for (const techId of ALL_TECHS) {
    engine.setBoostTarget(ENGINEER, techId, techs.includes(techId));
  }

  return engine.getTickRates();
};

/**
 * What the engineer changes with `elves` on the target job. A first target
 * compares no engineer with one; a marginal target compares an engineer
 * already powering the baseline target (the first other one) with the same
 * engineer powering the baseline and this target.
 */
const engineerValue = (techId: string, jobId: string, elves: number, marginal: boolean): number => {
  const baseline = ALL_TECHS.find((t) => t !== techId)!;
  const on = maxRates(marginal ? [baseline, techId] : [techId], jobId, elves, 1);
  const off = maxRates(marginal ? [baseline] : [techId], jobId, elves, marginal ? 1 : 0);

  return RESOURCE_DISPLAY_ORDER.reduce((sum, key) => sum + (on[key] - off[key]) * RESOURCES[key].baseFactor, 0);
};

/** The slots the max world's buildings give a job (the engine derives them). */
const maxSlots = (jobId: string): number =>
  new GameEngine(structuredClone(maxWorld)).getState().jobs[jobId]!.capacity;

const round = (n: number): number => Number(n.toFixed(3));

describe('steam engineer breakeven in the max-buildings world', () => {
  it.each(TARGETS)('$jobId: elves needed, the slots there are, and the net at full staffing', ({ techId, jobId }) => {
    expect.assertions(7);
    const result: Record<string, number> = {};
    for (const marginal of [false, true]) {
      // Linear in the elves on the job: a fixed upkeep U and a gain g per elf.
      const upkeep = -engineerValue(techId, jobId, 0, marginal);
      const gain = engineerValue(techId, jobId, 1, marginal) + upkeep;
      expect(gain).toBeGreaterThan(0);
      const breakeven = Math.floor(upkeep / gain) + 1;
      expect(engineerValue(techId, jobId, breakeven, marginal)).toBeGreaterThan(0);
      expect(engineerValue(techId, jobId, breakeven - 1, marginal)).toBeLessThanOrEqual(0);
      const label = marginal ? 'marginal' : 'first';
      result[`upkeep_${label}`] = round(upkeep);
      result[`breakeven_${label}`] = breakeven;
      result[`netAtMax_${label}`] = round(engineerValue(techId, jobId, maxSlots(jobId), marginal));
    }
    expect({
      job: jobId,
      maxStaffable: maxSlots(jobId),
      ...result,
    }).toMatchSnapshot();
  });
});

describe('steam engineer sustainable target sets in the max-buildings world', () => {
  it('lists, for every set of targets, whether steam parts and coal keep up', () => {
    expect.assertions(2);
    const sets: string[][] = [];
    for (let mask = 1; mask < 1 << ALL_TECHS.length; mask++) {
      sets.push(ALL_TECHS.filter((_, i) => mask & (1 << i)));
    }
    const rows = sets.map((techs) => {
      const { ratios } = analyse(structuredClone(maxWorld), true, techs);
      const sustainable = (ratios['steam_parts'] ?? 0) <= 1 && (ratios['coal'] ?? 0) <= 1;
      const short = Object.entries(ratios).filter(([, ratio]) => ratio > 1).map(([key]) => key);

      return {
        techs,
        sustainable,
        row: `${techs.join('+')}: steam_parts ${ratios['steam_parts']}, coal ${ratios['coal']}, short [${short.join(', ')}]`,
      };
    });
    const largest = Math.max(0, ...rows.filter((r) => r.sustainable).map((r) => r.techs.length));
    expect(rows.length).toBe(sets.length);
    expect({
      largestSustainableSetSize: largest,
      sustainable: rows.filter((r) => r.sustainable).map((r) => r.row),
      all: rows.map((r) => r.row),
    }).toMatchSnapshot();
  });
});

describe('steam engineer on every target: supply chain sustainability', () => {
  it('prices the supply chain in the save as it stands', () => {
    expect.assertions(2);
    const result = analyse(buildDebugState('brian3RbReady'), false);
    expect(result.population).toBeGreaterThan(0);
    expect(result).toMatchSnapshot();
  });

  it('prices the supply chain with every building at its maximum, staffed by elves', () => {
    expect.assertions(3);
    const state = maxBuildingsWorld();
    const result = analyse(state, true);
    expect(Object.values(result.ratios).some((ratio) => ratio > 0)).toBe(true);
    // The staffed population by job, largest first, beside the save's own
    // staffing and the building that grants the job's slots.
    const saved = analyse(buildDebugState('brian3RbReady'), false).staffing;
    const { staffing, ...rest } = result;
    const byJob = Object.entries(staffing)
      .sort(([jobA, a], [jobB, b]) => b - a || jobA.localeCompare(jobB))
      .map(([jobId, elves]) => {
        const building = BUILDING_FOR_JOB[jobId];

        return `${jobId}: ${elves} staffed (save ${saved[jobId] ?? 0}), slots from ${building ?? 'no single building'}`
          + (building ? ` ${state.buildingCounts[building] ?? 0} (save ${buildDebugState('brian3RbReady').buildingCounts[building] ?? 0})` : '');
      });
    expect(Object.values(staffing).reduce((sum, n) => sum + n, 0)).toBe(result.population);
    expect({
      buildings: Object.fromEntries(Object.entries(state.buildingCounts).filter(([, count]) => count > 0)),
      ...rest,
      byJob,
    }).toMatchSnapshot();
  });
});
