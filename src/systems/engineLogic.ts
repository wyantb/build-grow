/**
 * Pure, stateless computation functions for game-engine rules.
 *
 * Every function takes a `WorldState` and returns a derived value without
 * mutating anything. Both the engine instance and the Solid store call the
 * same functions, so game logic lives in exactly one place.
 *
 * Instance methods in `gameEngine.ts` and `marketSystem.ts` delegate here
 * by passing `this.state`. The store passes its reactive `state` proxy.
 */

import { BUILDING_TYPES, type BuildingType, getBuildingDisplayName, getHousingUpgradeBonus, getBuildingType, getBuildingScaledCost } from '../data/buildings.js';
import { getTechCostAtLevel, getTechCostFactorAtLevel, getTechnology } from '../data/technologies.js';
import type { Technology } from '../data/technologies.js';
import { getAvailableJobIds, JOBS } from '../data/jobs.js';
import {
  getMonumentCostMultiplier,
  getMonumentInfluenceCostMultiplier,
  INFLUENCE_HISTORY_DEPTH,
  INFLUENCE_KEYS,
  getMonumentType,
  MONUMENT_STEPS,
  MONUMENT_HOUSING,
  MONUMENTS,
  getVillageInfluenceMultiplier,
  WI_ACCRUAL_LOG_BASE,
  WI_CAP_BONUS_UNLOCK_COPIES,
  WI_TEMPLE_BOOST_LOG_BASE,
  WI_TEMPLE_BOOST_DIVISOR,
  WI_CAP_BONUS_DEVOTION_LEVEL,
  WI_TEMPLE_BOOST_DEVOTION_LEVEL,
  type InfluenceKey,
} from '../data/monuments.js';
import type { Resource } from '../types/worldState.js';
import type { CappedResource, ResourceCategory, ResourceEntry, ResourceEnum } from '../data/resources.js';
import { RESOURCES } from '../data/resources.js';
import {
  CITY_VAULT_FLAT_STORAGE,
  cityVaultBuyKey,
  EXTRA_TRADE_ROUTES_BUY_ID,
  extraTradeRoutesCost,
  devotionBuyKey,
  devotionCost,
  devotionMaxLevel,
  CAPPED_INFLUENCE_BASE_BONUS,
  CAPPED_INFLUENCE_LEVEL_BONUS,
  FAITH_BUYS,
  getSmithPerk,
  isSimpleFaithBuyMaxed,
  simpleFaithBuyCost,
  SIMPLE_FAITH_BUY_IDS,
  LINEAGE_TAB_BUY_IDS,
  SINGLE_YIELD_OPTION_ID,
  FAITH_TAB_IDS,
  CITY_VAULT_ELIGIBLE_RESOURCES,
  TRADE_PARTNER_ELIGIBLE_RESOURCES,
  DEVOTION_MONUMENT_IDS,
  SMITH_PERKS,
  lineageOptionId,
  type FaithTabId,
  SMITH_PERK_MAX_LEVEL,
  smithPerkBuyKey,
  smithPerkCost,
  SINGLE_YIELD_MAX_LEVEL,
  singleYieldBuyKey,
  singleYieldCost,
  singleYieldMultiplier,
  tradePartnerBuyKey,
  type SimpleFaithBuyId,
} from '../data/faithBuys.js';
import { DEFAULT_SPECIES_ID, STAT_NAMES, type StatName } from '../data/species.js';
import { getTradeCapacity, MARKET_RESOURCES } from '../data/market.js';
import { getVillageTradeResources } from '../data/villages.js';
import type { MarketAction } from './marketSystem.js';
import type { WorldState } from '../types/worldState.js';
import { getPopulationCapacity as getCapacityFromHuts } from './population.js';

/**
 * The game-time (seconds) at which the Spring-day-14 rebirth gate opens.
 *
 * A day is `SECONDS_PER_DAY` (60) seconds and is 1-indexed, so day 14
 * starts at the 13th day boundary: `13 * 60 = 780`.
 */
export const REBIRTH_SPRING_DAY_TIME = 780;

/**
 * Whether the world may rebirth.
 *
 * A rebirth opens once both are true:
 *   1. At least one monument is complete (100%). Building the first monument
 *      is what makes the rebirth method available at all.
 *   2. The world has reached Spring day 14 (`gameTime >= 780`).
 *   3. The people have food (`food > 0`).
 */
/**
 * Whether the people have no food. Births stall and time travel is locked
 * while this holds (see `population.md`).
 */
export function isFoodStarvedState(state: WorldState): boolean {
  return state.resources.food <= 0;
}

export function canRebirthState(state: WorldState): boolean {
  return isRebirthUnlockedState(state) && !isFoodStarvedState(state);
}

/**
 * Whether the world has earned time travel (conditions 1 and 2 above), food
 * aside. The Time Travel tab shows from here, so a starving world sees the tab
 * and the unmet food line instead of the tab vanishing.
 */
export function isRebirthUnlockedState(state: WorldState): boolean {
  if (state.gameTime < REBIRTH_SPRING_DAY_TIME) {
    return false;
  }

  return MONUMENTS.some((m) => getMonumentCompleted(state, m.id) > 0);
}

// ---------------------------------------------------------------------------
// Monuments. See `game_design/monuments.md`.
// ---------------------------------------------------------------------------

/** Finished copies of a monument in this world. */
export function getMonumentCompleted(state: WorldState, monumentId: string): number {
  return state.monuments[monumentId]?.completed ?? 0;
}

/** Whole-percent progress (0-99) on the copy currently being built. */
export function getMonumentProgress(state: WorldState, monumentId: string): number {
  return state.monuments[monumentId]?.progress ?? 0;
}

/** Whether the monument's build is toggled on. */
export function isMonumentBuilding(state: WorldState, monumentId: string): boolean {
  return state.monuments[monumentId]?.building ?? false;
}

/** Whether every tech the monument needs has been researched. */
export function isMonumentAvailableState(state: WorldState, monumentId: string): boolean {
  const type = getMonumentType(monumentId);
  if (!type) {return false;}

  return type.requiresTechs.every((techId) => isTechnologyResearchedState(state, techId));
}

/** The full bill for the next copy of a monument. */
export function getMonumentCopyCostState(state: WorldState, monumentId: string): Partial<Record<ResourceEnum, number>> {
  const type = getMonumentType(monumentId);
  if (!type) {return {};}

  const copyIndex = getMonumentCompleted(state, monumentId);
  const multiplier = getMonumentCostMultiplier(copyIndex);
  const influenceMultiplier = getMonumentInfluenceCostMultiplier(copyIndex);
  const cost: Partial<Record<ResourceEnum, number>> = {};
  for (const [key, amount] of Object.entries(type.baseCost)) {
    const isInfluence = (INFLUENCE_KEYS as readonly string[]).includes(key);
    cost[key as ResourceEnum] = amount * (isInfluence ? influenceMultiplier : multiplier);
  }

  return cost;
}

/** The bill for the next 1% step of a monument. */
export function getMonumentStepCostState(state: WorldState, monumentId: string): Partial<Record<ResourceEnum, number>> {
  const cost = getMonumentCopyCostState(state, monumentId);
  for (const key of Object.keys(cost) as ResourceEnum[]) {
    cost[key] = (cost[key] ?? 0) / MONUMENT_STEPS;
  }

  return cost;
}

/** Whether the stock covers the next 1% step, influence sink included. */
export function canAffordMonumentStepState(state: WorldState, monumentId: string): boolean {
  for (const [key, amount] of Object.entries(getMonumentStepCostState(state, monumentId))) {
    if ((state.resources[key as ResourceEnum] ?? 0) < amount) {return false;}
  }

  return true;
}

/**
 * Whether storage can hold the next 1% step of every capped resource in its
 * bill. A monument's build can only be toggled on when it can.
 */
