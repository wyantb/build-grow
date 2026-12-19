/**
 * The mana rules that read the world and change nothing: how much the
 * shamans pull, what the pull boosts, and which district it boosts. The
 * engine owns the writes (pulses, decay, capture, the chosen district); the
 * rates, tooltips and tests read through here. See `game_design/mana.md`.
 */
import { MONUMENTS, MONUMENT_STEPS } from '../data/monuments.js';
import { JOBS } from '../data/jobs.js';
import { RESOURCES } from '../data/resources.js';
import type { CappedResource, ResourceEnum } from '../data/resources.js';
import { AETHERIC_INFLUENCE_PER_AETHER, getAetherFloorSchedule, getDiffusedAetherFloor, AETHER_JOB_NEEDS, BOOSTABLE_DISTRICTS, DIVINER_PULL_RATE, CRYSTALLIZER_PULL_RATE, INFUSER_PULL_RATE, JOB_DISTRICT, SHAMAN_BOOST_COEF, SHAMAN_PULL_RATE, RESOURCE_DISTRICTS, SHAMAN_NEAR_CAP_FRACTION, SHAMAN_STEP_STOCK_MULTIPLE, SHAMAN_SWITCH_MARGIN, getAttunementMode } from '../data/mana.js';
import type { BoostableDistrict } from '../data/mana.js';
import type { WorldState } from '../types/worldState.js';
import { NEUTRAL_STATS } from '../data/species.js';
import { getAverageStats, getStatFactor } from './stats.js';
import { getEnabledBoostTechsState, getMaxStorageState, getMonumentCopyCostState, getMonumentProgress, isMonumentBuilding } from './engineLogic.js';

/** The jobs that pull aether from the world pool. */
const PULLER_JOB_IDS: readonly string[] = ['shaman', 'diviner', 'infuser', 'crystallizer'];

/** The share of the pool one neutral worker of a puller job pulls each second. */
const PULL_RATES: Readonly<Record<string, number>> = {
  'shaman': SHAMAN_PULL_RATE,
  'diviner': DIVINER_PULL_RATE,
  'infuser': INFUSER_PULL_RATE,
  'crystallizer': CRYSTALLIZER_PULL_RATE,
};

/**
 * The multiplier a puller's aether pull is scaled by: each divination
 * (target) past the first adds `consumptionPerExtraTarget` of the base, so N
 * targets scale it by `1 + extra × (N - 1)`. 1 for a job with no target
 * choice, or with at most one target on.
 */
export function getAetherPullMultiplierState(state: WorldState, jobId: string): number {
  const extra = JOBS[jobId]?.targetConfig?.consumptionPerExtraTarget;
  if (extra === undefined) {return 1;}

  const count = getEnabledBoostTechsState(state, jobId).size;

  return count <= 1 ? 1 : 1 + extra * (count - 1);
}

/**
 * The aether each puller job captures per second. Pullers draw in job
 * priority order: each takes its rate (`SHAMAN_PULL_RATE` for a shaman,
 * `DIVINER_PULL_RATE` for a diviner) of what is left in the pool per worker, scaled by the workers' aether sensitivity, so a puller higher in the
 * job order leaves less for the ones below it. Never more than the pool holds.
 */
