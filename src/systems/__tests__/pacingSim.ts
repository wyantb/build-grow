import GameEngine from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import type { Resource, ResourceOptional } from '../../types/worldState.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { TECHNOLOGIES, TECH_PERIODS, type PeriodId, type TechnologyEntry } from '../../data/technologies.js';
import { BUILDING_TYPES, getScaledCost } from '../../data/buildings.js';
import { MARKET_RESOURCES, getSellPrice, type MarketResource } from '../../data/market.js';
import { CAPPED_RESOURCES, type CappedResource } from '../../data/resources.js';

/**
 * The pacing simulator: the runnable half of
 * game_design/progression-timing.md.
 *
 * A controller plays the canonical policy — a slightly suboptimal,
 * typical first-rebirth player — on a real engine, ticking until a
 * milestone lands. The pacing test asserts the milestone arrives inside
 * an approved time band, so a balance change that breaks pacing fails
 * in CI instead of in a playtest.
 *
 * Why bands and not point values: births are Bernoulli rolls and the
 * policy is one point in a wide space of player skill. The band is the
 * deliverable.
 */

// ---------------------------------------------------------------- policy

/**
 * Buildings the policy builds eagerly, in preference order.
 *
 * The order encodes the canonical player from the doc: basics first
 * (food and wood), then the research and paper chain, then the bronze
 * chain, then the late-bronze content.
 */
const POLICY_BUILD_ORDER = [
  'farm',
  'lumberjack',
  'quarry',
  'shed',
  'grain_silo',
  'estate',
  'pottery_studio',
  'paper_mill',
  'library',
  'copper_mine',
  'tin_mine',
  'copper_kiln',
  'brazier',
  'explorers_guild',
  'theatre',
  'market',
  'caravanserai',
] as const;

/** Hard cap on copies of a building, so scaling costs stay sane. */
const POLICY_BUILD_CAPS: Record<string, number> = {
  farm: 16,
  lumberjack: 4,
  quarry: 4,
  shed: 4,
  grain_silo: 2,
  estate: 2,
  pottery_studio: 3,
  paper_mill: 6,
  library: 4,
  copper_mine: 3,
  tin_mine: 3,
  copper_kiln: 2,
  brazier: 1,
  explorers_guild: 3,
  theatre: 2,
  market: 1,
  caravanserai: 2,
  hut: Infinity,
};

/** A small food stock the policy keeps above any building's cost. */
const FOOD_RESERVE = 100;

/**
 * Below this food stock, idle hands stay home (unemployed people feed
 * themselves exactly); above it, they gather as settlers.
 */
const SETTLER_FOOD_FLOOR = 200;

/**
 * The bronze stock the policy keeps banked before it lets the
 * bronzesmith light its forge.
 *
 * The bronzesmith's upkeep (-0.4 bronze/tick) outruns two casters'
 * output at human stats, so a tender staffed from day one pins bronze
 * at zero and the bronze-priced buildings (explorers' guild, theatre)
 * can never be paid for. Holding the tender off until the stock covers
 * the era's bronze costs lets the casters bank it first.
 */
const BRONZE_RESERVE = 12;

/**
 * Research candidates in canonical order: earlier periods first, then
 * cheapest first within a period.
 *
 * The order is a preference, not a fence: a tech that is not yet
 * affordable (research storage caps at 200 until a library is built)
 * must not block the affordable techs behind it, or the world
 * deadlocks with research pinned at the cap.
 */
function researchCandidates(engine: GameEngine): TechnologyEntry[] {
  const done = new Set(engine.getState().researchedTechnologies);
  const periodIndex = (p: PeriodId) => Object.keys(TECH_PERIODS).indexOf(p);
  // The first-rebirth player banks gold from trade, not the iron age: cap
  // research at the late-bronze period so iron-age techs do not soak up
  // the research (and the librarians) the rebirth run needs for gold.
  const firstRebirthCeiling = periodIndex('late_bronze');

  return Object.values(TECHNOLOGIES)
    .filter((t) => !done.has(t.id))
    .filter((t) => t.prereqs.every((p) => done.has(p)))
    .filter((t) => periodIndex(t.period) <= firstRebirthCeiling)
    .sort((a, b) =>
      periodIndex(a.period) - periodIndex(b.period)
      || a.researchCost - b.researchCost,
    );
}
/** Whether the engine can pay `cost` while keeping the food reserve. */
function canPayWithReserve(
  resources: Resource,
  cost: ResourceOptional,
): boolean {
  for (const [key, amount] of Object.entries(cost)) {
    const have = resources[key as keyof Resource] ?? 0;

    if (key === 'food') {
      if (have - (amount ?? 0) < FOOD_RESERVE) {return false;}
    } else if (have < (amount ?? 0)) {
      return false;
    }
  }

  return true;
}

/** Cost of the next copy of `buildingId`, scaled by copies already built. */
function nextCost(engine: GameEngine, buildingId: string): ResourceOptional {
  const type = BUILDING_TYPES.find((b) => b.id === buildingId)!;
  const count = engine.getState().buildingCounts[buildingId] ?? 0;

  return getScaledCost(type.cost, count);
}