export function hasStorageForMonumentStepState(state: WorldState, monumentId: string): boolean {
  for (const [key, amount] of Object.entries(getMonumentStepCostState(state, monumentId))) {
    const resource = key as ResourceEnum;
    if (!RESOURCES[resource]?.capped) {continue;}
    if (getMaxStorageState(state, resource as CappedResource) < amount) {return false;}
  }

  return true;
}

/**
 * The highest target the player may set for a monument: the most finished
 * copies whose every remaining step still fits in storage. Each further copy
 * counts the storage its predecessors add (`storageBonus`), and the bills use
 * the copy's own cost multiplier. Equals `completed` when the next copy's step
 * does not fit, so no target is on offer.
 */
export function getMonumentMaxTargetState(state: WorldState, monumentId: string): number {
  const type = getMonumentType(monumentId);
  const completed = getMonumentCompleted(state, monumentId);
  if (!type) {return completed;}

  let target = completed;
  for (let copy = completed; copy < completed + 60; copy++) {
    const multiplier = getMonumentCostMultiplier(copy);
    const fits = Object.entries(type.baseCost).every(([key, amount]) => {
      const resource = key as ResourceEnum;
      if (!RESOURCES[resource]?.capped || (INFLUENCE_KEYS as readonly string[]).includes(key)) {return true;}
      const storage = getMaxStorageState(state, resource as CappedResource)
        + (copy - completed) * (type.storageBonus?.[resource] ?? 0);

      return storage >= amount * multiplier / MONUMENT_STEPS;
    });
    if (!fits) {break;}
    target = copy + 1;
  }

  return target;
}

/** Total flat storage finished monuments add for one resource. */
export function getMonumentStorageBonus(state: WorldState, resource: ResourceEnum): number {
  let total = 0;
  for (const type of MONUMENTS) {
    const per = type.storageBonus?.[resource] ?? 0;
    if (per > 0) {
      total += per * getMonumentCompleted(state, type.id);
    }
  }

  return total;
}

/** Extra slots finished monuments give one job. */
export function getMonumentJobSlots(state: WorldState, jobId: string): number {
  let total = 0;
  for (const type of MONUMENTS) {
    const per = type.jobSlots?.[jobId] ?? 0;
    if (per > 0) {
      total += per * getMonumentCompleted(state, type.id);
    }
  }

  return total;
}

/**
 * Faith Power earned by a rebirth that begins from this world.
 *
 * The friendly-village count, gated on the Spring-day-14 entry (the rebirth
 * gate already requires it). See `game_design/rebirth.md` (Faith Power).
 */
export function getFaithPowerGainedState(state: WorldState): number {
  if (state.gameTime < REBIRTH_SPRING_DAY_TIME) {
    return 0;
  }

  return state.exploration.villages.filter((v) => v.status === 'friendly').length;
}

/** How many of a simple Faith buy a player owns. */
function faithBuyCount(state: WorldState, id: SimpleFaithBuyId): number {
  return state.prestige.purchases[id] ?? 0;
}

/**
 * The storage-cap multiplier a Faith buy set grants for a resource.
 *
 * Foundation Storage (+25% non-research) and Foundation Research Cap
 * (+25% research) are one-time; Hoarding (+5% per buy, non-research) and
 * Scholarship (+5% per buy, research) are repeatable and flat-cost-forever. Applied as a terminal multiplier on the final cap.
 */
export function getFaithStorageMultiplierState(state: WorldState, resource: CappedResource): number {
  const isResearch = resource === 'research';
  const foundation = faithBuyCount(state, isResearch ? 'foundation_research_cap' : 'foundation_storage') > 0
    ? 0.25
    : 0;
  const perBuy = isResearch
    ? 0.05 * faithBuyCount(state, 'scholarship')
    : 0.05 * faithBuyCount(state, 'hoarding');

  return 1 + foundation + perBuy;
}

/**
 * The flat storage addend a City Vault grants to one resource's city-center
 * base. `+200` per buy, derived from `purchases` so it re-applies every
 * world (the city-center base itself resets each birth).
 */
export function getCityVaultAddendState(state: WorldState, resource: CappedResource): number {
  return (state.prestige.purchases[cityVaultBuyKey(resource)] ?? 0) * CITY_VAULT_FLAT_STORAGE;
}

/**
 * The production multiplier a Faith buy set grants for a resource category.
 *
 * Foundation Productivity (+10% raw and manufactured) is one-time; Yield
 * (+5% per buy, raw) and Craftsmanship (+5% per buy, manufactured) are
 * repeatable and flat-cost-forever. Foundation Craftsmanship is the one-time,
 * cheaper early copy of a Craftsmanship buy (+5% manufactured), stacking with
 * it. Applied to production only, never to consumption, and only to raw-material and manufactured resources
 * (the aether-manufactured infuser outputs get none)
 * (research and other metaphysical production are excluded). Stacks
 * multiplicatively with stat and tool boosts; see `game_design/rebirth.md`
 * (Faith Power). Given a raw `resource`, its Single Yield multiplier stacks
 * on top.
 */
export function getFaithProductivityMultiplierState(
  state: WorldState,
  category: ResourceCategory,
  resource?: string,
): number {
  if (category !== 'rawMaterial' && category !== 'manufactured') {
    return 1;
  }
  const foundation = faithBuyCount(state, 'foundation_productivity') > 0 ? 0.10 : 0;
  const perBuy = category === 'rawMaterial'
    ? 0.05 * faithBuyCount(state, 'yield')
    : 0.05 * (faithBuyCount(state, 'craftsmanship') + faithBuyCount(state, 'foundation_craftsmanship'));
  const single = category === 'rawMaterial' && resource
    ? singleYieldMultiplier(getSingleYieldLevelState(state, resource))
    : 1;

  return (1 + foundation + perBuy) * single;
}

/**
 * The research production multiplier Insight grants: +5% per buy,
 * repeatable and flat-cost-forever. It multiplies the tick's whole research
 * yield, like the librarian, and stacks multiplicatively with it. Yield and
 * Craftsmanship never touch research.
 */
export function getFaithResearchMultiplierState(state: WorldState): number {
  return 1 + 0.05 * faithBuyCount(state, 'insight');
}

/** A raw resource's Single Yield level: its purchases count, capped at the top level. */
export function getSingleYieldLevelState(state: WorldState, resource: string): number {
  return Math.min(state.prestige.purchases[singleYieldBuyKey(resource as ResourceEnum)] ?? 0, SINGLE_YIELD_MAX_LEVEL);
}

/** The Faith Power cost of a resource's next Single Yield level (0 when maxed out). */
export function getSingleYieldCostState(state: WorldState, resource: string): number {
  return singleYieldCost(getSingleYieldLevelState(state, resource));
}

/** The category of a resource, looked up from the catalog. */
export function getResourceCategory(resource: string): ResourceCategory | undefined {
  return RESOURCES[resource as keyof typeof RESOURCES]?.category;
}

// ---------------------------------------------------------------------------
// World Influence (Pillar D) — the compounding prestige layer.
//
// World Influence is a *derived* per-world value, not an accrued resource.
// It is the sum of the four accrued influence resources at the moment it is
// read: cultural + production + scientific + aetheric influence.
// It resets each rebirth, and only its history snapshots (taken at
// beginRebirth, one ring per influence type) survive on
// `prestige.influenceHistory`. Each monument type reads one snapshot of its
// own influence, `historyLookback` loops back (the Forge WI(1), the Unknown
// WI(2), the Muse WI(3)), and drives these effects:
//   - accrualMultiplier: scales how fast overflow becomes new influence
//     (of every type; unlocked by the monument's first finished copy). Each
//     friendly village after the first multiplies it by a further x2.5.
//   - temple boost: with Devotion level 1, every finished copy is a slot the
//     player assigns to one job, multiplying that job's production.
//   - capBonus: a flat influence add per second for each resource of the
//     monument's own influence type that overflows its cap (unlocked by the
//     third finished copy and Devotion level 2; needs no history).
// The two history-driven multipliers clamp to >= 1 so a fresh player (no history) is never penalized.
// ---------------------------------------------------------------------------

