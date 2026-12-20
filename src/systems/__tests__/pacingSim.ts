import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { serializeState } from '../saveSystem.js';
import { createInitialState } from '../../types/worldState.js';
import type { Resource, ResourceOptional, WorldState } from '../../types/worldState.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { TECHNOLOGIES, TECH_PERIODS, type PeriodId, type TechnologyEntry, type TechnologyId } from '../../data/technologies.js';
import { BUILDING_TYPES, getBuildingScaledCost } from '../../data/buildings.js';
import { MARKET_RESOURCES, getSellPrice, getTradeCapacity, getUnitsPerTrade, type MarketResource } from '../../data/market.js';
import { JOBS } from '../../data/jobs.js';
import { isJobTempleBoostable } from '../engineLogic.js';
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
 * `firstRebirth` is the canonical run: research to the late-bronze period
 * and build toward the Observatory-led rebirth gate. `ironAge` continues
 * past rebirth scope into the iron period, researching the iron tool suite
 * and philosophy. `classicalAge` adds the Roman and Islamic Golden Age techs through the Observatory chain. `monument` plays
 * on through Monuments research to the first Temple of the Grand Forge.
 * `victorian` plays on past the Forge through the steel and Victorian techs
 * that lead to Medicine, and builds the Temple of the Unknown. `belleEpoque` plays the victorian
 * policy on through the Belle Époque techs up to the artisans, with a second shaman working.
 */
export type Scope = 'firstRebirth' | 'ironAge' | 'classicalAge' | 'monument' | 'victorian' | 'belleEpoque';

/** Whether `scope` builds monuments (it researches Monuments and banks the bills). */
/** Whether `scope` plays the victorian policy (the `belleEpoque` scope extends it). */
const isVictorianScope = (scope: Scope): boolean => scope === 'victorian' || scope === 'belleEpoque';

const isMonumentScope = (scope: Scope): boolean => scope === 'monument' || isVictorianScope(scope);

const PERIOD_INDEX = (p: PeriodId) => Object.keys(TECH_PERIODS).indexOf(p);
/**
 * Techs the canonical policy never researches outside the `monument` scope: the
 * Monuments research opens the monument chain, which the earlier pacing
 * milestones do not cover. Left in, the policy would count it as "a tech still
 * researchable" and never step the librarians and chief aside, so the
 * Observatory's discourse would never bank.
 */
const OUT_OF_POLICY_TECHS: ReadonlySet<string> = new Set(['monuments']);

/** Whether `techId` is outside the policy for `scope`. The monument scope researches Monuments. */
const isOutOfPolicy = (techId: string, scope: Scope): boolean =>
  !isMonumentScope(scope) && OUT_OF_POLICY_TECHS.has(techId);

const SCOPE_CEILING: Record<Scope, number> = {
  firstRebirth: PERIOD_INDEX('late_bronze'),
  ironAge: PERIOD_INDEX('iron'),
  classicalAge: PERIOD_INDEX('islamic_golden_age'),
  monument: PERIOD_INDEX('islamic_golden_age'),
  victorian: PERIOD_INDEX('victorian'),
  belleEpoque: PERIOD_INDEX('belle_epoque'),
};

/**
 * The techs the `victorian` scope researches beyond the Roman and Islamic Golden Age ones: the
 * chain to Medicine (steel production, salon, theatre audience, learned
 * society, research lab) and nothing else, so the policy does not spend
 * research on the steel tool suite, painting, sculpture or rowhomes.
 */
export const VICTORIAN_TECHS = [
  'monuments',
  'coal_mining',
  'steel_production',
  'salon',
  'salon_theatre',
  'learned_society',
  'research_lab',
  'painting',
  'sculpture',
  'medicine',
] as const;

/**
 * The techs the `belleEpoque` scope researches beyond the victorian ones: the steel press and
 * academic organization that open the Belle Époque, then professional explorers, electricity
 * (hidden once its lesson is learned), zinc supply and the artisans with their dramatic works.
 * Influence compaction, crystallization and the diviner line stay out.
 */
export const BELLE_EPOQUE_TECHS = [
  'steel_press',
  'academic_organization',
  'dramatic_works',
  'professional_explorers',
  'electricity',
  'zinc_supply',
  'artisans',
] as const;

/** Whether `techId` is a period tech the scope leaves unresearched. */
const isOutsideScopeList = (techId: string, scope: Scope): boolean => {
  if (!isVictorianScope(scope)) {return false;}
  const tech = TECHNOLOGIES[techId as TechnologyId];

  if (!tech || PERIOD_INDEX(tech.period) <= PERIOD_INDEX('islamic_golden_age')) {return false;}

  const inScope: readonly string[] = scope === 'belleEpoque' ? [...VICTORIAN_TECHS, ...BELLE_EPOQUE_TECHS] : VICTORIAN_TECHS;

  return !inScope.includes(techId);
};

/**
 * Buildings the policy builds eagerly, in preference order.
 *
 * The order encodes the canonical player from the doc: basics first
 * (food and wood), then the research and paper chain, then the bronze
 * chain, then the late-bronze content.
 */
const POLICY_BUILD_ORDER = [
  // The Shaman Hut costs 10 wood and its tech 10 research: built the moment it is visible.
  'shaman_hut',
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
  // Classical age: limestone → concrete → insula (housing), sand →
  // glass, the scriptorium (discourse → manuscript), the drama guild
  // (plays → discourse), and the observatory (the milestone).
  'limestone_quarry',
  'concrete_mixer',
  'insula',
  'scriptorium',
  'drama_guild',
  'sand_quarry',
  'glassworks',
  'observatory',
  // Victorian age: coal → steel (the research lab's steel bill), the salon
  // (discourse for the researchers), the research club and the lab.
  'coal_mine',
  'bessemer_converter',
  'salon',
  'research_club',
  'research_lab',
  'painter_studio',
  'sculpture_studio',
] as const;

/** Whether `scope` plays the classical-age policy (job priorities, plays floor). */
const isClassicalScope = (scope: Scope): boolean => scope === 'classicalAge' || isMonumentScope(scope);

/**
 * Hard cap on copies of a building, so scaling costs stay sane. The monument
 * scope raises the research buildings' caps: Monuments costs more research
 * than the classical cap holds.
 */
const MONUMENT_BUILD_CAPS: Record<string, number> = {
  library: 14,
  academia: 3,
};

/** Cap overrides for the buildings the `victorian` scope adds, in the build order. */
const VICTORIAN_BUILD_CAPS: Record<string, number> = {
  library: 15,
  academia: 6,
  observatory: 2,
  drama_guild: 2,
  shed: 13,
  estate: 5,
  lumberjack: 8,
  quarry: 8,
  farm: 20,
  pottery_studio: 13,
  market: 2,
  insula: 10,
  coal_mine: 3,
  bessemer_converter: 1,
  salon: 6,
  research_club: 10,
  research_lab: 6,
  paper_mill: 12,
};