/** Rough magnitude of a cost, for ordering candidates. */
function costWeight(cost: ResourceOptional): number {
  let sum = 0;

  for (const [, amount] of Object.entries(cost)) {
    sum += amount ?? 0;
  }

  return sum;
}

/**
 * The market step: sell whatever is near its cap.
 *
 * Sell orders only execute when stock exists, so the policy keeps one
 * sell allocation on the most-capped resource and lets it run.
 */
function marketStep(engine: GameEngine): void {
  if (!engine.isMarketBuilt()) {return;}

  let best: MarketResource | null = null;
  let bestValue = 0;

  for (const resource of MARKET_RESOURCES) {
    // Only capped resources have a cap to overflow.
    if (!CAPPED_RESOURCES.includes(resource as CappedResource)) {continue;}

    const have = engine.getState().resources[resource];
    const cap = engine.getMaxStorage(resource as CappedResource);

    // A cap of 0 means the resource is tech-gated and not yet unlocked
    // (iron before iron_mining, etc.): there is no stock to sell and no
    // storage to overflow, so skip it — otherwise its high sell price
    // would win the `have >= cap * 0.8` test trivially (0 >= 0) and pin
    // the sell allocation on a resource the player cannot supply.
    if (cap <= 0) {continue;}

    // Near the cap is surplus. Among the surpluses, sell the dearest:
    // a trade position is scarce, so a real player sells what pays.
    if (have < cap * 0.8) {continue;}

    const value = getSellPrice(resource);

    if (value > bestValue) {
      bestValue = value;
      best = resource;
    }
  }

  if (best) {
    engine.setMarketAllocation('sell', best, 1);
  }
}

/**
 * Workforce priorities: earlier entries are staffed first.
 *
 * Food and the raw materials come first (a starved city researches
 * nothing), then the bronze chain, then the late-bronze specialists.
 */
const POLICY_JOB_PRIORITY: Array<{ jobId: string; cap: number }> = [
  { jobId: 'lumberjack', cap: Infinity },
  { jobId: 'quarrier', cap: Infinity },
  { jobId: 'ceramist', cap: 3 },
  { jobId: 'copper_miner', cap: Infinity },
  { jobId: 'tin_miner', cap: Infinity },
  { jobId: 'bronze_caster', cap: 2 },
  { jobId: 'paper_maker', cap: 6 },
  { jobId: 'librarian', cap: 3 },
  { jobId: 'brazier_tender', cap: 1 },
  { jobId: 'explorer', cap: 3 },
  { jobId: 'playwright', cap: 2 },
  { jobId: 'chief', cap: 2 },
  { jobId: 'merchant', cap: 2 },
];

/**
 * The food-rate floor the policy farms to, in units per second.
 *
 * Farmers are staffed to demand, not to capacity: an uncapped farmer
 * run absorbs every citizen and the bronzesmith never lights its forge.
 */
const FOOD_RATE_FLOOR = 0.5;

/**
 * Re-staff the whole workforce in priority order.
 *
 * Everyone is returned to the default job first, so a job built later
 * can actually draw workers — otherwise the first-staffed jobs absorb
 * every newborn and the bronzesmith never lights its forge.
 */
function rebalanceWorkforce(engine: GameEngine): void {
  const state = engine.getState();

  // Return every worker to the default job.
  for (const [jobId, job] of Object.entries(state.jobs)) {
    if (job.workers > 0 && jobId !== state.defaultJob) {
      engine.assignWorkers(jobId, -job.workers);
    }
  }

  // Staff in priority order, respecting each job's slot capacity and
  // the policy's own per-job cap. The bronzesmith waits for the bronze
  // reserve: its upkeep drains the stock the bronze-priced buildings
  // need to be paid from. The librarian and the chief multiply
  // research, so once every tech in the first-rebirth scope is
  // researched they step aside and their paper goes to the playwrights.
  // The scope is late-bronze and earlier (see researchCandidates): the
  // iron age is a post-rebirth goal, so its techs do not keep the
  // librarians pinned on research while gold waits to be banked.
  const done = new Set(engine.getState().researchedTechnologies);
  const periodIndex = (p: PeriodId) => Object.keys(TECH_PERIODS).indexOf(p);
  const firstRebirthCeiling = periodIndex('late_bronze');
  const anyResearchableLeft = Object.values(TECHNOLOGIES).some(
    (t) => !done.has(t.id)
      && t.prereqs.every((p) => done.has(p))
      && periodIndex(t.period) <= firstRebirthCeiling,
  );
  const allTechsDone = !anyResearchableLeft;

  for (const { jobId, cap: wanted } of POLICY_JOB_PRIORITY) {
    const live = engine.getState();
    const job = live.jobs[jobId];

    if (!job) {continue;}
    if (jobId === 'brazier_tender' && live.resources.bronze < BRONZE_RESERVE) {continue;}

    const cap = (jobId === 'librarian' || jobId === 'chief') && allTechsDone
      ? 0
      : wanted;

    const want = Math.min(job.capacity, cap) - job.workers;

    if (want > 0) {
      engine.assignWorkers(jobId, want);
    }
  }

  // Farmers to demand: add farmers until the food rate clears the
  // floor. An unemployed person feeds themselves exactly, so the loop
  // can stop with people still idle.
  const farmJob = engine.getState().jobs['farmer'];

  if (farmJob) {
    let guard = 0;

    while (guard++ < 200) {
      const live = engine.getState();
      const idle = live.jobs[live.defaultJob]?.workers ?? 0;

      if (idle <= 0) {break;}
      if (live.jobs['farmer']!.workers >= live.jobs['farmer']!.capacity) {break;}
      if (engine.getResourceRates().food >= FOOD_RATE_FLOOR) {break;}

      engine.assignWorkers('farmer', 1);
    }
  }

  // Idle hands: gather as settlers while food is comfortable, stay home
  // (feeding themselves exactly) when it runs low.
  const live = engine.getState();
  const idle = live.jobs[live.defaultJob]?.workers ?? 0;

  if (live.resources.food > SETTLER_FOOD_FLOOR) {
    if (idle > 0) {engine.assignWorkers('settler', idle);}
  } else {
    const settlers = live.jobs['settler']?.workers ?? 0;

    if (settlers > 0) {engine.assignWorkers('settler', -settlers);}
  }
}