/**
 * The current World Influence: the sum of the four accrued influence
 * resources (cultural + production + scientific + aetheric), read live. World Influence
 * is never accumulated tick by tick — it is derived at the point of read.
 */
export function getWorldInfluenceState(state: WorldState): number {
  return (
    state.resources.cultural_influence
    + state.resources.production_influence
    + state.resources.scientific_influence
    + state.resources.aetheric_influence
  );
}

/**
 * What one monument type's slot contributes, from the snapshot of its
 * influence `historyLookback` loops back. `wi` is that snapshot (0 with no
 * history that far back).
 * The first finished copy unlocks the accrual multiplier. With Devotion
 * level 1, every finished copy is a temple boost slot. The third copy, with
 * level 2, unlocks the cap bonus.
 */
export interface WiSlotEffect {
  monumentId: string;
  name: string;
  influenceType: InfluenceKey;
  /** Which loop back the slot reads: 1 for WI(1), 2 for WI(2), ... */
  historyLookback: number;
  copies: number;
  wi: number;
  accrualBase: number;
  accrualUnlocked: boolean;
  /** `clamp>=1(log_base(wi))`: the accrual multiplier this slot grants (1 while locked). */
  accrualFactor: number;
  /** This monument's Devotion level owned (0 to the buy's maximum). */
  devotionLevel: number;
  capBonusUnlocked: boolean;
  /** Finished copies that multiply `log10(cap)` in the cap bonus (0 while locked). */
  capBonusCopies: number;
  templeBoostBase: number;
  /** Whether the copies are temple boost slots (a finished copy and Devotion level 1). */
  templeBoostUnlocked: boolean;
  /** `clamp>=1(1 + log_base(wi)/WI_TEMPLE_BOOST_DIVISOR)`: what one slot multiplies its job by. */
  templeBoostFactor: number;
  /** Temple boost slots: one per finished copy while unlocked, else 0. */
  templeBoostSlots: number;
}

/**
 * One influence's snapshot `lookback` loops back: 1 is WI(1), the latest
 * loop (0 when there is no snapshot that far back).
 */
export function getInfluenceSnapshot(state: WorldState, type: InfluenceKey, lookback = 1): number {
  return state.prestige.influenceHistory[type]?.[lookback - 1] ?? 0;
}

/** One `WI(N)` row of the resources panel: a snapshot loop and the monuments that read it. */
export interface WiPanelRow {
  /** Which loop back the row shows: 1 for WI(1), 2 for WI(2), ... */
  lookback: number;
  /** That loop's snapshot of each influence, in `INFLUENCE_KEYS` order. */
  entries: Array<{ key: InfluenceKey; amount: number }>;
  /** The snapshots summed. */
  total: number;
  /** The monuments in use (built or researched) that read this loop, in catalog order. */
  readBy: Array<{ monumentId: string; name: string; influenceType: InfluenceKey }>;
}

/**
 * The `WI(N)` rows the resources panel shows, nearest loop first. A loop's
 * row shows when its snapshots sum above 0 and either it is WI(1) or a monument
 * in use reads it. A monument is in use once it has a finished copy, is being
 * built, or has its techs researched. One row per loop, never one per monument.
 */
export function getWiPanelRows(state: WorldState): WiPanelRow[] {
  const inUse = MONUMENTS.filter((type) =>
    getMonumentCompleted(state, type.id) > 0
    || isMonumentBuilding(state, type.id)
    || isMonumentAvailableState(state, type.id));
  const rows: WiPanelRow[] = [];
  for (let lookback = 1; lookback <= INFLUENCE_HISTORY_DEPTH; lookback++) {
    const readBy = inUse
      .filter((type) => type.historyLookback === lookback)
      .map((type) => ({ monumentId: type.id, name: type.name, influenceType: type.influenceType }));
    const entries = INFLUENCE_KEYS.map((key) => ({ key, amount: getInfluenceSnapshot(state, key, lookback) }));
    const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
    if (total > 0 && (lookback === 1 || readBy.length > 0)) {
      rows.push({ lookback, entries, total, readBy });
    }
  }

  return rows;
}

/** A monument's Devotion level owned: the purchases count, capped at its top level. */
export function getDevotionLevelState(state: WorldState, monumentId: string): number {
  return Math.min(state.prestige.purchases[devotionBuyKey(monumentId)] ?? 0, devotionMaxLevel(monumentId));
}

/** The Faith Power cost of a monument's next Devotion level (0 when maxed out). */
export function getDevotionCostState(state: WorldState, monumentId: string): number {
  return devotionCost(monumentId, getDevotionLevelState(state, monumentId));
}

/** A smith perk's level owned: the purchases count, capped at the line's top level (0 for a non-smith job). */
export function getSmithPerkLevelState(state: WorldState, smithJobId: string): number {
  if (!getSmithPerk(smithJobId)) {return 0;}

  return Math.min(state.prestige.purchases[smithPerkBuyKey(smithJobId)] ?? 0, SMITH_PERK_MAX_LEVEL);
}

/** Whether a smith perk line is offered: the avatar knows every skill it requires. */
export function isSmithPerkOfferedState(state: WorldState, smithJobId: string): boolean {
  const line = getSmithPerk(smithJobId);

  return line !== undefined && hasRequiredSkillsState(state, line.requiresSkills);
}

/** The Faith Power cost of a smith perk's next level (0 when maxed out or not a smith perk). */
export function getSmithPerkCostState(state: WorldState, smithJobId: string): number {
  return smithPerkCost(smithJobId, getSmithPerkLevelState(state, smithJobId));
}

/** Every monument slot's effect, in catalog order. */
export function getWiSlotEffects(state: WorldState): WiSlotEffect[] {
  return MONUMENTS.map((type) => {
    const copies = getMonumentCompleted(state, type.id);
    const devotionLevel = getDevotionLevelState(state, type.id);
    const wi = getInfluenceSnapshot(state, type.influenceType, type.historyLookback);
    const accrualBase = WI_ACCRUAL_LOG_BASE;
    const templeBoostBase = WI_TEMPLE_BOOST_LOG_BASE;
    const accrualUnlocked = copies >= 1;
    const capBonusUnlocked = copies >= WI_CAP_BONUS_UNLOCK_COPIES && devotionLevel >= WI_CAP_BONUS_DEVOTION_LEVEL;
    const templeBoostUnlocked = copies >= 1 && devotionLevel >= WI_TEMPLE_BOOST_DEVOTION_LEVEL;

    return {
      monumentId: type.id,
      name: type.name,
      influenceType: type.influenceType,
      historyLookback: type.historyLookback,
      copies,
      wi,
      accrualBase,
      accrualUnlocked,
      accrualFactor: accrualUnlocked ? clampGe1(logBase(wi, accrualBase)) : 1,
      devotionLevel,
      capBonusUnlocked,
      capBonusCopies: capBonusUnlocked ? copies : 0,
      templeBoostBase,
      templeBoostUnlocked,
      templeBoostFactor: getTempleBoostFactor(wi),
      templeBoostSlots: templeBoostUnlocked ? copies : 0,
    };
  });
}

/** What one temple boost slot multiplies its job by, for a monument reading `wi`. */
function getTempleBoostFactor(wi: number): number {
  return clampGe1(1 + logBase(wi, WI_TEMPLE_BOOST_LOG_BASE) / WI_TEMPLE_BOOST_DIVISOR);
}