const buildCap = (engine: GameEngine, id: string, scope: Scope): number => {
  // The raised caps wait for the Observatory: a pending library's paper bill
  // would hold the scribes off, and the Observatory needs their manuscript.
  const observatoryBuilt = (engine.getState().buildingCounts['observatory'] ?? 0) > 0;
  const raised = isMonumentScope(scope) && observatoryBuilt ? MONUMENT_BUILD_CAPS[id] : undefined;
  const forgeDone = engine.getMonumentCompleted(MONUMENT_MILESTONE_ID) > 0;
  const victorian = isVictorianScope(scope) && forgeDone ? VICTORIAN_BUILD_CAPS[id] : undefined;

  const goalRaised = currentGoal(engine)?.buildCaps?.[id];

  // The Shaman Hut's second copy (the second shaman tech) is worked in the Belle Époque scope.
  const belle = scope === 'belleEpoque' && id === 'shaman_hut' ? 2 : undefined;

  return Math.max(belle ?? victorian ?? raised ?? POLICY_BUILD_CAPS[id] ?? 1, goalRaised ?? 0);
};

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
  library: 10,
  copper_mine: 3,
  tin_mine: 3,
  copper_kiln: 2,
  brazier: 1,
  explorers_guild: 3,
  theatre: 2,
  market: 1,
  caravanserai: 2,
  iron_mine: 3,
  iron_smelter: 4,
  blacksmith: 2,
  academia: 2,
  limestone_quarry: 3,
  concrete_mixer: 3,
  insula: 10,
  scriptorium: 2,
  drama_guild: 1,
  sand_quarry: 3,
  glassworks: 2,
  observatory: 1,
  hut: Infinity,
};

// ----------------------------------------------------------------- goals

/** A condition on the world; goals compose their gates from these. */
export type Prereq = (engine: GameEngine) => boolean;

/** At least `n` copies of a building stand. */
export const hasBuildings = (id: string, n = 1): Prereq => (engine) =>
  (engine.getState().buildingCounts[id] ?? 0) >= n;

/** The tech is researched. */
export const hasTech = (id: string): Prereq => (engine) => engine.isTechnologyResearched(id);

/** At least `copies` finished copies of the monument. */
export const hasMonument = (id: string, copies = 1): Prereq => (engine) =>
  engine.getMonumentCompleted(id) >= copies;

/** The monument's research is done and its build can start. */
export const monumentAvailable = (id: string): Prereq => (engine) => engine.isMonumentAvailable(id);

/** At least `n` villages are friendly. */
export const friendlyVillages = (n: number): Prereq => (engine) => engine.getFriendlyVillageCount() >= n;

/** The village at `index` (0-based, in discovery order) has been discovered. */
export const villageDiscovered = (index: number): Prereq => (engine) => {
  const village = engine.getState().exploration.villages[index];

  return village !== undefined && village.status !== 'undiscovered';
};

/** The market holds at least `n` trade positions (merchants plus caravanserai). */
export const tradePositionsAtLeast = (n: number): Prereq => (engine) =>
  getTradeCapacity(engine.getMerchantCount(), engine.getCaravanseraiCount()) >= n;

/** Every prereq holds. */
export const allOf = (...prereqs: Prereq[]): Prereq => (engine) => prereqs.every((p) => p(engine));

/** The prereq does not hold. */
export const not = (prereq: Prereq): Prereq => (engine) => !prereq(engine);

/** A market allocation a goal forces while it is active and `when` holds. */
export interface GoalTrade {
  when: Prereq;
  side: 'sell' | 'buy';
  resource: MarketResource;
  count: number;
}

/**
 * A goal the policy pursues: while it is active, its job caps replace the
 * status-quo allocation for the jobs it names, its trade holds keep the
 * market from selling the resources it needs, and its trades are forced.
 * Everything it does not name keeps the status quo of the scope.
 */
export interface Goal {
  id: string;
  /** The goal can be pursued: its prereq buildings, techs, monuments and villages stand. */
  eligible: Prereq;
  /** The goal's target is met; it is never pursued again. */
  done: Prereq;
  /** Job id → cap while the goal is active. A named job is staffed ahead of the status-quo list and ignores its step-aside rules. */
  jobCaps?: Record<string, number>;
  /** Job caps that depend on the world, merged over `jobCaps` (e.g. the cheaper smith). */
  dynamicJobCaps?: (engine: GameEngine) => Record<string, number>;
  /** Raised building caps while the goal is active. */
  buildCaps?: Record<string, number>;
  /** Resources the market never sells while the goal is active. */
  tradeHold?: readonly string[];
  /** Market allocations forced while the goal is active. */
  trades?: readonly GoalTrade[];
}

/**
 * The smith that keeps the explorer gate open for the least: the bronzesmith
 * or the blacksmith, whichever has the longer runway of its metal (stock plus
 * a minute of net income, both per 0.4 upkeep). Empty when no machete tech is
 * researched, so a goal never forces a smith that cannot open the gate.
 */
const cheaperSmith = (engine: GameEngine): Record<string, number> => {
  const state = engine.getState();
  const rates = engine.getResourceRates() as unknown as Record<string, number>;
  const options = [
    { jobId: 'brazier_tender', tech: 'bronze_machete', metal: 'bronze' },
    { jobId: 'blacksmith', tech: 'iron_machete', metal: 'iron' },
  ].filter((option) => engine.isTechnologyResearched(option.tech) && state.jobs[option.jobId] !== undefined);
  const runway = (metal: string): number =>
    ((state.resources as unknown as Record<string, number>)[metal] ?? 0) + 60 * (rates[metal] ?? 0);
  const best = options.sort((a, b) => runway(b.metal) - runway(a.metal))[0];

  return best ? { [best.jobId]: 1 } : {};
};

const FORGE_ID = 'temple_of_the_grand_forge';
const UNKNOWN_ID = 'monument_of_the_unknown';

/** The salon economy's forced trades: four sell positions pay for one coffee buy, with six positions. */
const SALON_TRADES: readonly GoalTrade[] = [
  { when: allOf(tradePositionsAtLeast(6), hasBuildings('salon')), side: 'sell', resource: 'bronze', count: 4 },
  { when: allOf(tradePositionsAtLeast(6), hasBuildings('salon')), side: 'buy', resource: 'coffee', count: 1 },
];

/**
 * The goals, in priority order. The first eligible, unfinished goal is
 * pursued; between goals the status-quo allocation of the scope plays.
 *
 * Which jobs matter, from the data: a village's discovery needs geo-knowledge
 * (explorers), but befriending one needs cultural influence, which plays,
 * discourse, paintings, sculptures and curios co-produce (playwrights, salon
 * hosts, artists, sculptors, artisans). The Temple of the Unknown's
 * scientific influence is research overflow plus manuscript and discourse
 * co-production (researchers, scribes, philosophers, salon hosts).
 */