/**
 * One policy step, taken every growth interval (25 ticks).
 *
 * Priority order — the shape of a typical player's attention:
 *   1. Research: cheapest period-appropriate tech when affordable.
 *   2. Housing: a hut when the next birth would hit capacity.
 *   3. Build: the next building in the preference order.
 *   4. Staff: fill every staffable slot from the default job.
 *   5. Market: sell the surplus of whatever is near its cap.
 */
export function policyStep(engine: GameEngine): void {
  const state = engine.getState();

  // 1. Research the first affordable tech in canonical order.
  for (const tech of researchCandidates(engine)) {
    if (engine.canAffordResearch(tech.id)) {
      engine.researchTechnology(tech.id);
      break;
    }
  }

  // 2. Housing: a hut when the next birth would hit capacity.
  const pop = engine.getPopulation();
  const cap = engine.getPopulationCapacity();

  if (pop + 1 >= cap) {
    engine.addBuilding('hut');
  }

  // 3. Build the next building in preference order: the first entry in
  // POLICY_BUILD_ORDER that is visible, under its cap, and affordable.
  const visible = new Set(state.unlockedBuildings);

  for (const id of POLICY_BUILD_ORDER) {
    const count = state.buildingCounts[id] ?? 0;

    if (!visible.has(id) || count >= (POLICY_BUILD_CAPS[id] ?? 1)) {continue;}

    const cost = nextCost(engine, id);

    if (costWeight(cost) === 0) {continue;}
    if (!canPayWithReserve(state.resources, cost)) {continue;}

    if (engine.addBuilding(id)) {
      break;
    }
  }

  // 4. Rebalance the workforce. Newborns land in the default job and a
  // player who never rebalances sees them absorbed by whatever job was
  // staffed first. So the policy re-staffs from scratch, in priority
  // order, every step: the tools that feed and supply the era come
  // first, the late-bronze specialists come last.
  rebalanceWorkforce(engine);

  // 5. Market.
  marketStep(engine);
}

// ------------------------------------------------------------- simulator

interface MilestoneResult {
  ticks: number;
  minutes: number;
}

/** Seeded LCG, matching the pattern gameEngine.test.ts uses. */
function seededRng(seed: number): () => number {
  let s = seed;

  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;

    return s / 0xffffffff;
  };
}

/**
 * Run the canonical policy until `isDone` holds, at most `maxTicks`.
 * Returns null if the cap was hit without the milestone landing.
 */
export function simulate(
  isDone: (engine: GameEngine) => boolean,
  maxTicks: number,
  seed = 12345,
): MilestoneResult | null {
  const engine = new GameEngine(createInitialState(), seededRng(seed));

  // One policy step every growth interval (25 ticks).
  const STEP_INTERVAL = 25;

  let elapsed = 0;

  while (elapsed < maxTicks) {
    if (isDone(engine)) {break;}

    const step = Math.min(STEP_INTERVAL, maxTicks - elapsed);
    engine.runTicks(step);
    elapsed += step;
    policyStep(engine);
  }

  if (!isDone(engine)) {return null;}

  return { ticks: elapsed, minutes: elapsed / TICKS_PER_SECOND / 60 };
}

/** Approved first-rebirth bands, in minutes at 1x speed.
 *
 * The bounds are the canonical policy's measured outcomes, padded to
 * absorb birth-roll variance and the player-skill spread the doc
 * calls out. A milestone landing outside its band is a regression the
 * band is asking a human to look at.
 */
export const BANDS = {
  bronzeAgeEntry: { min: 2, max: 10 },
  firstVillageDiscovered: { min: 15, max: 35 },
  firstVillageFriendly: { min: 20, max: 40 },
  firstRebirth: { min: 20, max: 40 },
} as const;