/** One temple boost slot: a finished copy of a monument with Devotion level 1. */
export interface TempleBoostSlot {
  monumentId: string;
  /** The monument's display name. */
  name: string;
  /** The slot's index: the copy it belongs to, from 0. */
  slot: number;
  /** What the slot multiplies its job's production by. */
  factor: number;
  /** The job the slot is assigned to, or null while unassigned. */
  jobId: string | null;
  /** Whether the assigned job has no row this loop (its building is not built), so the slot is idle until it is picked again. */
  locked: boolean;
}

/** Whether a monument's copies are temple boost slots right now. */
function isTempleBoostUnlockedState(state: WorldState, monumentId: string): boolean {
  return getMonumentCompleted(state, monumentId) >= 1
    && getDevotionLevelState(state, monumentId) >= WI_TEMPLE_BOOST_DEVOTION_LEVEL;
}

/** Every temple boost slot, in catalog order then copy order. */
export function getTempleBoostSlotsState(state: WorldState): TempleBoostSlot[] {
  const slots: TempleBoostSlot[] = [];
  const visibleJobs = new Set(getAvailableJobIds(state.buildingCounts, state.jobOrder));
  for (const type of MONUMENTS) {
    if (!isTempleBoostUnlockedState(state, type.id)) {continue;}
    const factor = getTempleBoostFactor(getInfluenceSnapshot(state, type.influenceType, type.historyLookback));
    const targets = state.prestige.templeBoostTargets?.[type.id] ?? [];
    for (let slot = 0; slot < getMonumentCompleted(state, type.id); slot++) {
      const target = targets[slot] ?? null;
      const jobId = target !== null && isJobTempleBoostable(target) ? target : null;
      slots.push({ monumentId: type.id, name: type.name, slot, factor, jobId, locked: jobId !== null && !visibleJobs.has(jobId) });
    }
  }

  return slots;
}

/** Temple boost slots with no usable job: unassigned, or assigned to a job locked this loop. */
export function getIdleTempleBoostCountState(state: WorldState): number {
  return getTempleBoostSlotsState(state).filter((slot) => slot.jobId === null || slot.locked).length;
}

/** Whether any monument's Devotion is owned to the level that unlocks temple boosts, which shows the Temple Boost column. */
export function hasAnyTempleBoostDevotionState(state: WorldState): boolean {
  return MONUMENTS.some((type) => getDevotionLevelState(state, type.id) >= WI_TEMPLE_BOOST_DEVOTION_LEVEL);
}

/**
 * Whether a job can take a temple boost: it produces something itself. Pure
 * boosters (the smiths, the steam engineer, the librarian) have no
 * production of their own to multiply, and a job flagged `noTempleBoost`
 * (the shaman, the crystallizer) is closed to it.
 */
export function isJobTempleBoostable(jobId: string): boolean {
  if (JOBS[jobId]?.noTempleBoost) {return false;}

  return Object.values(JOBS[jobId]?.production ?? {}).some((rate) => (rate ?? 0) > 0);
}

/**
 * The temple boost on one job's production: the product of the factors of
 * the slots assigned to it (1 with none). Cheap enough for the tick: it only
 * computes a factor for a monument that has a slot on this job.
 */
export function getJobTempleBoostState(state: WorldState, jobId: string): number {
  let boost = 1;
  for (const type of MONUMENTS) {
    const targets = state.prestige.templeBoostTargets?.[type.id];
    if (!isJobTempleBoostable(jobId) || !targets?.includes(jobId) || !isTempleBoostUnlockedState(state, type.id)) {continue;}
    const copies = getMonumentCompleted(state, type.id);
    const assigned = targets.filter((target, slot) => target === jobId && slot < copies).length;
    if (assigned === 0) {continue;}
    boost *= getTempleBoostFactor(getInfluenceSnapshot(state, type.influenceType, type.historyLookback)) ** assigned;
  }

  return boost;
}

/** Whether a job holds a temple boost slot that is in effect. */
export function isJobTempleBoostedState(state: WorldState, jobId: string): boolean {
  return getJobTempleBoostState(state, jobId) > 1;
}

/**
 * The cap bonus, in influence per second, for one overflowing resource whose
 * overflow feeds `influenceType`: each monument type of that influence with
 * the cap bonus unlocked adds `copies x log10(cap)`. It is a flat add on the
 * pre-multiplier gain and needs no rebirth history. 0 while no monument of
 * the type has unlocked it, or when the cap is 1 or less.
 */
export function getCapInfluenceBonusPerSecond(
  state: WorldState,
  influenceType: InfluenceKey,
  cap: number,
): number {
  if (cap <= 1) {return 0;}
  const copies = getWiSlotEffects(state)
    .filter((effect) => effect.influenceType === influenceType)
    .reduce((sum, effect) => sum + effect.capBonusCopies, 0);

  return copies * Math.log10(cap);
}

/**
 * The multiplier on the influence a resource at its storage cap generates (its
 * overflow, or its co-produced influence for a co-producing source):
 * the base +25% every capped resource earns, plus +25% per Capped Influence
 * level owned (x1.25 up to x2.0).
 */
export function getCappedInfluenceMultiplier(state: WorldState): number {
  return 1 + CAPPED_INFLUENCE_BASE_BONUS + (faithBuyCount(state, 'capped_influence') * CAPPED_INFLUENCE_LEVEL_BONUS);
}

/** Whether Production Influence is owned, so production co-generates influence. */
export function hasProductionInfluenceState(state: WorldState): boolean {
  return faithBuyCount(state, 'production_influence') > 0;
}

/**
 * The village part of the accrual multiplier: x2.5 for each friendly village
 * after the first, compounding (x1 with one or no friendly village).
 */
export function getVillageInfluenceMultiplierState(state: WorldState): number {
  const friendly = state.exploration.villages.filter((v) => v.status === 'friendly').length;

  return getVillageInfluenceMultiplier(friendly);
}

/**
 * The accrual multiplier on the overflow that becomes new influence (of every
 * type): the product of the accrual factors of the unlocked monuments, times
 * the village multiplier. A monument reads its own influence type's history
 * but its effect is universal. x1 until a monument has a finished copy or a
 * second village is friendly.
 */
export function getInfluenceAccrualMultiplierState(state: WorldState): number {
  return getWiSlotEffects(state).reduce(
    (mult, effect) => mult * effect.accrualFactor,
    getVillageInfluenceMultiplierState(state),
  );
}

function logBase(x: number, base: number): number {
  return x > 0 && base > 0 && base !== 1 ? Math.log(x) / Math.log(base) : 0;
}

function clampGe1(x: number): number {
  return Math.max(1, x);
}

/** Whether a simple Faith buy is offered, affordable and not maxed (one-time buys). */
export function canAffordFaithBuyState(state: WorldState, id: SimpleFaithBuyId): boolean {
  const entry = FAITH_BUYS[id];
  if (!entry) {
    return false;
  }
  const owned = faithBuyCount(state, id);
  if (isSimpleFaithBuyMaxed(id, owned)) {
    return false;
  }
  if (!hasRequiredSkillsState(state, entry.requiresSkills)) {
    return false;
  }
  if (!isSimpleFaithBuyOfferedState(state, id)) {
    return false;
  }
  if ((entry.requiresBuys ?? []).some((required) => faithBuyCount(state, required) === 0)) {
    return false;
  }

  return state.prestige.faithPower >= simpleFaithBuyCost(id, owned);
}

/** Whether a technology has been researched. */
export function isTechnologyResearchedState(
  state: WorldState,
  techId: string,
): boolean {
  return state.researchedTechnologies.includes(techId);
}

/** The tech-requirement shape declared on a `BuildingType`. */
export type TechReqs = NonNullable<BuildingType['requiresTechs']>;

/**
 * Whether a building's tech requirements are all met.
 *
 * Supports both shapes of `requiresTechs`:
 *  - an array: every tech must be researched (AND).
 *  - `{ or: [...] }`: any one tech reveals the building.
 *
 * `undefined` means the building has no tech gate.
 */