export function getManaCaptures(state: WorldState): Map<string, number> {
  const captures = new Map<string, number>();
  const order = state.jobOrder ?? [];
  const rank = (jobId: string): number => {
    const index = order.indexOf(jobId);

    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  // Pullers draw on the pool plus what is left of the floor the player bought;
  // the floor is never drawn down.
  let remaining = Math.max(0, state.worldMana) + getDiffusedAetherFloor(state.aetherFloor ?? 0, state.gameTime);

  for (const jobId of [...PULLER_JOB_IDS].sort((a, b) => rank(a) - rank(b))) {
    const job = state.jobs[jobId];

    if (!job || job.workers <= 0 || remaining <= 0) {
      captures.set(jobId, 0);
      continue;
    }

    const stats = getAverageStats(job.species, (speciesId) =>
      state.species[speciesId]?.stats ?? NEUTRAL_STATS);
    const pull = job.workers * getStatFactor(stats.manaSensitivity) * (PULL_RATES[jobId] ?? SHAMAN_PULL_RATE)
      * getAetherPullMultiplierState(state, jobId);
    const captured = Math.min(remaining, Math.max(0, pull) * remaining);

    captures.set(jobId, captured);
    remaining -= captured;
  }

  return captures;
}

/**
 * The aetheric influence each puller job earns per second at its base rate:
 * the aether it actually draws (`getManaCaptures`) times
 * `AETHERIC_INFLUENCE_PER_AETHER`, before the influence accrual multiplier.
 * Only jobs that drew something are listed.
 */
export function getAethericInfluenceBases(state: WorldState): Map<string, number> {
  const bases = new Map<string, number>();

  for (const [jobId, captured] of getManaCaptures(state)) {
    if (captured > 0) {bases.set(jobId, captured * AETHERIC_INFLUENCE_PER_AETHER);}
  }

  return bases;
}

/** The mana the staffed shamans pull from the pool each second. */
export function getManaCapturePerSecond(state: WorldState): number {
  return getManaCaptures(state).get('shaman') ?? 0;
}

/** The mana every puller (shamans and diviners) pulls from the pool each second. */
export function getTotalManaCapturePerSecond(state: WorldState): number {
  let total = 0;

  for (const captured of getManaCaptures(state).values()) {total += captured;}

  return total;
}

/**
 * Whether an aether job is working: for a job that needs aether (the diviner,
 * the infuser), at least one is staffed and each captures on average at least
 * its need per second (scaled by its aether pull multiplier). True for any
 * other job.
 */
export function isAetherJobWorkingState(state: WorldState, jobId: string): boolean {
  const needs = AETHER_JOB_NEEDS[jobId];

  if (!needs) {return true;}

  const workers = state.jobs[jobId]?.workers ?? 0;

  if (workers <= 0) {return false;}

  return (getManaCaptures(state).get(jobId) ?? 0) / workers >= needs.need * getAetherPullMultiplierState(state, jobId);
}

/**
 * How well an aether job is working, from 0 to 1: 0 while it is not working,
 * its `minEfficiency` while each worker captures just its need, rising
 * linearly to 1 at `fullMultiple` times that. 1 for a job that needs no
 * aether. A job a diviner powers (the oil driller) and the infuser scale
 * their production by it.
 */
export function getAetherEfficiencyState(state: WorldState, jobId: string): number {
  const needs = AETHER_JOB_NEEDS[jobId];

  if (!needs) {return 1;}

  const workers = state.jobs[jobId]?.workers ?? 0;

  if (workers <= 0) {return 0;}

  const multiple = (getManaCaptures(state).get(jobId) ?? 0) / workers / (needs.need * getAetherPullMultiplierState(state, jobId));

  if (multiple < 1) {return 0;}

  const progress = Math.min(1, (multiple - 1) / (needs.fullMultiple - 1));

  return needs.minEfficiency + (1 - needs.minEfficiency) * progress;
}

/** The purchased aether floor, what is left of it now, and when it next steps. */
export function getAetherFloorScheduleState(state: WorldState): ReturnType<typeof getAetherFloorSchedule> {
  return getAetherFloorSchedule(state.aetherFloor ?? 0, state.gameTime);
}

/**
 * The aether one worker of a job captures per second, 0 for an unstaffed job.
 * A job with `aetherProportional` yields in proportion to it.
 */
export function getAetherCapturePerWorkerState(state: WorldState, jobId: string): number {
  const workers = state.jobs[jobId]?.workers ?? 0;

  return workers <= 0 ? 0 : (getManaCaptures(state).get(jobId) ?? 0) / workers;
}

/** Whether the diviners are working (see `isAetherJobWorkingState`). */
export function isDivinerWorkingState(state: WorldState): boolean {
  return isAetherJobWorkingState(state, 'diviner');
}

/** How well the diviners are working, from 0 to 1 (see `getAetherEfficiencyState`). */
export function getDivinerEfficiencyState(state: WorldState): number {
  return getAetherEfficiencyState(state, 'diviner');
}

/** The production multiplier a given capture rate grants the boosted district. */
export function getManaBoostFor(capturedPerSecond: number): number {
  return 1 + SHAMAN_BOOST_COEF * Math.log10(1 + Math.max(0, capturedPerSecond));
}

/** The production multiplier the shamans give their district right now. */
export function getShamanBoostState(state: WorldState): number {
  return getManaBoostFor(getManaCapturePerSecond(state));
}

/**
 * The shaman boost on one job's production: the district multiplier when the
 * job's building sits in the boosted district, 1 for every other job.
 */
export function getJobShamanBoostState(state: WorldState, jobId: string): number {
  if (JOB_DISTRICT[jobId] !== state.shamanDistrict) {return 1;}

  return getShamanBoostState(state);
}

/**
 * Which part of a monument's bill each district would produce.
 *
 * A bill line is worth `amount × baseFactor`; influence lines (the sink) are
 * left out. A line's value goes to the district that produces its resource,
 * split evenly when several do, and is dropped when no boostable district
 * makes it.
 */
export function getBillDistrictValues(
  bill: Partial<Record<ResourceEnum, number>>,
): Map<BoostableDistrict, number> {
  const values = new Map<BoostableDistrict, number>();

  for (const [key, amount] of Object.entries(bill) as [ResourceEnum, number][]) {
    const entry = RESOURCES[key];

    if (!entry || entry.category === 'influence') {continue;}

    const districts = RESOURCE_DISTRICTS.get(key);

    if (!districts || districts.length === 0) {continue;}

    const share = (amount * entry.baseFactor) / districts.length;

    for (const district of districts) {
      values.set(district, (values.get(district) ?? 0) + share);
    }
  }

  return values;
}

/** The value of a whole bill: `amount × baseFactor` summed, influence left out. */
export function getBillValue(bill: Partial<Record<ResourceEnum, number>>): number {
  let value = 0;

  for (const [key, amount] of Object.entries(bill) as [ResourceEnum, number][]) {
    const entry = RESOURCES[key];

    if (!entry || entry.category === 'influence') {continue;}

    value += amount * entry.baseFactor;
  }

  return value;
}

/**
 * The monuments the shamans can follow, in catalog order: those with at least
 * one step paid, whose build is still toggled on. A finished copy resets to
 * 0%, and a monument the player switched off is ignored.
 */
export function getMonumentsBeingBuilt(state: WorldState): string[] {
  return MONUMENTS
    .filter((m) => isMonumentBuilding(state, m.id) && getMonumentProgress(state, m.id) >= 1)
    .map((m) => m.id);
}

/**
 * Whether a bill line no longer needs the shamans' help: the resource is
 * capped and its stock is at the cap, or is at least `SHAMAN_NEAR_CAP_FRACTION`
 * of it while also covering `SHAMAN_STEP_STOCK_MULTIPLE` steps (1% of the
 * copy's whole amount of that resource) of the build. `copyAmount` is the
 * resource's amount in the copy's whole bill.
 */
export function isBillLineSatisfied(state: WorldState, resource: ResourceEnum, copyAmount: number): boolean {
  if (!RESOURCES[resource]?.capped) {return false;}

  const cap = getMaxStorageState(state, resource as CappedResource);

  if (cap <= 0) {return false;}

  const stock = state.resources[resource] ?? 0;

  if (stock >= cap) {return true;}

  const step = copyAmount / MONUMENT_STEPS;

  return stock >= cap * SHAMAN_NEAR_CAP_FRACTION && stock >= step * SHAMAN_STEP_STOCK_MULTIPLE;
}

/**
 * A monument's bill for the copy in progress, as the attunement weighs it:
 * whole, or what is still unpaid. Lines whose resource is already satisfied
 * (`isBillLineSatisfied`) are left out, so they weigh 0 when the attunement
 * picks a district or a monument. The boost and the overflow into influence
 * do not read this.
 */
function getBasisBill(
  state: WorldState,
  monumentId: string,
  basis: 'total' | 'remaining',
): Partial<Record<ResourceEnum, number>> {
  const bill = getMonumentCopyCostState(state, monumentId);
  const unpaid = basis === 'total' ? 1 : 1 - getMonumentProgress(state, monumentId) / 100;

  return Object.fromEntries(
    Object.entries(bill)
      .filter(([key, amount]) => !isBillLineSatisfied(state, key as ResourceEnum, amount ?? 0))
      .map(([key, amount]) => [key, (amount ?? 0) * unpaid]),
  );
}

/**
 * The per-district value the attunement mode follows right now, or null when
 * no monument is being built (or nothing in the followed bill is produced by
 * a boostable district).
 *
 * `all` adds up the bills of every monument being built; `cheapest` and
 * `priciest` pick one monument by the value of its bill (read the way the
 * mode reads it) and ties go to the earliest in the catalog.
 */
export function getAttunementValues(state: WorldState): Map<BoostableDistrict, number> | null {
  const building = getMonumentsBeingBuilt(state);

  if (building.length === 0) {return null;}

  const mode = getAttunementMode(state.settings.shamanAttunement.mode);
  const values = new Map<BoostableDistrict, number>();

  const addBill = (monumentId: string) => {
    for (const [district, value] of getBillDistrictValues(getBasisBill(state, monumentId, mode.basis))) {
      values.set(district, (values.get(district) ?? 0) + value);
    }
  };

  if (mode.monuments === 'all') {
    building.forEach(addBill);
  } else {
    let chosen: string | undefined;
    let chosenValue = 0;

    for (const id of building) {
      const value = getBillValue(getBasisBill(state, id, mode.basis));

      if (chosen === undefined || (mode.monuments === 'cheapest' ? value < chosenValue : value > chosenValue)) {
        chosen = id;
        chosenValue = value;
      }
    }

    if (chosen !== undefined) {addBill(chosen);}
  }

  for (const value of values.values()) {
    if (value > 0) {return values;}
  }

  return null;
}

/**
 * The district the shamans should boost now.
 *
 * With no monument to follow it is the fallback district, at once. Otherwise
 * it is the district with the largest value, but the boost only leaves its
 * current district when the new top beats the current one by
 * `SHAMAN_SWITCH_MARGIN` or more, so two close districts cannot trade the
 * boost back and forth as the bills shrink.
 */
export function resolveShamanDistrict(state: WorldState): BoostableDistrict {
  const values = getAttunementValues(state);

  if (!values) {return state.settings.shamanAttunement.fallbackDistrict;}

  let top: BoostableDistrict = state.settings.shamanAttunement.fallbackDistrict;
  let topValue = -1;

  // Ties go to the earlier district in display order.
  for (const district of BOOSTABLE_DISTRICTS) {
    const value = values.get(district) ?? 0;

    if (value > topValue) {
      top = district;
      topValue = value;
    }
  }

  const current = state.shamanDistrict;

  if (top === current) {return current;}

  const currentValue = values.get(current) ?? 0;

  return topValue >= currentValue * (1 + SHAMAN_SWITCH_MARGIN) ? top : current;
}