export const GOALS: readonly Goal[] = [
  {
    // Faith Instinct comes with the second village's discovery, and Monuments research needs it.
    id: 'discover-village-2',
    eligible: allOf(friendlyVillages(1), hasBuildings('explorers_guild'), hasBuildings('observatory')),
    done: villageDiscovered(1),
    jobCaps: { explorer: 6, astronomer: 1 },
    dynamicJobCaps: cheaperSmith,
  },
  {
    // The Forge's bill is smelted and cast metal, concrete and glass.
    id: 'forge',
    eligible: monumentAvailable(FORGE_ID),
    done: hasMonument(FORGE_ID),
    jobCaps: {
      explorer: 1,
      copper_miner: 4,
      tin_miner: 4,
      bronze_caster: 3,
      iron_miner: 4,
      iron_caster: 5,
      lime_miner: 4,
      sand_miner: 4,
      concrete_mixer_job: 4,
      glassblower: 3,
    },
    buildCaps: {
      limestone_quarry: 4,
      concrete_mixer: 4,
      sand_quarry: 4,
      glassworks: 3,
      iron_mine: 4,
      iron_smelter: 5,
      copper_mine: 4,
      tin_mine: 4,
    },
  },
  {
    // Astronomers chart the sky for 40 times an explorer's maps and need no forge: the
    // later villages, behind the Observatory, lean on them.
    id: 'discover-village-3',
    eligible: allOf(hasMonument(FORGE_ID), villageDiscovered(1), hasBuildings('observatory')),
    done: villageDiscovered(2),
    jobCaps: { explorer: 0, astronomer: 3 },
  },
  {
    id: 'discover-village-4',
    eligible: allOf(villageDiscovered(2), hasBuildings('observatory')),
    done: villageDiscovered(3),
    jobCaps: { explorer: 0, astronomer: 4 },
  },
  {
    // Village 2 waits for the Forge and the salon, painting and sculpture line. Each friendly
    // village after the first multiplies new influence, which the Unknown's sink then drinks.
    id: 'befriend-village-2',
    eligible: allOf(
      hasMonument(FORGE_ID),
      hasTech('painting'),
      hasTech('sculpture'),
      hasBuildings('salon'),
      hasBuildings('painter_studio'),
      hasBuildings('sculpture_studio'),
    ),
    done: friendlyVillages(2),
    jobCaps: { explorer: 1, playwright: 6, salon_host: Infinity, artist: 3, sculptor: 3 },
    buildCaps: { theatre: 3, painter_studio: 3, sculpture_studio: 3 },
    tradeHold: ['paper', 'clay'],
    trades: SALON_TRADES,
  },
  {
    // The Unknown's bill is clay, concrete, glass, research and manuscript.
    id: 'unknown-copy-1',
    eligible: allOf(hasMonument(FORGE_ID), monumentAvailable(UNKNOWN_ID)),
    done: hasMonument(UNKNOWN_ID),
    jobCaps: {
      explorer: 1,
      scribe: 8,
      philosopher: 6,
      researcher: Infinity,
      salon_host: Infinity,
      ceramist: 13,
      concrete_mixer_job: 5,
      glassblower: 4,
    },
    trades: SALON_TRADES,
  },
  {
    // Friendliness compares max(cultural, scientific) influence against 16M, so the
    // research and culture jobs that feed either carry it.
    id: 'befriend-village-3',
    eligible: allOf(hasMonument(UNKNOWN_ID), villageDiscovered(2)),
    done: friendlyVillages(3),
    jobCaps: { explorer: 0, astronomer: 1, researcher: Infinity, salon_host: Infinity, philosopher: 6, playwright: 4 },
    trades: SALON_TRADES,
  },
  {
    id: 'befriend-village-4',
    eligible: allOf(friendlyVillages(3), villageDiscovered(3)),
    done: friendlyVillages(4),
    jobCaps: { explorer: 0, astronomer: 1, researcher: Infinity, salon_host: Infinity, philosopher: 6, playwright: 4 },
    trades: SALON_TRADES,
  },
];

/** Policy steps a goal stays active at least, so a gate that flickers cannot thrash the staffing. */
const GOAL_LATCH_STEPS = 12;

const activeGoals = new WeakMap<GameEngine, { goal: Goal; steps: number }>();

/**
 * The goal the policy pursues now: the latched one while it is eligible,
 * unfinished and within its latch, else the first eligible unfinished goal
 * in priority order. Null between goals.
 */
export function selectGoal(engine: GameEngine): Goal | null {
  const current = activeGoals.get(engine);
  const pursuable = (goal: Goal): boolean => goal.eligible(engine) && !goal.done(engine);

  if (current && current.steps < GOAL_LATCH_STEPS && pursuable(current.goal)) {
    current.steps += 1;

    return current.goal;
  }

  const next = GOALS.find(pursuable) ?? null;

  if (next) {activeGoals.set(engine, { goal: next, steps: 1 });} else {activeGoals.delete(engine);}

  return next;
}

/** The goal chosen by this step's `selectGoal`, without re-selecting. */
const currentGoal = (engine: GameEngine): Goal | null => activeGoals.get(engine)?.goal ?? null;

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
 * (library, academia) is still pending. Scribes consume paper as fast as
 * paper makers produce it, so holding them off until the stock clears the
 * reserve lets the paper bank first, the same pattern as the bronze/iron
 * reserves.
 */
const PAPER_RESERVE = 300;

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

/** Whether the avatar knows every skill a tech asks for (the policy never gains skills). */
const skillsKnown = (engine: GameEngine, tech: TechnologyEntry): boolean =>
  (tech.requiresSkills ?? []).every((skill) => engine.hasSkill(skill))
  && !(tech.hiddenBySkills ?? []).some((skill) => engine.hasSkill(skill));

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
    .filter((t) => !isOutOfPolicy(t.id, scope))
    .filter((t) => !isOutsideScopeList(t.id, scope))
    .filter((t) => t.prereqs.every((p) => done.has(p)))
    .filter((t) => skillsKnown(engine, t))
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
 * scribe gate (see PAPER_RESERVE) and the paper makers use this.
 */
function paperPricedBuildingPending(engine: GameEngine, scope: Scope): boolean {
  const state = engine.getState();
  const visible = new Set(state.unlockedBuildings);

  for (const id of POLICY_BUILD_ORDER) {
    const count = state.buildingCounts[id] ?? 0;
    if (!visible.has(id) || count >= buildCap(engine, id, scope)) {continue;}

    const cost = nextCost(engine, id);
    const paperCost = cost.paper ?? 0;

    if (paperCost > 0 && state.resources.paper < paperCost) {
      return true;
    }
  }

  return false;
}

/**
 * The most expensive `material` bill among the visible buildings still under their
 * cap (0 if none). The smiths' upkeep drains the metal such a building is
 * priced in, so the forge holds off until the stock covers the bill.
 */
function pendingMaterialCost(engine: GameEngine, material: 'bronze' | 'iron', scope: Scope): number {
  const state = engine.getState();
  const visible = new Set(state.unlockedBuildings);
  let mostExpensive = 0;

  for (const id of POLICY_BUILD_ORDER) {
    const count = state.buildingCounts[id] ?? 0;
    if (!visible.has(id) || count >= buildCap(engine, id, scope)) {continue;}

    mostExpensive = Math.max(mostExpensive, nextCost(engine, id)[material] ?? 0);
  }

  return mostExpensive;
}

/** The most expensive paper bill among the pending paper-priced buildings (0 if none). */
function pendingPaperCost(engine: GameEngine, scope: Scope): number {
  const state = engine.getState();
  const visible = new Set(state.unlockedBuildings);
  let mostExpensive = 0;

  for (const id of POLICY_BUILD_ORDER) {
    const count = state.buildingCounts[id] ?? 0;
    if (!visible.has(id) || count >= buildCap(engine, id, scope)) {continue;}

    mostExpensive = Math.max(mostExpensive, nextCost(engine, id).paper ?? 0);
  }

  return mostExpensive;
}

/**
 * Whether a discourse-priced building (the observatory) is visible but
 * not yet built. The scribe gate uses this to step aside so discourse
 * banks for the observatory's cost.
 */