export function meetsTechReqs(
  reqs: TechReqs | undefined,
  researched: ReadonlyArray<string>,
): boolean {
  if (!reqs) {return true;}
  if (Array.isArray(reqs)) {return reqs.every((t) => researched.includes(t));}

  return reqs.or.some((t) => researched.includes(t));
}

/**
 * Whether a technology's prereqs are all met.
 *
 * Does not check if it is already researched; the caller must do that.
 */
export function canResearchState(state: WorldState, techId: string): boolean {
  const tech = getTechnology(techId);
  if (!tech) {return false;}

  return tech.prereqs.every((prereq) => isTechnologyResearchedState(state, prereq))
    && hasRequiredSkillsState(state, tech.requiresSkills)
    && hasRequiredEquipmentState(state, tech.requiresEquipment)
    && !isTechHiddenBySkillState(state, tech)
    && isBelowTechLevelCapState(state, tech);
}

/**
 * Whether an `infinite` tech whose level the worn equipment caps
 * (`levelCapEquipment`) can still gain a level. True for every other tech.
 */
export function isBelowTechLevelCapState(state: WorldState, tech: Technology): boolean {
  if (!tech.levelCapEquipment) {return true;}

  return getTechLevelState(state, tech.id) < (state.equipment?.[tech.levelCapEquipment] ?? 0);
}

/** Whether the world wears every piece of equipment in the list (an absent list is met). */
export function hasRequiredEquipmentState(state: WorldState, equipment: readonly string[] | undefined): boolean {
  return (equipment ?? []).every((id) => (state.equipment?.[id] ?? 0) > 0);
}

/**
 * A tech's purchase level in this world: 0 unresearched, 1 once researched,
 * and the saved level for an `infinite` tech bought again.
 */
export function getTechLevelState(state: WorldState, techId: string): number {
  if (!isTechnologyResearchedState(state, techId)) {return 0;}

  return state.techLevels?.[techId] ?? 1;
}

/** The research cost of the tech's next purchase (its level + 1). */
export function getTechResearchCostState(state: WorldState, techId: string): number {
  const tech = getTechnology(techId);
  if (!tech) {return 0;}

  return getTechCostAtLevel(tech, getTechLevelState(state, techId) + 1);
}

/**
 * The material bill of the tech's next purchase: its `materialCost`, scaled by
 * the level factor an `infinite` tech carries.
 */
export function getTechMaterialCostState(state: WorldState, techId: string): Partial<Record<ResourceEnum, number>> {
  const tech = getTechnology(techId);
  if (!tech?.materialCost) {return {};}

  const factor = getTechCostFactorAtLevel(tech, getTechLevelState(state, techId) + 1);

  return Object.fromEntries(
    Object.entries(tech.materialCost).map(([key, amount]) => [key, (amount ?? 0) * factor]),
  );
}

/** The hidden skill the Instinctive Memory Faith buy grants. */
export const RESEARCH_QUEUE_SKILL = 'instinctive_memory';

/**
 * The techs a research needs bought, in buying order: every unresearched
 * prerequisite of `techId` (transitively), then `techId` itself. Techs sort
 * by their depth in the prerequisite tree, shallowest first, so a tech with
 * two bare prerequisites lists both before it, in prerequisite order. An
 * already researched tech is not in the plan.
 *
 * Returns null when the research cannot be bought here: an unknown tech, a
 * tech only a village can grant, or one the avatar's skills lock or hide.
 */
export function getTechQueuePlanState(state: WorldState, techId: string): string[] | null {
  const depths = new Map<string, number>();
  const order: string[] = [];

  const visit = (id: string): number | null => {
    if (isTechnologyResearchedState(state, id)) {return -1;}
    const known = depths.get(id);
    if (known !== undefined) {return known;}

    const tech = getTechnology(id);
    if (!tech || tech.grantedOnly) {return null;}
    if (!hasRequiredSkillsState(state, tech.requiresSkills) || isTechHiddenBySkillState(state, tech)) {return null;}
    if (!hasRequiredEquipmentState(state, tech.requiresEquipment)) {return null;}

    let depth = 0;
    for (const prereq of tech.prereqs) {
      const prereqDepth = visit(prereq);
      if (prereqDepth === null) {return null;}
      depth = Math.max(depth, prereqDepth + 1);
    }
    depths.set(id, depth);
    order.push(id);

    return depth;
  };

  if (visit(techId) === null) {return null;}

  return order.sort((a, b) => (depths.get(a) ?? 0) - (depths.get(b) ?? 0));
}

/** Whether the avatar owns Instinctive Memory, which opens the research queue. */
export function hasResearchQueueState(state: WorldState): boolean {
  return state.prestige.skills.includes(RESEARCH_QUEUE_SKILL);
}

/** The hidden skill the Building Queue Faith buy grants. */
export const BUILDING_QUEUE_SKILL = 'building_queue';

/** How many entries the building queue holds; each repeat of a building is an entry. */
export const BUILDING_QUEUE_CAP = 15;

/** Whether the avatar owns Building Queue, which opens the building queue. */
export function hasBuildingQueueState(state: WorldState): boolean {
  return state.prestige.skills.includes(BUILDING_QUEUE_SKILL);
}

/**
 * Whether a building can be put on the queue: the avatar owns Building Queue,
 * the building is unlocked, and the queue has room. Whether the building can
 * still be built at all (a copy cap, a village gate) is the engine's to say.
 */
export function canQueueBuildingState(state: WorldState, buildingId: string): boolean {
  return hasBuildingQueueState(state)
    && state.unlockedBuildings.includes(buildingId)
    && getBuildingType(buildingId) !== undefined
    && state.buildingQueue.length < BUILDING_QUEUE_CAP;
}

/**
 * Whether the queue entry at `index` can never be paid for as things stand: a
 * capped resource it costs is above that resource's storage cap. The entry is
 * priced as the copy it will be, after the copies built and the copies of the
 * same building queued ahead of it.
 */
export function isQueuedBuildingOverCapState(state: WorldState, index: number): boolean {
  const type = getBuildingType(state.buildingQueue[index] ?? '');
  if (!type) {return false;}
  const ahead = state.buildingQueue.slice(0, index).filter((id) => id === type.id).length;
  const cost = getBuildingScaledCost(type, (state.buildingCounts[type.id] ?? 0) + ahead, new Set(state.researchedTechnologies));

  return Object.entries(cost).some(([key, amount]) => {
    const resource = RESOURCES[key as ResourceEnum] as ResourceEntry | undefined;

    return resource?.capped === true && (amount ?? 0) > getMaxStorageState(state, key as CappedResource);
  });
}

/** A queued tech that can never be bought as things stand: storage cannot hold its cost. */
export interface ResearchQueueWarning {
  techId: string;
  /** The capped resources whose storage cap is below the tech's cost of them. */
  resources: ResourceEnum[];
}

/**
 * The research queue's warnings. In front-first order the head of the queue
 * blocks everything behind it, so when a capped resource's storage cap (0
 * for one not yet unlocked) is below the head tech's cost of it, that tech
 * cannot be bought until storage grows. Only the head is checked, and only
 * in front-first order; any-order buying skips past a tech it cannot afford.
 */
export function getResearchQueueWarningsState(state: WorldState): ResearchQueueWarning[] {
  if (!hasResearchQueueState(state)) {return [];}
  if (state.settings.researchQueueAnyOrder) {return [];}
  const techId = state.researchQueue[0];
  const tech = techId === undefined ? undefined : getTechnology(techId);
  if (!tech) {return [];}

  const bill: Array<[ResourceEnum, number]> = [
    ['research', getTechResearchCostState(state, tech.id)],
    ...(Object.entries(getTechMaterialCostState(state, tech.id)) as Array<[ResourceEnum, number | undefined]>)
      .map(([key, amount]): [ResourceEnum, number] => [key, amount ?? 0]),
  ];
  const resources = bill
    .filter(([key, amount]) => RESOURCES[key]?.capped && amount > getMaxStorageState(state, key as CappedResource))
    .map(([key]) => key);

  return resources.length > 0 ? [{ techId: tech.id, resources }] : [];
}

