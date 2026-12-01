import GameEngine from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import type { Resource, ResourceOptional } from '../../types/worldState.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { TECHNOLOGIES, TECH_PERIODS, type PeriodId, type TechnologyEntry, type TechnologyId } from '../../data/technologies.js';
import { BUILDING_TYPES, getBuildingScaledCost } from '../../data/buildings.js';
import { MARKET_RESOURCES, getSellPrice, type MarketResource } from '../../data/market.js';
import { CAPPED_RESOURCES, type CappedResource } from '../../data/resources.js';

/**
 * The pacing simulator: a runnable model of the canonical player policy.
 *
 * A controller plays the canonical policy — a slightly suboptimal,
 * typical first-rebirth player — on a real engine, ticking until a
 * milestone lands. The pacing test asserts the milestone arrives inside
 * an approved time band, so a balance change that breaks pacing fails
 * in CI instead of in a playtest.
 *
 * See the "Pacing sim model" section of AGENTS.md for how to run the
 * simulator, re-measure bands, and add milestones.
 *
 * Why bands and not point values: births are Bernoulli rolls and the
 * policy is one point in a wide space of player skill. The band is the
 * deliverable.
 */

// ---------------------------------------------------------------- policy

/**
 * The scope a simulation plays to.
 *
 * `firstRebirth` is the canonical run: bank gold for rebirth, cap research
 * at the late-bronze period. `ironAge` continues past rebirth scope into
 * the iron period, researching the iron tool suite and philosophy.
 */
export type Scope = 'firstRebirth' | 'ironAge';

const PERIOD_INDEX = (p: PeriodId) => Object.keys(TECH_PERIODS).indexOf(p);
const SCOPE_CEILING: Record<Scope, number> = {
  firstRebirth: PERIOD_INDEX('late_bronze'),
  ironAge: PERIOD_INDEX('iron'),
};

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
  // Iron age: the iron chain (mine → smelter → blacksmith) and the
  // academia that lifts the research cap enough to hold the iron suite.
  'iron_mine',
  'iron_smelter',
  'blacksmith',
  'academia',
] as const;