function discoursePricedBuildingPending(engine: GameEngine, scope: Scope): boolean {
  const state = engine.getState();
  const visible = new Set(state.unlockedBuildings);

  for (const id of POLICY_BUILD_ORDER) {
    const count = state.buildingCounts[id] ?? 0;
    if (!visible.has(id) || count >= buildCap(engine, id, scope)) {continue;}

    const cost = nextCost(engine, id);
    const discourseCost = cost.discourse ?? 0;

    if (discourseCost > 0 && (state.resources.discourse ?? 0) < discourseCost) {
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
  // research storage it needs. A player sells the more expensive alloys instead.
  const CONSTRUCTION_MATERIALS = new Set(['wood', 'stone']);

  // The monument scope banks the Forge's bill instead of selling it.
  const goal = currentGoal(engine);
  const monumentBill = new Set<string>([
    ...(isMonumentScope(scope) ? pendingMonumentBill(engine, scope) : []),
    ...(goal?.tradeHold ?? []),
  ]);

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
    if (monumentBill.has(resource)) {continue;}
    // The Victorian economy holds steel, which no village trades.
    if (isVictorianScope(scope) && !engine.hasTradePartner(resource)) {continue;}
    if (heldForReinforcement.has(resource as 'bronze' | 'iron')) {continue;}

    const have = engine.getState().resources[resource];
    const cap = engine.getMaxStorage(resource as CappedResource);

    // A cap of 0 means the resource is tech-gated and not yet unlocked
    // (iron before iron_mining, etc.): there is no stock to sell and no
    // storage to overflow, so skip it — otherwise its high sell price
    // would win the `have >= cap * 0.8` test trivially (0 >= 0) and pin
    // the sell allocation on a resource the player cannot supply.
    if (cap <= 0) {continue;}

    // Near the cap is surplus. Among the surpluses, sell the most expensive:
    // a trade position is scarce, so a real player sells what pays.
    if (have < cap * (isVictorianScope(scope) ? 0.5 : 0.8)) {continue;}

    const value = getSellPrice(resource) * getUnitsPerTrade(resource);

    if (value > bestValue) {
      bestValue = value;
      best = resource;
    }
  }

  if (isVictorianScope(scope)) {
    // Coffee is only worth buying with six trade positions: four sell
    // bronze to pay for the one buy. With fewer, every trade sells the surplus.
    const forced = (goal?.trades ?? []).filter((trade) => trade.when(engine));
    const positions = getTradeCapacity(engine.getMerchantCount(), engine.getCaravanseraiCount());

    if (forced.length > 0) {
      for (const trade of forced) {engine.setMarketAllocation(trade.side, trade.resource, trade.count);}
    } else if (positions >= 6 && (engine.getState().buildingCounts['salon'] ?? 0) > 0) {
      engine.setMarketAllocation('sell', 'bronze', 4);
      engine.setMarketAllocation('buy', 'coffee', 1);
    } else if (best) {
      const current = engine.getState().market.sells[best] ?? 0;

      engine.setMarketAllocation('sell', best, current + engine.getFreeMarketTrades());
    }

    return;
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
  { jobId: 'librarian', cap: 10 },
  { jobId: 'brazier_tender', cap: 1 },
  { jobId: 'explorer', cap: 3 },
  { jobId: 'playwright', cap: 2 },
  { jobId: 'chief', cap: 2 },
  { jobId: 'merchant', cap: 2 },
  // Iron age: the iron chain feeds the blacksmith, and the philosopher
  // spends paper on direct research once the academia is built.
  { jobId: 'iron_miner', cap: Infinity },
  { jobId: 'iron_caster', cap: 4 },
  { jobId: 'blacksmith', cap: 2 },
  { jobId: 'philosopher', cap: Infinity },
];

/**
 * Classical-age workforce priorities. The iron chain stays high (the
 * blacksmith's tools and the iron-priced classical buildings depend on
 * it), then the new classical production jobs (limestone, concrete,
 * sand, glass), then the research multipliers (librarian, philosopher)
 * and the specialists (explorer, playwright, chief, scribe, dramaturge).
 */
const CLASSICAL_JOB_PRIORITY: Array<{ jobId: string; cap: number }> = [
  // A shaman, once the hut stands, stays staffed for the whole run.
  { jobId: 'shaman', cap: 1 },
  { jobId: 'lumberjack', cap: Infinity },
  { jobId: 'quarrier', cap: Infinity },
  { jobId: 'ceramist', cap: 3 },
  { jobId: 'farmer', cap: Infinity },
  { jobId: 'lime_miner', cap: 3 },
  { jobId: 'concrete_mixer_job', cap: 3 },
  { jobId: 'sand_miner', cap: 3 },
  { jobId: 'glassblower', cap: 2 },
  { jobId: 'copper_miner', cap: 3 },
  { jobId: 'tin_miner', cap: 3 },
  { jobId: 'bronze_caster', cap: 2 },
  { jobId: 'iron_miner', cap: 3 },
  { jobId: 'iron_caster', cap: 4 },
  { jobId: 'blacksmith', cap: 2 },
  { jobId: 'brazier_tender', cap: 1 },
  { jobId: 'paper_maker', cap: 8 },
  { jobId: 'librarian', cap: 10 },
  { jobId: 'philosopher', cap: 2 },
  { jobId: 'explorer', cap: 3 },
  { jobId: 'playwright', cap: 2 },
  { jobId: 'chief', cap: 2 },
  { jobId: 'merchant', cap: 2 },
  { jobId: 'scribe', cap: 3 },
  { jobId: 'dramaturge', cap: 2 },
  // Victorian age: coal and steel for the lab's bill, the salon's discourse
  // for the researchers, then the researchers themselves.
  { jobId: 'coal_miner', cap: 3 },
  { jobId: 'steelworker', cap: 1 },
  { jobId: 'salon_host', cap: Infinity },
  { jobId: 'researcher', cap: Infinity },
  { jobId: 'research_assistant', cap: Infinity },
];

/**
 * The food-rate floor the policy farms to, in units per second.
 *
 * Farmers are staffed to demand, not to capacity: an uncapped farmer
 * run absorbs every citizen and the bronzesmith never lights its forge.
 */
const FOOD_RATE_FLOOR = 0.5;

/** The buildings that raise the research cap on their own, priced in paper. */
const RESEARCH_BUILDINGS = ['library', 'academia'] as const;

/**
 * Whether a library or academia is still to be had: visible, under its cap,
 * its paper bill within what storage holds but not yet banked. Raising the
 * cap with buildings comes first, and librarians would eat the paper that
 * pays for them.
 */
function researchBuildingSaving(engine: GameEngine, scope: Scope): boolean {
  const state = engine.getState();

  return RESEARCH_BUILDINGS.some((id) => {
    if (!state.unlockedBuildings.includes(id)) {return false;}
    if ((state.buildingCounts[id] ?? 0) >= buildCap(engine, id, scope)) {return false;}

    const paper = nextCost(engine, id).paper ?? 0;

    return paper <= engine.getMaxStorage('paper') && state.resources.paper < paper;
  });
}

/**
 * The research cap the librarians have to reach, or 0 when none are needed:
 * the cheapest researchable tech, only while every researchable tech costs
 * more than the cap holds without them. Buying that tech drops the target, so
 * the next step sends the librarians home. Call with no librarians staffed.
 */
function librarianTarget(engine: GameEngine, scope: Scope): number {
  const costs = researchCandidates(engine, scope).map((t) => t.researchCost);

  if (costs.length === 0) {return 0;}

  const cheapest = Math.min(...costs);

  return cheapest > engine.getMaxStorage('research') ? cheapest : 0;
}

/** The plays the most expensive pending building in the build order still needs. */
function pendingPlaysCost(engine: GameEngine, scope: Scope): number {
  const state = engine.getState();
  const visible = new Set(state.unlockedBuildings);
  let most = 0;

  for (const id of POLICY_BUILD_ORDER) {
    if (!visible.has(id) || (state.buildingCounts[id] ?? 0) >= buildCap(engine, id, scope)) {continue;}
    most = Math.max(most, nextCost(engine, id).plays ?? 0);
  }

  return most;
}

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
  // Monuments costs more research than the cap holds until the Observatory
  // raises it, so until then it is not a tech worth keeping the librarians
  // (and their paper draw) on for: the Observatory's manuscript needs the paper.
  const observatoryBuilt = (state.buildingCounts['observatory'] ?? 0) > 0;
  const anyResearchableLeft = Object.values(TECHNOLOGIES).some(
    (t) => !done.has(t.id)
      && !isOutOfPolicy(t.id, scope)
      && !isOutsideScopeList(t.id, scope)
      && !(t.id === 'monuments' && !observatoryBuilt)
      && t.prereqs.every((p) => done.has(p))
      && skillsKnown(engine, t)
      && PERIOD_INDEX(t.period) <= ceiling,
  );
  const allTechsDone = !anyResearchableLeft;

  // Whether a paper-priced building is still pending: visible, under its
  // cap, but not yet paid for. While one is, the scribes step aside so the
  // paper banks for it — see PAPER_RESERVE.
  const paperPending = paperPricedBuildingPending(engine, scope);
  // The monument scope's raised research caps price libraries and academias
  // above the flat reserve, so it banks to the most expensive pending paper bill.
  const paperReserve = isMonumentScope(scope)
    ? Math.max(PAPER_RESERVE, pendingPaperCost(engine, scope))
    : PAPER_RESERVE;

  // Whether a discourse-priced building (the observatory) is visible but
  // not yet built. While one is, the scribes (the other discourse
  // consumer) step aside so discourse banks for it — the same pattern as
  // the paper gate.
  const discoursePending = discoursePricedBuildingPending(engine, scope);

  // The forge reserve rises while a reinforcement tech is unresearched
  // and reachable: the forge's upkeep would otherwise drain the material
  // the reinforcement costs, the same way it drains the era's building
  // stock. See forgeMaterialReserve.
  const bronzeReserve = Math.max(BRONZE_RESERVE, forgeMaterialReserve(engine, 'bronze', scope));
  const ironReserve = Math.max(
    IRON_RESERVE,
    forgeMaterialReserve(engine, 'iron', scope),
    isClassicalScope(scope) ? pendingMaterialCost(engine, 'iron', scope) : 0,
  );

  const forgeDone = engine.getMonumentCompleted(MONUMENT_MILESTONE_ID) > 0;
  // The smiths stand down while the Forge's bill banks; the Temple of the
  // Unknown needs no bronze or iron, so the victorian scope relights them.
  const monumentBuilding = isMonumentScope(scope) && engine.isMonumentAvailable(MONUMENT_MILESTONE_ID)
    && !(isVictorianScope(scope) && forgeDone);
  const statusQuo = isClassicalScope(scope) ? CLASSICAL_JOB_PRIORITY : POLICY_JOB_PRIORITY;
  // The goal's jobs are staffed right after the food and raw-material basics,
  // ahead of the rest of the status quo.
  const activeGoal = currentGoal(engine);
  const goalCaps = { ...activeGoal?.jobCaps, ...activeGoal?.dynamicJobCaps?.(engine) };
  const firstNonBasic = statusQuo.findIndex((entry) => !GOAL_BASIC_JOBS.has(entry.jobId));
  const priority = [
    ...statusQuo.slice(0, firstNonBasic),
    ...Object.entries(goalCaps).map(([jobId, cap]) => ({ jobId, cap })),
    ...statusQuo.slice(firstNonBasic).filter((entry) => !(entry.jobId in goalCaps)),
  ];
  // Everyone is on the default job here, so this is the cap with no librarians.
  const researchTarget = librarianTarget(engine, scope);
  for (const { jobId, cap: wanted } of priority) {
    const live = engine.getState();
    const job = live.jobs[jobId];

    if (!job) {continue;}

    // A goal's job takes its goal cap and none of the step-aside rules below.
    if (jobId in goalCaps) {
      const goalWant = Math.min(job.capacity, wanted) - job.workers;

      if (goalWant > 0) {engine.assignWorkers(jobId, goalWant);}

      continue;
    }

    // Once the Forge is being built, its bill needs the bronze and iron the
    // smiths' upkeep would drain, and the tools are already forged.
    if (monumentBuilding && (jobId === 'brazier_tender' || jobId === 'blacksmith')) {continue;}
    if (jobId === 'brazier_tender' && live.resources.bronze < bronzeReserve) {continue;}
    if (jobId === 'blacksmith' && live.resources.iron < ironReserve) {continue;}
    if (jobId === 'librarian') {
      if (researchBuildingSaving(engine, scope)) {continue;}

      // One at a time, only as many as lift the cap to the target.
      while (
        engine.getMaxStorage('research') < researchTarget
        && live.jobs[jobId]!.workers < live.jobs[jobId]!.capacity
      ) {
        // assignWorkers succeeds even when nobody is free to move.
        const before = live.jobs[jobId]!.workers;
        engine.assignWorkers(jobId, 1);

        if (live.jobs[jobId]!.workers === before) {break;}
      }

      // Short of the target they buy nothing, so their paper is better spent
      // elsewhere (the Observatory's manuscript, which lifts the cap).
      if (engine.getMaxStorage('research') < researchTarget) {
        engine.assignWorkers(jobId, -live.jobs[jobId]!.workers);
      }

      continue;
    }

    // Scribes (manuscript producers) are paper consumers too, and they
    // compete with the libraries, academias, scriptoriums and drama
    // guilds for paper. While a paper-priced building is pending and
    // paper is below the reserve, they step aside so paper banks.
    if (jobId === 'scribe' && paperPending && live.resources.paper < paperReserve) {continue;}

    // Scribes step aside while the observatory (discourse-priced) is
    // pending: the scribes consume discourse faster than philosophers
    // produce it, so without this gate discourse never banks enough.
    if (jobId === 'scribe' && discoursePending) {continue;}

    // Paper makers step aside once the paper stock is healthy and no
    // paper-priced building is pending: the iron chain needs the workers
    // more than the capped paper stock needs another producer. A thin
    // margin keeps the philosopher (a paper consumer) fed.
    const paperWanted = researchTarget > 0 && live.resources.paper < engine.getMaxStorage('paper');
    if (jobId === 'paper_maker' && !paperPending && !paperWanted && live.resources.paper >= 50) {
      continue;
    }

    // The playwright only matters for the academia's plays cost (50)
    // and the insula/drama_guild costs. Once those are banked it steps
    // aside so its paper feeds the librarians and philosophers the
    // research needs; otherwise the paper cap is split across consumers
    // and academia never affords. The classical age needs more plays
    // (the 2nd academia costs 68 scaled), so the threshold rises.
    const playsFloor = isVictorianScope(scope) ? Math.max(80, pendingPlaysCost(engine, scope)) : isClassicalScope(scope) ? 80 : 50;
    if (jobId === 'playwright' && (scope === 'ironAge' || isClassicalScope(scope)) && live.resources.plays >= playsFloor) {
      continue;
    }

    // The Victorian research costs outgrow the cap that ten librarians lift,
    // so every library gets one.
    const cap = jobId === 'chief' && allTechsDone
      ? 0
      : jobId === 'shaman' && scope === 'belleEpoque' ? Infinity
        : jobId === 'librarian' && isVictorianScope(scope) ? Infinity
          : jobId === 'ceramist' && isVictorianScope(scope) && forgeDone
            ? (live.resources.clay < engine.getMaxStorage('clay') * 0.8 ? 13 : 3)
            : jobId === 'paper_maker' && isVictorianScope(scope) && forgeDone ? 24
              : wanted;

    const want = Math.min(job.capacity, cap) - job.workers;

    if (want > 0) {engine.assignWorkers(jobId, want);}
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
 * The resources the policy is working toward: the unfinished monuments' bills, the first
 * visible building it cannot yet afford, and research while a tech is still in reach.
 */
function neededResources(engine: GameEngine, scope: Scope): Set<string> {
  const state = engine.getState();
  const needed = new Set<string>(pendingMonumentBill(engine, scope));

  for (const id of POLICY_BUILD_ORDER) {
    if (!state.unlockedBuildings.includes(id)) {continue;}
    if ((state.buildingCounts[id] ?? 0) >= buildCap(engine, id, scope)) {continue;}

    const cost = nextCost(engine, id);

    if (costWeight(cost) === 0 || canPayWithReserve(state.resources, cost)) {continue;}

    for (const [key, amount] of Object.entries(cost)) {
      if ((amount ?? 0) > (state.resources[key as keyof Resource] ?? 0)) {needed.add(key);}
    }

    break;
  }

  const done = new Set(state.researchedTechnologies);

  if (researchCandidates(engine, scope).some((tech) => !done.has(tech.id))) {needed.add('research');}

  return needed;
}

/** Fraction of a resource's cap that counts as full; an uncapped resource is never full. */
const BOOST_FULL_FRACTION = 0.95;

/**
 * Assign the temple boost slots, when any exist, to staffed boostable jobs that produce a
 * needed resource that is not at its cap. The active goal's jobs come first, in the goal's
 * order, then the rest by how empty their emptiest needed output is.
 */
function templeBoostStep(engine: GameEngine, scope: Scope): void {
  const slots = engine.getTempleBoostSlots();

  if (slots.length === 0) {return;}

  const state = engine.getState();
  const needed = neededResources(engine, scope);
  const goalOrder = Object.keys({ ...currentGoal(engine)?.jobCaps });
  const fill = (resource: string): number => {
    const cap = CAPPED_RESOURCES.includes(resource as CappedResource) ? engine.getMaxStorage(resource as CappedResource) : 0;

    return cap > 0 ? (state.resources[resource as keyof Resource] ?? 0) / cap : 0;
  };
  const candidates = Object.values(JOBS)
    .filter((job) => (state.jobs[job.id]?.workers ?? 0) > 0 && isJobTempleBoostable(job.id))
    .map((job) => {
      const fills = Object.entries(job.production)
        .filter(([key, rate]) => (rate ?? 0) > 0 && needed.has(key) && fill(key) < BOOST_FULL_FRACTION)
        .map(([key]) => fill(key));

      return { jobId: job.id, fill: fills.length > 0 ? Math.min(...fills) : null, goalIndex: goalOrder.indexOf(job.id) };
    })
    .filter((candidate) => candidate.fill !== null)
    .sort((a, b) => {
      const goalA = a.goalIndex >= 0 ? a.goalIndex : Infinity;
      const goalB = b.goalIndex >= 0 ? b.goalIndex : Infinity;

      return goalA - goalB || a.fill! - b.fill!;
    })
    .slice(0, slots.length)
    .map((candidate) => candidate.jobId);

  if (slots.every((slot, i) => slot.jobId === (candidates[i] ?? null))) {return;}

  for (const slot of slots) {engine.setTempleBoost(slot.monumentId, slot.slot, null);}
  slots.forEach((slot, i) => {
    engine.setTempleBoost(slot.monumentId, slot.slot, candidates[i] ?? null);
  });
}

/** The jobs a goal never pushes ahead of: food and the raw materials. */
const GOAL_BASIC_JOBS: ReadonlySet<string> = new Set(['shaman', 'farmer', 'lumberjack', 'quarrier']);

/** Keep the first monument's build on while it is available and unfinished. */
function monumentStep(engine: GameEngine, scope: Scope): void {
  for (const id of monumentsInScope(scope)) {
    if (!engine.isMonumentAvailable(id)) {return;}
    if (engine.getMonumentCompleted(id) > 0) {continue;}
    if (!engine.isMonumentBuilding(id)) {engine.setMonumentBuilding(id, true);}

    return;
  }
}

/** The monuments `scope` builds, in order: the Forge, then (victorian) the Temple of the Unknown. */
function monumentsInScope(scope: Scope): string[] {
  return isVictorianScope(scope) ? [MONUMENT_MILESTONE_ID, MONUMENT_2_ID] : [MONUMENT_MILESTONE_ID];
}

/** The resources the unfinished monuments in scope still need, so the market keeps them. */
function pendingMonumentBill(engine: GameEngine, scope: Scope): string[] {
  return monumentsInScope(scope)
    .filter((id) => engine.getMonumentCompleted(id) === 0)
    .flatMap((id) => Object.keys(engine.getMonumentCopyCost(id)));
}

/** The monument the `monument` scope builds. */
export const MONUMENT_MILESTONE_ID = 'temple_of_the_grand_forge';

/** The second monument the `victorian` scope builds. */
export const MONUMENT_2_ID = 'monument_of_the_unknown';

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

  // The goal this step pursues, if any; the job, build and trade steps below read it.
  selectGoal(engine);

  // The victorian scope sets the shamans' fallback district to Metalworks
  // and leaves everything else to the default auto attunement.
  if (isVictorianScope(scope) && engine.getShamanAttunement().fallbackDistrict !== 'Metalworks') {
    engine.setShamanAttunement({ fallbackDistrict: 'Metalworks' });
  }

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

    if (!visible.has(id) || count >= buildCap(engine, id, scope)) {continue;}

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

  // 4b. Temple boosts: each slot goes to a staffed job whose output is still short of its cap
  // and feeds what the policy is working toward.
  templeBoostStep(engine, scope);

  // 5. Market.
  marketStep(engine, scope);

  // 6. Monuments: once available, keep the Forge's build toggled on (it
  // turns itself off when a copy completes, and when storage cannot hold a step).
  if (isMonumentScope(scope)) {monumentStep(engine, scope);}
}

// ------------------------------------------------------------- simulator

interface MilestoneResult {
  ticks: number;
  minutes: number;
}

/** A readable 12-character world seed for a numbered run. */
export function seedFromNumber(n: number): string {
  return `seed${n}`.padEnd(12, '0').slice(0, 12);
}

/**
 * Run the canonical policy until `isDone` holds, at most `maxTicks`.
 * Returns null if the cap was hit without the milestone landing.
 */
// ------------------------------------------------------------- run artifacts

/**
 * Where each run writes its measurements: one JSON file per run, overwritten
 * every time. The folder is gitignored and never committed. The dev can open a
 * file to see how a run ended (the world, the per-second rates, a timeline of
 * milestones), or load its `state` as a debug state. Writing is best-effort:
 * a read-only folder never fails a test, and no test reads these files.
 */
const ARTIFACT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '__test_data__');

/** One milestone in a run's timeline. */
export interface RunEvent {
  minute: number;
  event: string;
}

/**
 * A run's artifact: the whole world in the debug-state payload format, plus
 * the run's own measurements under `pacingSim` (ignored by the loader).
 */
export function buildRunArtifact(
  engine: GameEngine,
  info: { name: string; scope: Scope; seed: number; finished: boolean; minutes: number; timeline: RunEvent[] },
): Record<string, unknown> {
  const state = engine.getState();
  const rates = engine.getResourceRates() as unknown as Record<string, number>;
  const jobs = Object.fromEntries(
    Object.entries(state.jobs).filter(([, job]) => job.workers > 0).map(([id, job]) => [id, job.workers]),
  );

  return {
    ...serializeState(state),
    pacingSim: {
      name: info.name,
      scope: info.scope,
      seed: info.seed,
      finished: info.finished,
      minutes: info.minutes,
      goal: currentGoal(engine)?.id ?? null,
      timeline: info.timeline,
      resourceRatesPerSecond: rates,
      resources: { ...state.resources },
      workers: jobs,
      buildings: { ...state.buildingCounts },
    },
  };
}

/** Write a run's artifact; any failure is swallowed. */
function writeRunArtifact(name: string, artifact: Record<string, unknown>): void {
  try {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    fs.writeFileSync(path.join(ARTIFACT_DIR, `${name}.json`), JSON.stringify(artifact));
  } catch {
    // Best-effort measurement output; a read-only tree must not fail the run.
  }
}

/** A file-name-safe name for the running test, or a plain one outside a test. */
function currentRunName(scope: Scope, seed: number): string {
  let testName: string | undefined;

  try {
    testName = expect.getState().currentTestName;
  } catch {
    testName = undefined;
  }

  return (testName ?? `${scope}-seed-${seed}`).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120);
}