/**
 * Whether a technology from an earlier loop is shown on the research tab
 * now: remembered, unresearched in this world, and buyable through a plan.
 */
export function isTechRememberedState(state: WorldState, techId: string): boolean {
  if (!hasResearchQueueState(state)) {return false;}
  if (isTechnologyResearchedState(state, techId)) {return false;}
  if (!(state.prestige.discoveredTechnologies ?? []).includes(techId)) {return false;}

  return getTechQueuePlanState(state, techId) !== null;
}

/**
 * Whether a technology can be put on the research queue: the avatar owns
 * Instinctive Memory, the tech is unresearched, a plan exists, and the tech
 * is either remembered from an earlier loop or already researchable.
 */
export function canQueueTechState(state: WorldState, techId: string): boolean {
  if (!hasResearchQueueState(state)) {return false;}
  if (isTechnologyResearchedState(state, techId)) {return false;}
  if (getTechQueuePlanState(state, techId) === null) {return false;}

  return (state.prestige.discoveredTechnologies ?? []).includes(techId) || canResearchState(state, techId);
}

/**
 * Whether a configurable booster job powers one target tech, from the
 * player's saved preference. A target the player has never had a preference
 * for is on in the first loop (before any time travel) and off afterwards.
 */
export function isBoostTargetOnState(state: WorldState, jobId: string, techId: string): boolean {
  return state.prestige.boostPreferences?.[jobId]?.[techId] ?? (state.prestige.rebirthCount === 0);
}

/**
 * The techs a configurable booster job (`targetConfig`) is powering: its
 * researched targets that are switched on.
 */
export function getEnabledBoostTechsState(state: WorldState, jobId: string): Set<string> {
  const byTech = JOBS[jobId]?.boosts?.byTech;
  if (!byTech) {return new Set();}

  return new Set(
    Object.keys(byTech).filter((techId) => state.researchedTechnologies.includes(techId)
      && isBoostTargetOnState(state, jobId, techId)),
  );
}

/**
 * Whether the steam engineers are powering a job right now: at least one
 * engineer is working and a switched-on, researched target tech boosts the
 * job.
 */
export function isJobSteamPoweredState(state: WorldState, jobId: string): boolean {
  if ((state.jobs['steam_engineer']?.workers ?? 0) <= 0) {return false;}

  const byTech = JOBS['steam_engineer']?.boosts?.byTech;
  if (!byTech) {return false;}

  return [...getEnabledBoostTechsState(state, 'steam_engineer')].some((techId) => {
    const targets = byTech[techId];

    return targets !== undefined && jobId in targets;
  });
}

/**
 * Whether a booster job is set to power a job: it is staffed and has a
 * researched, switched-on target tech whose entry lists the job (a rate of 0
 * still lists it). Whether the booster can pay its upkeep this tick is the
 * engine's active-granter check, not this one.
 */
export function isJobPoweredByState(state: WorldState, boosterId: string, jobId: string): boolean {
  if ((state.jobs[boosterId]?.workers ?? 0) <= 0) {return false;}

  const byTech = JOBS[boosterId]?.boosts?.byTech;
  if (!byTech) {return false;}

  return [...getEnabledBoostTechsState(state, boosterId)].some((techId) => {
    const targets = byTech[techId];

    return targets !== undefined && (Array.isArray(targets) ? targets.includes(jobId) : jobId in targets);
  });
}

/**
 * Whether the avatar knows a skill that hides the tech. A tech that is
 * already researched in this world stays researched; the check only keeps it
 * out of reach and out of sight before it is bought.
 */
export function isTechHiddenBySkillState(
  state: WorldState,
  tech: { hiddenBySkills?: readonly string[] },
): boolean {
  return (tech.hiddenBySkills ?? []).some((id) => state.prestige.skills.includes(id));
}

/** Whether the avatar knows every skill in the list (an absent list is met). */
export function hasRequiredSkillsState(state: WorldState, skills: readonly string[] | undefined): boolean {
  return (skills ?? []).every((id) => state.prestige.skills.includes(id));
}

/**
 * Whether the player can afford the research cost for a technology.
 *
 * A tech may carry an optional `materialCost` — a bill of physical
 * resources (bronze, iron, ...) charged on top of the research points.
 * Reinforcement techs are the first to use it: bronze banding costs
 * bronze ingots, iron frames cost iron. The field is general, so a
 * later tech can add a material cost without touching the engine.
 */
export function canAffordResearchState(
  state: WorldState,
  techId: string,
): boolean {
  const tech = getTechnology(techId);
  if (!tech) {return false;}

  if (state.resources.research < getTechResearchCostState(state, techId)) {return false;}

  for (const [key, amount] of Object.entries(getTechMaterialCostState(state, techId))) {
    if ((state.resources[key as keyof Resource] ?? 0) < (amount ?? 0)) {
      return false;
    }
  }

  return true;
}

/**
 * Every housing source and the people it holds: the city center first, then
 * huts, then each building with a housing bonus whose tech gate (if any) is
 * met. Sources holding nothing are left out. The population cap is the sum.
 */
export function getHousingBreakdownState(
  state: WorldState,
): Array<{ label: string; value: number }> {
  const entries: Array<{ label: string; value: number }> = [
    { label: 'City Housing', value: state.cityCenter.housing },
  ];

  const researched = new Set(state.researchedTechnologies);
  const hutCount = state.buildingCounts['hut'] ?? 0;
  if (hutCount > 0) {
    const hut = BUILDING_TYPES.find((t) => t.id === 'hut');
    const perHutUpgrade = hut ? getHousingUpgradeBonus(hut, researched) : 0;
    entries.push({
      label: `${hut ? getBuildingDisplayName(hut, researched) : 'Hut'} (${hutCount})`,
      value: getCapacityFromHuts(hutCount) + hutCount * perHutUpgrade,
    });
  }

  for (const type of BUILDING_TYPES) {
    if (type.id === 'hut') {continue;}
    const count = state.buildingCounts[type.id] ?? 0;
    if (count === 0) {continue;}
    const perCopy = (type.housingBonus ?? 0) + getHousingUpgradeBonus(type, researched);
    if (perCopy <= 0) {continue;}
    entries.push({ label: `${type.name} (${count})`, value: count * perCopy });
  }

  for (const type of MONUMENTS) {
    const copies = getMonumentCompleted(state, type.id);
    if (copies === 0) {continue;}
    entries.push({ label: `${type.name} (${copies})`, value: copies * MONUMENT_HOUSING });
  }

  return entries;
}

/** The people the city center, huts, and any other housing can hold. */
export function getPopulationCapacityState(state: WorldState): number {
  return getHousingBreakdownState(state).reduce((sum, e) => sum + e.value, 0);
}

/**
 * The maximum amount of a resource the storage structures can hold.
 *
 * Gold is uncapped. Tech-gated resources return 0 until unlocked.
 * Each ceramist employed makes sheds 5% more spacious.
 * Each librarian adds 100 research storage.
 */