/** Hard cap on copies of a building, so scaling costs stay sane. */
const POLICY_BUILD_CAPS: Record<string, number> = {
  farm: 16,
  lumberjack: 4,
  quarry: 4,
  shed: 8,
  grain_silo: 2,
  estate: 2,
  pottery_studio: 3,
  paper_mill: 8,
  library: 4,
  copper_mine: 3,
  tin_mine: 3,
  copper_kiln: 2,
  brazier: 1,
  explorers_guild: 3,
  theatre: 2,
  market: 1,
  caravanserai: 2,
  iron_mine: 3,
  iron_smelter: 2,
  blacksmith: 2,
  academia: 1,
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
 * The iron stock the policy keeps banked before it lets the blacksmith
 * light its forge. The blacksmith's upkeep (-0.4 iron/tick) outruns a
 * single smelter's output, so a tender staffed too early pins iron at
 * zero and the iron-priced buildings (blacksmith itself, academia) can
 * never be paid for. Mirrors the bronzesmith/bronze reserve logic.
 */
const IRON_RESERVE = 12;

/**
 * The paper stock the policy keeps banked while a paper-priced building
 * (library, academia) is still pending. Librarians consume paper as fast
 * as paper makers produce it, so with all librarians staffed the stock
 * flatlines at zero and the next library or academia — which raise the
 * research cap the iron suite needs — can never be paid for. Holding the
 * librarians off until the stock clears the highest pending paper cost
 * lets the paper bank first, the same pattern as the bronze/iron reserves.
 */
const PAPER_RESERVE = 220;

/**
 * The reinforcement techs and the material they band sheds with.
 *
 * `bronze_reinforcement` (135 bronze) and `iron_reinforcement` (135 iron)
 * are the most valuable storage upgrades in their era: each adds +100
 * paper, copper, tin and bronze/iron storage per shed, plus more wood,
 * stone and clay. A player who skips them hits storage ceilings that
 * stall the research chain (the iron age's paper cap, in particular).
 * The canonical policy therefore treats them as priorities, not
 * extras: while one is unresearched, the matching forge is held off
 * until enough material banks to pay its cost, the same reserve
 * pattern that keeps the forge from draining the era's building stock.
 */
const REINFORCEMENT_TECHS: Array<{ id: TechnologyId; material: 'bronze' | 'iron'; cost: number }> = [
  { id: 'bronze_reinforcement', material: 'bronze', cost: 135 },
  { id: 'iron_reinforcement', material: 'iron', cost: 135 },
];

/**
 * The material cost the policy banks before lighting a forge: the era's
 * flat reserve, plus the material cost of any reinforcement tech that is
 * unresearched and within scope. Returns 0 for a material whose
 * reinforcement is already done or out of scope.
 */
function forgeMaterialReserve(
  engine: GameEngine,
  material: 'bronze' | 'iron',
  scope: Scope,
): number {
  const done = new Set(engine.getState().researchedTechnologies);
  const ceiling = SCOPE_CEILING[scope];

  for (const r of REINFORCEMENT_TECHS) {
    if (r.material !== material) {continue;}
    if (done.has(r.id)) {continue;}
    const tech = TECHNOLOGIES[r.id];
    if (!tech) {continue;}
    // Only bank for a reinforcement whose prereqs are met and whose
    // period is in scope. A reinforcement whose prereqs are not yet
    // researched is not reachable this run, so banking for it would
    // hold the forge off forever.
    if (PERIOD_INDEX(tech.period) > ceiling) {continue;}
    if (!tech.prereqs.every((p) => done.has(p))) {continue;}

    return r.cost;
  }

  return 0;
}

/**
 * Research candidates in canonical order: earlier periods first, then
 * cheapest first within a period.
 *
 * The order is a preference, not a fence: a tech that is not yet
 * affordable (research storage caps at 200 until a library is built)
 * must not block the affordable techs behind it, or the world
 * deadlocks with research pinned at the cap.
 */
function researchCandidates(engine: GameEngine, scope: Scope = 'firstRebirth'): TechnologyEntry[] {
  const done = new Set(engine.getState().researchedTechnologies);
  const ceiling = SCOPE_CEILING[scope];

  return Object.values(TECHNOLOGIES)
    .filter((t) => !done.has(t.id))
    .filter((t) => t.prereqs.every((p) => done.has(p)))
    .filter((t) => PERIOD_INDEX(t.period) <= ceiling)
    .sort((a, b) =>
      PERIOD_INDEX(a.period) - PERIOD_INDEX(b.period)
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
  const state = engine.getState();
  const count = state.buildingCounts[buildingId] ?? 0;

  return getBuildingScaledCost(type, count, new Set(state.researchedTechnologies));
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
 * Whether a paper-priced building in the build order is still pending:
 * visible, under its cap, but its paper cost is not yet met. The
 * librarian gate (see PAPER_RESERVE) uses this to decide when to step
 * aside so paper banks for the next library or academia.
 */
function paperPricedBuildingPending(engine: GameEngine): boolean {
  const state = engine.getState();
  const visible = new Set(state.unlockedBuildings);

  for (const id of POLICY_BUILD_ORDER) {
    const count = state.buildingCounts[id] ?? 0;
    if (!visible.has(id) || count >= (POLICY_BUILD_CAPS[id] ?? 1)) {continue;}

    const cost = nextCost(engine, id);
    const paperCost = cost.paper ?? 0;

    if (paperCost > 0 && state.resources.paper < paperCost) {
      return true;
    }
  }

  return false;
}

/**
 * The market step: sell whatever is near its cap.
 *
 * Sell orders only execute when stock exists, so the policy keeps one
 * sell allocation on the most-capped resource and lets it run.
 */
function marketStep(engine: GameEngine, scope: Scope = 'firstRebirth'): void {
  if (!engine.isMarketBuilt()) {return;}

  let best: MarketResource | null = null;
  let bestValue = 0;

  // Raw construction materials (wood, stone) are never sold. They bank
  // for huts, sheds, libraries and every iron building, and the hut cost
  // scales 1.35x per copy — so a surplus at the wood/stone cap is the
  // reserve that buys the next hut, not surplus to liquidate. Selling
  // them would cap housing growth and strand the iron chain below the
  // research storage it needs. A player sells the dearer alloys instead.
  const CONSTRUCTION_MATERIALS = new Set(['wood', 'stone']);

  // A material whose reinforcement is still pending is also held back:
  // the market would otherwise sell the stock as surplus (it crosses the
  // 80%-of-cap threshold before it reaches the 135-unit material cost),
  // and the reinforcement never affords. See forgeMaterialReserve.
  const heldForReinforcement = new Set<'bronze' | 'iron'>();
  if (forgeMaterialReserve(engine, 'bronze', scope) > 0) {heldForReinforcement.add('bronze');}
  if (forgeMaterialReserve(engine, 'iron', scope) > 0) {heldForReinforcement.add('iron');}

  for (const resource of MARKET_RESOURCES) {
    // Only capped resources have a cap to overflow.
    if (!CAPPED_RESOURCES.includes(resource as CappedResource)) {continue;}
    if (CONSTRUCTION_MATERIALS.has(resource)) {continue;}
    if (heldForReinforcement.has(resource as 'bronze' | 'iron')) {continue;}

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
  { jobId: 'paper_maker', cap: 8 },
  { jobId: 'librarian', cap: 4 },
  { jobId: 'brazier_tender', cap: 1 },
  { jobId: 'explorer', cap: 3 },
  { jobId: 'playwright', cap: 2 },
  { jobId: 'chief', cap: 2 },
  { jobId: 'merchant', cap: 2 },
  // Iron age: the iron chain feeds the blacksmith, and the philosopher
  // spends paper on direct research once the academia is built.
  { jobId: 'iron_miner', cap: Infinity },
  { jobId: 'iron_caster', cap: 2 },
  { jobId: 'blacksmith', cap: 2 },
  { jobId: 'philosopher', cap: Infinity },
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
function rebalanceWorkforce(engine: GameEngine, scope: Scope = 'firstRebirth'): void {
  const state = engine.getState();

  // Return every worker to the default job.
  for (const [jobId, job] of Object.entries(state.jobs)) {
    if (job.workers > 0 && jobId !== state.defaultJob) {
      engine.assignWorkers(jobId, -job.workers);
    }
  }

  // Staff in priority order, respecting each job's slot capacity and
  // the policy's own per-job cap. The bronzesmith waits for the bronze
  // reserve and the blacksmith for the iron reserve: each forge's upkeep
  // drains the stock the era's forge-priced buildings need to be paid
  // from. The librarian and the chief multiply research, so once every
  // tech in scope is researched they step aside and their paper goes to
  // the playwrights (or, in the iron age, the philosophers).
  const done = new Set(engine.getState().researchedTechnologies);
  const ceiling = SCOPE_CEILING[scope];
  const anyResearchableLeft = Object.values(TECHNOLOGIES).some(
    (t) => !done.has(t.id)
      && t.prereqs.every((p) => done.has(p))
      && PERIOD_INDEX(t.period) <= ceiling,
  );
  const allTechsDone = !anyResearchableLeft;

  // Whether a paper-priced building is still pending: visible, under its
  // cap, but not yet paid for. While one is, the librarians (the other
  // paper consumer) step aside so the paper banks for it — see
  // PAPER_RESERVE. The chief boosts research, not paper, so it is not
  // gated.
  const paperPending = paperPricedBuildingPending(engine);

  // The forge reserve rises while a reinforcement tech is unresearched
  // and reachable: the forge's upkeep would otherwise drain the material
  // the reinforcement costs, the same way it drains the era's building
  // stock. See forgeMaterialReserve.
  const bronzeReserve = Math.max(BRONZE_RESERVE, forgeMaterialReserve(engine, 'bronze', scope));
  const ironReserve = Math.max(IRON_RESERVE, forgeMaterialReserve(engine, 'iron', scope));

  for (const { jobId, cap: wanted } of POLICY_JOB_PRIORITY) {
    const live = engine.getState();
    const job = live.jobs[jobId];

    if (!job) {continue;}
    if (jobId === 'brazier_tender' && live.resources.bronze < bronzeReserve) {continue;}
    if (jobId === 'blacksmith' && live.resources.iron < ironReserve) {continue;}
    if (jobId === 'librarian' && paperPending && live.resources.paper < PAPER_RESERVE) {continue;}

    // Paper makers step aside once the paper stock is healthy and no
    // paper-priced building is pending: the iron chain needs the workers
    // more than the capped paper stock needs another producer. A thin
    // margin keeps the philosopher (a paper consumer) fed.
    if (jobId === 'paper_maker' && !paperPending && live.resources.paper >= 50) {
      continue;
    }

    // The playwright only matters for the academia's plays cost (50).
    // Once those are banked it steps aside so its paper feeds the
    // librarians and philosophers the iron research needs; otherwise
    // the paper cap is split across consumers and academia never affords.
    if (jobId === 'playwright' && scope === 'ironAge' && live.resources.plays >= 50) {
      continue;
    }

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
export function policyStep(engine: GameEngine, scope: Scope = 'firstRebirth'): void {
  const state = engine.getState();

  // 1. Research the first affordable tech in canonical order.
  for (const tech of researchCandidates(engine, scope)) {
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
  // first, the era's specialists come last.
  rebalanceWorkforce(engine, scope);

  // 5. Market.
  marketStep(engine, scope);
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
  scope: Scope = 'firstRebirth',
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
    policyStep(engine, scope);
  }

  if (!isDone(engine)) {return null;}

  return { ticks: elapsed, minutes: elapsed / TICKS_PER_SECOND / 60 };
}

/** Approved bands, in minutes at 1x speed.
 *
 * The bounds are the canonical policy's measured outcomes, padded to
 * absorb birth-roll variance and the player-skill spread the doc
 * calls out. A milestone landing outside its band is a regression the
 * band is asking a human to look at.
 *
 * The "~p75" note on each band is a vibe-level read of where the
 * canonical policy tends to land across a handful of seeds, not a
 * formal percentile from a large sample. It is here so a reader can
 * tell at a glance whether a band is tight around the typical outcome
 * or padded wide for safety.
 *
 * Bands are re-measured by running the canonical policy across a spread
 * of seeds (see the "Pacing sim model" section of AGENTS.md for how).
 * The numbers below reflect the post-reinforcement, post-smith-boost
 * balance: bronze/iron shed reinforcements and the raised smith
 * perWorker values (0.25 bronze, 0.35 iron).
 */
export const BANDS = {
  /** ~p75: 6-9 min across ten seeds (range 5.8-9.0). Tight band; the
   *  entry techs are cheap and fast, so the floor is the few minutes it
   *  takes to build a library and bank the first research. */
  bronzeAgeEntry: { min: 3, max: 12 },
  /** The bronze age complete: the four bronze tool techs (hoe/axe/chisel/pick)
   *  the bronzesmith forges — the natural close of the bronze age, before the
   *  late-bronze exploration and theater chains open up. (bronze_reinforcement,
   *  a storage upgrade, is excluded — see BRONZE_AGE_TECHS.)
   *
   *  ~p75: 17-22 min across ten seeds (range 13.0-24.3). The tools share the
   *  bronzesmith, so the spread tracks how fast bronze banks against the
   *  forge's upkeep and the bronze-priced buildings; the 3.5x smith cost
   *  scaling keeps the policy at one bronzesmith, so a second copy is never
   *  the lever. */
  bronzeAgeComplete: { min: 10, max: 28 },
  /** ~p75: 25-31 min across ten seeds (range 23.7-33.3). Village discovery
   *  is gated by the exploration chain (exploration + bronze_machete, both
   *  late-bronze) and the bronzesmith staying lit, so it lands well after
   *  the bronze tool suite. */
  firstVillageDiscovered: { min: 20, max: 38 },
  /** ~p75: 25-31 min across ten seeds (range 23.7-33.3). The first village
   *  is discovered and goes friendly on the same policy step on every seed
   *  measured, so this band mirrors firstVillageDiscovered. The two are kept
   *  as separate milestones because the policy could diverge (a slower
   *  diplomacy build), and the band would catch it. */
  firstVillageFriendly: { min: 20, max: 38 },
  /** ~p75: 28-33 min across ten seeds (range 25.8-35.4). Banking 1000 gold
   *  tracks the village turning friendly (the friendly village's trade opens
   *  the gold tap), so this lands ~2 min after firstVillageFriendly. */
  firstRebirth: { min: 22, max: 40 },
  /** The iron suite — philosophy plus every iron tool tech — researched.
   *
   * ~p75: 35-41 min across ten seeds (range 34.8-44.7). The band is padded
   * wide (30-50) because the iron chain is the most policy-sensitive
   * milestone: it threads population growth, research storage, paper
   * throughput and the iron forge reserve all at once, and a small change
   * to any of them shifts the outcome by several minutes.
   *
   * Measured against the post-smith-boost balance (bronze perWorker 0.25,
   * iron perWorker 0.35, compounding 1.25 × 1.35 ≈ 1.69 with one of each
   * smith) with the canonical policy now purchasing both shed
   * reinforcements (see REINFORCEMENT_TECHS). The reinforcement purchase
   * lifts the paper cap from 200 to ~2040 (bronze + iron reinforcement
   * each add +100 paper per shed, 8 sheds), which dissolved the old
   * academia paper deadlock: the 2nd academia's 270 paper cost is now
   * trivially affordable. The iron run costs ~1 min versus the
   * skip-reinforcement policy because the forge is held off while the
   * 135-unit material cost banks, but the reinforcement lands ~5 min
   * before the iron tool milestone, so the gate releases in time.
   *
   * Known fragility — the iron age is the only milestone with active
   * concerns:
   *  - Housing is the long pole. Population must reach ~70 to staff the
   *    iron chain plus 4 librarians, and hut cost scales 1.35^count. The
   *    sim only clears this because it banks wood/stone (never sells
   *    them) and raises the shed cap to 8 so storage outpaces hut costs.
   *    A balance change to hut scaling or shed storage can re-break this
   *    silently — the symptom is population stalling below ~70 and
   *    research capping short of iron_smelting (1200).
   *  - Academia is capped at 1 by POLICY_BUILD_CAPS, not by any deadlock.
   *    The paper cap is ~2040 once the reinforcements are purchased, so
   *    the 2nd academia's 270 paper cost is easily met. The cap is a
   *    policy choice: a 2nd academia (+250 research storage, +1
   *    philosopher) would shorten the run, but the canonical player
   *    stops at one. Raise the cap deliberately if a faster iron age is
   *    wanted.
   *  - The philosopher is single-threaded. One academia = one philosopher
   *    slot, so direct research production is thin; the milestone leans
   *    on librarian-multiplied storage to clear the iron research costs.
   *    See the academia note above for how a 2nd academia would change
   *    this.
   *  - The 3.5x smith cost scaling keeps the policy at one blacksmith,
   *    but not for the reason it might seem. The 2nd blacksmith costs
   *    only 35 iron (10 × 3.5¹) and the policy cap allows 2, but the iron
   *    chain completes before a 2nd copy pays off, so the policy never
   *    builds one. The steep scaling matters for the 3rd copy onward
   *    (10 × 3.5² = 122.5 iron), which is well out of reach and
   *    intentional — a second smith's boost is front-loaded onto one
   *    worker, so stacking copies is meant to be a deliberate, expensive
   *    choice, not the default (see BuildingType.scaleFactor). */
  ironAgeComplete: { min: 30, max: 50 },
} as const;

/**
 * The tech ids whose completion marks the bronze age: the four bronze tool
 * techs (hoe/axe/chisel/pick) the bronzesmith forges. These transitively
 * require mining, writing and bronze_alloy, so researching all four means
 * the bronze tool chain is done — the natural close of the bronze age,
 * before the late-bronze exploration and theater chains open up.
 *
 * `bronze_reinforcement` is intentionally excluded: it is a storage
 * upgrade (shed banding), not a tool, and it carries a 135-bronze
 * material cost the canonical policy does not reliably bank. There is no
 * single capstone tech, so the milestone is the whole set.
 */
export const BRONZE_AGE_TECHS = [
  'bronze_hoe',
  'bronze_axe',
  'bronze_chisel',
  'bronze_pick',
] as const;

/**
 * The tech ids whose completion marks the iron age. Philosophy opens the
 * academia (research storage + philosopher job); the seven iron tool
 * techs (five core tools + iron_kiln + iron_press) are the iron suite
 * the blacksmith forges. There is no single capstone tech, so the
 * milestone is the whole set.
 */
export const IRON_AGE_TECHS = [
  'philosophy',
  'iron_mining',
  'iron_smelting',
  'iron_hoe',
  'iron_axe',
  'iron_chisel',
  'iron_pick',
  'iron_machete',
  'iron_kiln',
  'iron_press',
] as const;