/** Notes the milestones a run passes: villages, monuments, techs and goal changes. */
class RunTimeline {
  readonly events: RunEvent[] = [];

  private readonly villageStatus = new Map<string, string>();

  private readonly monuments = new Map<string, number>();

  private techs = 0;

  private goal: string | null = null;

  note(engine: GameEngine, minute: number): void {
    const state = engine.getState();

    for (const village of state.exploration.villages) {
      if (this.villageStatus.get(village.id) !== village.status) {
        this.villageStatus.set(village.id, village.status);

        if (village.status !== 'undiscovered') {
          this.events.push({ minute, event: `${village.name} ${village.status}` });
        }
      }
    }

    for (const id of Object.keys(state.monuments ?? {})) {
      const completed = engine.getMonumentCompleted(id);

      if (completed > (this.monuments.get(id) ?? 0)) {
        this.monuments.set(id, completed);
        this.events.push({ minute, event: `${id} copy ${completed} done` });
      }
    }

    if (state.researchedTechnologies.length > this.techs) {
      for (const tech of state.researchedTechnologies.slice(this.techs)) {
        this.events.push({ minute, event: `researched ${tech}` });
      }
      this.techs = state.researchedTechnologies.length;
    }

    const goal = currentGoal(engine)?.id ?? null;

    if (goal !== this.goal) {
      this.goal = goal;
      this.events.push({ minute, event: goal ? `goal ${goal}` : 'goal none' });
    }
  }
}