export function getMaxStorageState(
  state: WorldState,
  resource: CappedResource,
): number {
  // The ceramist multiplier applies only to sheds (ceramists make sheds
  // more spacious), not to every building's storage bonus. Computing it
  // once and applying it per-building keeps this function in agreement with
  // `getStorageBreakdownState`, which does the same.
  const ceramistMultiplier = 1 + 0.05 * (state.jobs['ceramist']?.workers ?? 0);

  // Sum per-copy bonuses across all building types for the target resource.
  let buildingBonus = 0;
  for (const type of BUILDING_TYPES) {
    const bonus = type.storageBonus;
    if (!bonus) {continue;}
    const count = state.buildingCounts[type.id] ?? 0;
    if (count === 0) {continue;}
    const mult = type.id === 'shed' ? ceramistMultiplier : 1;
    const b = bonus[resource];
    if (b && b > 0) {
      buildingBonus += count * b * mult;
    }

    // Tech-gated storage upgrades (e.g. shed reinforcement) add their
    // per-copy bonus on top of the base once the tech is researched.
    if (type.storageBonusUpgrades) {
      for (const upgrade of type.storageBonusUpgrades) {
        if (!isTechnologyResearchedState(state, upgrade.requiresTech)) {continue;}
        const ub = upgrade.bonus[resource];
        if (ub && ub > 0) {
          buildingBonus += count * ub * mult;
        }
      }
    }
  }

  // Tech gates for resources that must be unlocked.
  const techGate: Partial<Record<CappedResource, string>> = {
    clay: 'clay_making',
    copper: 'mining',
    tin: 'mining',
    bronze: 'bronze_alloy',
    iron_ore: 'iron_mining',
    iron: 'iron_smelting',
    steel: 'steel_production',
    zinc: 'zinc_supply',
    brass: 'zinc_supply',
    steam_parts: 'steam_parts',
    lime: 'masonry',
    concrete: 'masonry',
    sand: 'glassblowing',
    glass: 'glassblowing',
    plays: 'drama',
    discourse: 'philosophy',
    manuscript: 'manuscript_binding',
    painting: 'painting',
    sculpture: 'sculpture',
    curios: 'artisans',
    oil: 'drill_oil',
    infused_oil: 'aether_infusion',
    infused_steel: 'steel_infuser',
  };
  if (techGate[resource] && !isTechnologyResearchedState(state, techGate[resource]!)) {
    return 0;
  }

  buildingBonus += getMonumentStorageBonus(state, resource);

  const base = state.cityCenter.storage[resource] + getCityVaultAddendState(state, resource);
  // The librarian and philosopher each add research storage per active
  // worker. The librarian's is +100 (from the Library chain); the
  // philosopher's is +250 (from the Academia chain).
  let perJobResearchBonus = 0;
  if (resource === 'research') {
    perJobResearchBonus += (state.jobs['librarian']?.workers ?? 0) * 100;
    perJobResearchBonus += (state.jobs['philosopher']?.workers ?? 0) * 250;
  }

  // Faith Power storage buys apply as a terminal multiplier on the cap.
  const cap = (base + buildingBonus) + perJobResearchBonus;

  return cap * getFaithStorageMultiplierState(state, resource);
}

/**
 * One source of a resource's storage cap. `percent` is set on the entry whose
 * flat `value` comes from a percentage multiplier on the other sources.
 */
export interface StorageBreakdownEntry {
  label: string;
  value: number;
  percent?: number;
}

/**
 * Break down storage capacity by source for a resource.
 *
 * Returns an array of `{ label, value }` pairs, one per source that
 * contributes (city center always first, then each building with a
 * non-zero count).
 */
export function getStorageBreakdownState(
  state: WorldState,
  resource: CappedResource,
): StorageBreakdownEntry[] {
  // Tech gates for resources that must be unlocked.
  const techGate: Partial<Record<CappedResource, string>> = {
    clay: 'clay_making',
    copper: 'mining',
    tin: 'mining',
    bronze: 'bronze_alloy',
    iron_ore: 'iron_mining',
    iron: 'iron_smelting',
    steel: 'steel_production',
    zinc: 'zinc_supply',
    brass: 'zinc_supply',
    steam_parts: 'steam_parts',
    lime: 'masonry',
    concrete: 'masonry',
    sand: 'glassblowing',
    glass: 'glassblowing',
    plays: 'drama',
    discourse: 'philosophy',
    manuscript: 'manuscript_binding',
    painting: 'painting',
    sculpture: 'sculpture',
    curios: 'artisans',
    oil: 'drill_oil',
    infused_oil: 'aether_infusion',
    infused_steel: 'steel_infuser',
  };
  if (techGate[resource] && !isTechnologyResearchedState(state, techGate[resource]!)) {
    return [];
  }

  const entries: StorageBreakdownEntry[] = [];
  entries.push({ label: 'City Center', value: state.cityCenter.storage[resource] });

  const vaultAddend = getCityVaultAddendState(state, resource);
  if (vaultAddend > 0) {
    entries.push({ label: 'City Vault', value: vaultAddend });
  }

  for (const type of BUILDING_TYPES) {
    const bonus = type.storageBonus?.[resource];
    const count = state.buildingCounts[type.id] ?? 0;
    if (count === 0) {continue;}

    const ceramistMultiplier = type.id === 'shed'
      ? 1 + 0.05 * (state.jobs['ceramist']?.workers ?? 0)
      : 1;

    let perCopy = 0;
    if (bonus && bonus > 0) {perCopy += bonus;}

    // Tech-gated storage upgrades stack on top of the base per-copy bonus.
    if (type.storageBonusUpgrades) {
      for (const upgrade of type.storageBonusUpgrades) {
        if (!isTechnologyResearchedState(state, upgrade.requiresTech)) {continue;}
        const ub = upgrade.bonus[resource];
        if (ub && ub > 0) {perCopy += ub;}
      }
    }

    if (perCopy > 0) {
      entries.push({ label: type.name, value: count * perCopy * ceramistMultiplier });
    }
  }

  for (const type of MONUMENTS) {
    const per = type.storageBonus?.[resource] ?? 0;
    const count = getMonumentCompleted(state, type.id);
    if (per > 0 && count > 0) {
      entries.push({ label: type.name, value: count * per });
    }
  }

  // Librarians and philosophers each add per-worker research storage.
  if (resource === 'research') {
    const librarianWorkers = state.jobs['librarian']?.workers ?? 0;
    if (librarianWorkers > 0) {
      entries.push({ label: 'Librarians', value: librarianWorkers * 100 });
    }
    const philosopherWorkers = state.jobs['philosopher']?.workers ?? 0;
    if (philosopherWorkers > 0) {
      entries.push({ label: 'Philosophers', value: philosopherWorkers * 250 });
    }
  }

  // Faith storage buys multiply the whole cap; show their share as a flat
  // line so the entries still sum to `getMaxStorageState`.
  const faithMultiplier = getFaithStorageMultiplierState(state, resource);
  if (faithMultiplier !== 1) {
    const subtotal = entries.reduce((sum, entry) => sum + entry.value, 0);
    entries.push({
      label: 'Faith purchases',
      value: subtotal * (faithMultiplier - 1),
      percent: Math.round((faithMultiplier - 1) * 1000) / 10,
    });
  }

  return entries;
}

/**
 * Whether a market has been built (at least one market building).
 */
export function isMarketBuiltState(state: WorldState): boolean {
  return (state.buildingCounts['market'] ?? 0) > 0;
}

/**
 * Whether a resource has a trade partner: a friendly village that opens it
 * to trade, or a `trade_partner:<resource>` Faith Power purchase. A resource
 * is tradable at market only when the catalog marks it `tradeable` (it is a
 * physical commodity) AND this returns true.
 */
export function hasTradePartnerState(state: WorldState, resource: ResourceEnum): boolean {
  if ((state.prestige.purchases[tradePartnerBuyKey(resource)] ?? 0) > 0) {
    return true;
  }

  for (const village of state.exploration.villages) {
    if (village.status !== 'friendly') {continue;}
    if (getVillageTradeResources(village.id).includes(resource)) {
      return true;
    }
  }

  return false;
}

/**
 * Whether a resource's village gate is open: it has none, its village is
 * friendly, its `revealedByTech` is researched, or the Trade Partner Faith buy
 * guarantees a supply of it.
 */
export function isResourceRevealedByVillageState(state: WorldState, resource: ResourceEnum): boolean {
  const { revealedByVillage, revealedByTech } = RESOURCES[resource] as ResourceEntry;
  if (!revealedByVillage) {return true;}
  if (revealedByTech && isTechnologyResearchedState(state, revealedByTech)) {return true;}
  if ((state.prestige.purchases[tradePartnerBuyKey(resource)] ?? 0) > 0) {return true;}

  return state.exploration.villages.some((v) => v.id === revealedByVillage && v.status === 'friendly');
}

/**
 * The resources tradable at market right now: catalog-tradable AND with a
 * trade partner. This is the authoritative list the market trades and the
 * UI lists; `MARKET_RESOURCES` is the physical-commodity ceiling.
 */
export function getTradableResourcesState(state: WorldState): readonly ResourceEnum[] {
  return MARKET_RESOURCES.filter((r) => hasTradePartnerState(state, r));
}

/** How many Extra Trade Routes Faith buys the player owns. */
export function getExtraTradeRoutesState(state: WorldState): number {
  return state.prestige.purchases[EXTRA_TRADE_ROUTES_BUY_ID] ?? 0;
}

/**
 * The Faith Power cost of the next Extra Trade Routes buy, scaling steeply
 * with the count owned.
 */
export function getExtraTradeRoutesCostState(state: WorldState): number {
  return extraTradeRoutesCost(getExtraTradeRoutesState(state));
}

/**
 * The per-type copy cap the Extra Trade Routes Faith buy grants: one extra
 * Market and one extra Caravanserai per buy, on top of the friendly-village
 * allowance. Used by `getVillageGatedBuildRemaining` and the build gate.
 */
export function getExtraTradeRouteCapState(state: WorldState): number {
  return getExtraTradeRoutesState(state);
}

/**
 * Number of merchants available to trade.
 *
 * Returns 0 until a market has been built.
 */
export function getMerchantCountState(state: WorldState): number {
  const marketCount = state.buildingCounts['market'] ?? 0;
  if (marketCount <= 0) {return 0;}

  const merchantJob = state.jobs['merchant'];

  return merchantJob ? merchantJob.workers : 0;
}

/**
 * Caravanserai that are completed.
 */
export function getCaravanseraiCountState(state: WorldState): number {
  return state.buildingCounts['caravanserai'] ?? 0;
}

/**
 * Total trades per tick the merchants can carry, shared by buys and sells.
 */
export function getMarketTradeCapacityState(state: WorldState): number {
  return getTradeCapacity(
    getMerchantCountState(state),
    getCaravanseraiCountState(state),
  );
}

const ALLOCATION_KEY: Record<MarketAction, 'buys' | 'sells'> = {
  buy: 'buys',
  sell: 'sells',
};

/**
 * Trades in use for `action`.
 *
 * Only allocations on resources that currently have a trade partner count, so
 * a partner lost (a village turning unfriendly) frees its slot immediately.
 */
export function getUsedTradesState(
  state: WorldState,
  action: MarketAction,
): number {
  const allocations = state.market[ALLOCATION_KEY[action]];

  return MARKET_RESOURCES.reduce(
    (sum, resource) => sum + (hasTradePartnerState(state, resource) ? (allocations[resource] ?? 0) : 0),
    0,
  );
}

/**
 * Trades still free. Buys and sells draw on the same positions.
 */
export function getFreeTradesState(state: WorldState): number {
  const used = getUsedTradesState(state, 'buy') + getUsedTradesState(state, 'sell');

  return Math.max(0, getMarketTradeCapacityState(state) - used);
}

/** Whether a simple Faith buy is offered: its required skills and buys are held. */
export function isSimpleFaithBuyOfferedState(state: WorldState, id: SimpleFaithBuyId): boolean {
  const entry = FAITH_BUYS[id];

  return (entry.requiresSkills ?? []).every((skill) => state.prestige.skills.includes(skill))
    && getChooseableSpeciesState(state).length >= (entry.requiresSpecies ?? 0)
    && (entry.requiresBuys ?? []).every((required) => (state.prestige.purchases[required] ?? 0) > 0);
}

/**
 * The species the player can choose for a time travel: the default species,
 * every species with lives in the rebirth pool, and every species a
 * friendly village's DNA adds to it. Village 4's gnome counts the moment
 * the village is friendly, before any time travel is begun.
 */
export function getChooseableSpeciesState(state: WorldState): string[] {
  const ids = new Set<string>([DEFAULT_SPECIES_ID]);

  for (const [speciesId, lives] of Object.entries(state.rebirthPool ?? {})) {
    if (lives > 0) {ids.add(speciesId);}
  }

  for (const village of state.exploration.villages) {
    if (village.status !== 'friendly') {continue;}

    for (const [speciesId, lives] of Object.entries(village.friendlyBoost?.rebirthSpecies ?? {})) {
      if (lives > 0) {ids.add(speciesId);}
    }
  }

  return [...ids];
}

/**
 * The Lineage stats the Faith screen offers: Aether Efficiency needs mana
 * knowledge and Faith Efficiency needs Faith Production Knowledge.
 */
export function getOfferedLineageStatsState(state: WorldState): readonly StatName[] {
  return STAT_NAMES.filter((stat) =>
    (stat !== 'manaSensitivity' || state.prestige.skills.includes('mana_knowledge'))
    && (stat !== 'faithEfficiency' || state.prestige.skills.includes('faith_production_knowledge')));
}

/**
 * The option ids each Faith screen tab offers right now. A tab with an empty
 * list is not shown. The panel and the unseen-option markers both read this,
 * so what is listed and what counts as new never disagree.
 */
export function getFaithTabOptionsState(state: WorldState): Record<FaithTabId, string[]> {
  const purchases = state.prestige.purchases;
  const tradeUnlocked = state.prestige.skills.includes('merchant_expertise');

  return {
    upgrades: [
      ...SIMPLE_FAITH_BUY_IDS.filter((id) =>
        !LINEAGE_TAB_BUY_IDS.includes(id)
        && isSimpleFaithBuyOfferedState(state, id) && !isSimpleFaithBuyMaxed(id, purchases[id] ?? 0)),
      SINGLE_YIELD_OPTION_ID,
    ],
    devotion: DEVOTION_MONUMENT_IDS.map((id) => devotionBuyKey(id)),
    smithing: SMITH_PERKS
      .filter((line) => isSmithPerkOfferedState(state, line.smithJobId)
        && getSmithPerkLevelState(state, line.smithJobId) < SMITH_PERK_MAX_LEVEL)
      .map((line) => smithPerkBuyKey(line.smithJobId)),
    lineage: [
      ...LINEAGE_TAB_BUY_IDS.filter((id) =>
        isSimpleFaithBuyOfferedState(state, id) && !isSimpleFaithBuyMaxed(id, purchases[id] ?? 0)),
      ...getOfferedLineageStatsState(state).map((stat) => lineageOptionId(stat)),
    ],
    vault: CITY_VAULT_ELIGIBLE_RESOURCES.map((resource) => cityVaultBuyKey(resource)),
    trade: tradeUnlocked
      ? [...TRADE_PARTNER_ELIGIBLE_RESOURCES.map((resource) => tradePartnerBuyKey(resource)), EXTRA_TRADE_ROUTES_BUY_ID]
      : [],
  };
}

/** The Faith screen tabs holding at least one option the player has never seen. */
export function getFaithTabsWithNewOptionsState(state: WorldState): FaithTabId[] {
  const seen = new Set(state.prestige.faithSeenOptions ?? []);
  const options = getFaithTabOptionsState(state);

  return FAITH_TAB_IDS.filter((tab) => options[tab].some((id) => !seen.has(id)));
}