export function simulate(
  isDone: (engine: GameEngine) => boolean,
  maxTicks: number,
  scope: Scope = 'firstRebirth',
  seed = 1,
  /**
   * Start the run from this world instead of a fresh one. Its own
   * `rebirthSpeciesSeed` and `discoverySeed` drive the run; `seed` only
   * seeds a fresh world.
   */
  initialState?: WorldState,
): MilestoneResult | null {
  const world = initialState ?? createInitialState();

  if (!initialState) {
    world.rebirthSpeciesSeed = seedFromNumber(seed);
    world.discoverySeed = seedFromNumber(seed + 1000);
  }

  const engine = new GameEngine(world);
  const timeline = new RunTimeline();

  // One policy step every growth interval (25 ticks).
  const STEP_INTERVAL = 25;

  let elapsed = 0;

  while (elapsed < maxTicks) {
    if (isDone(engine)) {break;}

    const step = Math.min(STEP_INTERVAL, maxTicks - elapsed);
    engine.runTicks(step);
    elapsed += step;
    policyStep(engine, scope);
    timeline.note(engine, elapsed / TICKS_PER_SECOND / 60);
  }

  const finished = isDone(engine);
  const minutes = elapsed / TICKS_PER_SECOND / 60;
  const name = currentRunName(scope, seed);
  writeRunArtifact(name, buildRunArtifact(engine, { name, scope, seed, finished, minutes, timeline: timeline.events }));

  if (!finished) {return null;}

  return { ticks: elapsed, minutes };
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
  /** ~p75: ~9.1 min across ten seeds (range 7.5-10.2). Tight band; the
   *  entry techs are cheap and fast, so the floor is the few minutes it
   *  takes to build a library and bank the first research. */
  bronzeAgeEntry: { min: 3, max: 12 },
  /** The bronze age complete: the four bronze tool techs (hoe/axe/chisel/pick)
   *  the bronzesmith forges — the natural close of the bronze age, before the
   *  late-bronze exploration and theater chains open up. (bronze_reinforcement,
   *  a storage upgrade, is excluded — see BRONZE_AGE_TECHS.)
   *
   *  ~p75: ~25.6 min across ten seeds (range 21.0-28.4). The tools share the
   *  bronzesmith, so the spread tracks how fast bronze banks against the
   *  forge's upkeep and the bronze-priced buildings; the 3.5x smith cost
   *  scaling keeps the policy at one bronzesmith, so a second copy is never
   *  the lever. */
  bronzeAgeComplete: { min: 15, max: 35 },
  /** ~p75: ~34.8 min across ten seeds (range 30.9-36.9). Village discovery
   *  is gated by the exploration chain (exploration + bronze_machete, both
   *  late-bronze) and the bronzesmith staying lit, so it lands well after
   *  the bronze tool suite. */
  firstVillageDiscovered: { min: 24, max: 45 },
  /** ~p75: ~34.8 min across ten seeds (range 30.9-36.9). The first village
   *  is discovered and goes friendly on the same policy step on every seed
   *  measured, so this band mirrors firstVillageDiscovered. The two are kept
   *  as separate milestones because the policy could diverge (a slower
   *  diplomacy build), and the band would catch it. */
  firstVillageFriendly: { min: 24, max: 45 },
  /** The iron suite — philosophy plus every iron tool tech — researched.
   *
   * ~p75: ~51.1 min across ten seeds (range 47.9-52.8). The band is padded
   * wide (40-62) because the iron chain is the most policy-sensitive
   * milestone: it threads population growth, research storage, paper
   * throughput and the iron forge reserve all at once, and a small change
   * to any of them shifts the outcome by several minutes.
   *
   * Measured with smith boosts (bronze perWorker 0.25, iron perWorker 0.35,
   * compounding 1.25 × 1.35 ≈ 1.69 with one of each smith) and a canonical
   * policy that purchases both shed reinforcements (see
   * REINFORCEMENT_TECHS). The reinforcements lift the paper cap from 200 to
   * ~2040 (bronze + iron reinforcement each add +100 paper per shed, 8
   * sheds), so the 2nd academia's 270 paper cost is easily affordable. The
   * forge is held off while the 135-unit material cost banks, but the
   * reinforcement lands ~5 min before the iron tool milestone, so the gate
   * releases in time.
   */
  ironAgeComplete: { min: 40, max: 62 },
  /** The classical age complete: astronomy researched and the Observatory
   *  built. Astronomy costs 4000 research, so the policy must raise the
   *  research cap from the iron age's ~1500 to 4000+ via 10 libraries, 2
   *  academias, and staffed librarians/philosophers. The Observatory
   *  itself costs discourse:5, which requires gating the scribes so
   *  philosophers' discourse production banks faster than scribes
   *  consume it. The 2nd academia's scaled plays cost (68) also requires
   *  raising the playwright step-aside floor from 50 to 80 for the
   *  classical scope.
   *
   *  ~p75: ~115 min across ten seeds (range 86.5-117.0; one seed lands
   *  early at 86.5, the rest cluster at 100-117). Births roll at the real
   *  25% chance, so population growth (which gates housing and thus
   *  workforce size) sets the pace. Padded to 80-135. */
  classicalAgeComplete: { min: 80, max: 135 },
  /** The first Temple of the Grand Forge finished. The `monument` scope plays
   *  on from the Observatory: village 2 is discovered on the way (granting
   *  Faith Instinct, which Monuments research needs), the research cap is
   *  raised past Monuments' 5000 with more libraries, and once the Forge is
   *  available the smiths and the market stand down so the bronze, iron,
   *  concrete and glass bank into its 1% steps.
   *
   *  ~p75: ~170 min across three seeds (range 150-170). The `forge` goal
   *  staffs and builds up the bill's chain (metals, concrete, glass), and the
   *  `discover-village-2` goal puts explorers on village 2 once the
   *  Observatory stands (discovery near 50-72 min). The last ~50 min are the
   *  100 steps, throttled by the slowest bill input. Padded to 120-200. */
  firstMonument: { min: 120, max: 200 },
  /** The classical age complete on the second birth (Birth 2): the same
   *  milestone as `classicalAgeComplete`, started from the brianBirth2 world
   *  with its elf, +10% Foundation Productivity and improved human stats.
   *  The births are drawn from `rebirthSpeciesSeed`; the five seeds in
   *  `BIRTH_2_SEEDS` fix when and what species are born.
   *
   *  ~p75: ~63.3 min across the five seeds (range 53.3-65.3), against the
   *  first birth's ~115 (`classicalAgeComplete`). Padded to 45-75. The
   *  speedup is far past the 10% the productivity buy alone suggests: the
   *  elf's stats and the +10% each compound through the build chain. */
  classicalAgeCompleteBirth2: { min: 45, max: 75 },
  /** The first Temple of the Grand Forge finished on the second birth: the
   *  `monument` scope from the brianBirth2 world, which already holds the
   *  Faith Instinct, Inspiring Faith and Steel skills, so Monuments research
   *  is never gated on village 2.
   *
   *  ~p75: ~103 min across the five seeds (range 87-105), against the
   *  first birth's ~170 (`firstMonument`). Padded to 75-125. */
  firstMonumentBirth2: { min: 75, max: 125 },
  /** Victorian complete on the second birth: the first Temple of the Grand
   *  Forge and the first Temple of the Unknown both finished, and Medicine
   *  researched. The `victorian` scope plays the monument policy to the Forge,
   *  then relights the smiths, grows housing, storage and the clay, paper and
   *  discourse chains, and researches only the chain to Medicine. Coffee is
   *  bought only with six trade positions (four sell bronze, one buys coffee).
   *
   *  ~p75: ~241 min across the five seeds (range 196-380; seed a1b2c3d4e5f6
   *  is the slow outlier, waiting on village 3 turning friendly near 279 min
   *  and then on the Temple of the Unknown). The Temple of
   *  the Unknown and Medicine land within a few minutes of each other; the
   *  spread tracks the Forge (87-106 min) and the research rate once the
   *  research clubs run on the salons' discourse. Village 2 turns friendly
   *  near 82-143 min, village 3 is discovered by the astronomers at 104-130
   *  and turns friendly at 273-396, village 4 is discovered at 190-224. Padded
   *  to 150-420. */
  victorianCompleteBirth2: { min: 150, max: 420 },
  /** Victorian complete on the third birth: the same milestone and `victorian`
   *  scope as Birth 2, from the brian3Rebirth world, which holds the
   *  `shamanism` skill. The policy researches Shamanist Aether Rituals (10
   *  research) and builds the Shaman Hut as soon as they are visible, about
   *  20 seconds in, keeps one shaman staffed all run, sets the fallback
   *  district to Metalworks, and leaves the attunement mode on its default.
   *
   *  ~p75: ~186 min across the five seeds (range 150-189): the Forge lands at
   *  70-85 min, village 2 within a few minutes of it, then Medicine and the
   *  Temple of the Unknown follow. Village 3 is discovered at 86-106 and
   *  friendly at 152-198, village 4 friendly at 242-329. Padded to 120-240. */
  victorianCompleteBirth3: { min: 120, max: 240 },
  /** Victorian complete on the sixth loop: the same milestone and `victorian`
   *  scope as Birth 3, from the brian6Rebirth world, which holds the Devotion
   *  buys, so each finished monument copy gives a temple boost slot. The policy
   *  assigns each slot to a staffed boostable job that makes a resource it needs
   *  (the active goal's jobs first) while that resource is short of its cap.
   *
   *  ~p75: ~85 min across the five seeds (range 80-88). Padded to 65-105. */
  victorianCompleteLoop6: { min: 65, max: 105 },
  /** Belle Époque done on the sixth loop: Victorian complete plus the steel
   *  press, academic organization, dramatic works, professional explorers,
   *  zinc supply and artisans (electricity too when its lesson is not yet
   *  learned), from the brian6Rebirth world. The `belleEpoque` scope also
   *  builds the second Shaman Hut (the second shaman tech) and staffs both
   *  shamans, and leaves compaction, crystallization and the diviner line alone.
   *
   *  ~p75: ~86 min across the five seeds (range 84-88), a few minutes behind
   *  Victorian complete. Village 4 turns friendly at 92-96 min in every run.
   *  Padded to 68-110. */
  belleEpoqueDoneLoop6: { min: 68, max: 110 },
} as const;

/** Five fixed `rebirthSpeciesSeed`s, one per Birth 2 run, so a p75 across
 *  them is reproducible. */
export const BIRTH_2_SEEDS = ['k3x9m2q7w4zb', 'a1b2c3d4e5f6', 'zz0099mmnn11', 'q8w7e6r5t4y3', 'h5j6k7l8m9n0'] as const;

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

/**
 * The tech that marks the classical age: astronomy, the classical
 * capstone. It gates the Observatory (the rebirth building) and the
 * astronomer job. The milestone pairs it with the Observatory itself
 * being built, since astronomy alone does not open rebirth.
 */
export const CLASSICAL_AGE_TECHS = [
  'astronomy',
] as const;
