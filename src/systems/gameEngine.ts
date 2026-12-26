import { getBuyPrice, getSellPrice } from '../data/market.js';
import { createInitialRocket, ensureRocketEntries, ROCKET } from '../data/rocket.js';
import { canAffordRocketStepState, canLaunchRocketState, getRocketStageProgressState, getRocketStageStatusState, getRocketStepCostState, hasStorageForRocketStepState, isRocketAvailableState, isRocketBuiltState, getRocketActiveStageId, getRocketStageNumberState, isRocketStageDoneState, isRocketStageUnlockedState } from './rocket.js';
import type { RocketStageStatus } from './rocket.js';
import { COMPACTION_COMPLETE_EPSILON } from '../data/compaction.js';
import { getCompactionCopyCostState, getCompactionRatePerSecond, getCompactionSourceState, getCompactionStatusState, getCompactionTickDraw, isCompactionAvailableState } from './compaction.js';
import type { CompactionStatus } from './compaction.js';
import { getEquipment, getEquipmentInfluenceSpent, COMPACTED_INFLUENCE_EQUIPMENT, COMPACTED_INFLUENCE_PER_COMPACTION, COMPACTION_FAITH_POWER_COST, EQUIPMENT_SKILL_ID, getEquipmentResourceMultiplier, getEquipmentAetherPulseBonus, getEquipmentAetherHalfLifeBonus } from '../data/equipment.js';
import { createInitialState } from '../types/worldState.js';
import type { WorldState, Resource, Stats, Job, PendingRebirth, StoryLogEntry, StorySettings, Settings } from '../types/worldState.js';
import { getBuildingType, getBuildingScaledCost, getBuildingCap, getEffectiveJobBonus, getExtraJobSlots, EXTRA_SLOT_JOB_IDS, BUILDING_TYPES } from '../data/buildings.js';
import { BUILDING_FOR_JOB, BUILDING_JOB_MAP, getAvailableJobIds, JOB_STATS, JOBS, normalizeJobOrder } from '../data/jobs.js';
import { MARKET_RESOURCES } from '../data/market.js';
import type { MarketResource } from '../data/market.js';
import { DEFAULT_SPECIES_ID, NEUTRAL_STATS, SPECIES, STAT_NAMES } from '../data/species.js';
import MarketSystem from './marketSystem.js';
import type { MarketAction, MarketFlow, MarketOrders } from './marketSystem.js';
import ExplorationSystem, { CACHE_CHANCE_PER_TICK } from './explorationSystem.js';
import type { Village } from '../types/worldState.js';
import { GROWTH_INTERVAL_TICKS, MEDICINE_GROWTH_INTERVAL_TICKS, MEDICINE_RESEARCH_MULTIPLIER, getBirthChance } from './population.js';
import { getAverageStats, getJobFactor } from './stats.js';
import { getRebirthStatsPerSpecies, pickBirthSpecies, pickPreservedBirthSpecies, prefillComposition } from './rebirth.js';
import { TICKS_PER_SECOND } from './ticks.js';
import { BOOST_JUMPS, BOOST_SPEEDS, CATCHUP_MAX_MS, MAX_OFFLINE_BANK_MS, getJumpCostMs } from '../data/offlineBoost.js';
import { DEBUG } from '../utils/debug.js';
import { getCalendarDate, SECONDS_PER_DAY } from './calendar.js';
import { rebirthStoryText, SKILL_ENTRY_ID_PREFIX, STORIES } from '../data/story.js';
import { getSkill } from '../data/skills.js';
import { ensureMonumentEntries, getMonumentType, INFLUENCE_HISTORY_DEPTH, INFLUENCE_KEYS, type InfluenceKey, monumentGrantsFaith, MONUMENT_STEPS, MONUMENTS } from '../data/monuments.js';
import { TECHNOLOGIES, getTechnology } from '../data/technologies.js';
import type { TechnologyEntry } from '../data/technologies.js';
import { CAPPED_RESOURCES, type CappedResource, EMPTY_RESOURCE_BASE, isManufacturedCategory, getProductionInfluenceShares, RESOURCES, RESOURCE_DISPLAY_ORDER, type ResourceEnum, type ResourceEntry, type ResourceCategory } from '../data/resources.js';
import { FAITH_BUYS, simpleFaithBuyCost, type SimpleFaithBuyId, cityVaultBuyKey, cityVaultCost, lineageBuyKey, lineageCost, tradePartnerBuyKey, tradePartnerCost, EXTRA_TRADE_ROUTES_BUY_ID, devotionBuyKey, devotionMaxLevel, getSmithPerk, SMITH_PERK_MAX_LEVEL, smithPerkBuyKey, SINGLE_YIELD_MAX_LEVEL, SINGLE_YIELD_RESOURCES, isResourceEverDiscovered, singleYieldBuyKey, TRADE_PARTNER_ELIGIBLE_RESOURCES, CITY_VAULT_FLAT_STORAGE, CITY_VAULT_ELIGIBLE_RESOURCES, LINEAGE_STAT_GAIN, faithPurchaseName, faithPurchaseDescription, isRepeatableFaithPurchase, type FaithPurchase, type FaithTabId } from '../data/faithBuys.js';
import type { StatName } from '../data/species.js';
import { createSeededSource } from './seededRandom.js';
import { getChallenge } from '../data/challenges.js';
import type { ChallengeDef, ChallengeGoal } from '../data/challenges.js';
import { getChallengeResearchTargetState, isResetChallenge, canStartChallengeState, getChallengeCompletionsState, getChallengeMultiplierState, getActiveChallengeState } from './challenges.js';
import { getAetherFloorCost, MANA_FIRST_PULSE_TIME, MANA_HALF_LIFE, MANA_PULSE_BASE, MANA_PULSE_INTERVAL, MANA_PULSE_SPREAD, isAttunementMode, isBoostableDistrict } from '../data/mana.js';
import type { ResearchQueueWarning } from './engineLogic.js';
import type { ShamanAttunement } from '../data/mana.js';
import { GOAL_WEIGHTS, sortByUrgency } from './resourceUrgency.js';
import { clampTooltipDelay } from '../data/settings.js';
import type { Breakpoint, ColorPalette, FontChoice, GridScheme, ResourceViewMode } from '../data/settings.js';
import { getAethericInfluenceBases, getJobShamanBoostState, getManaCapturePerSecond, getTotalManaCapturePerSecond, getAetherCapturePerWorkerState, getAetherFloorScheduleState, getAetherEfficiencyState, getDivinerEfficiencyState, getAetherPullMultiplierState, isAetherJobWorkingState, getShamanBoostState, resolveShamanDistrict } from './manaSystem.js';
import { getJobWarnings } from './jobWarnings.js';
import type { JobWarning } from './jobWarnings.js';
import { REBIRTH_SPRING_DAY_TIME as _REBIRTH_SPRING_DAY_TIME, isFoodStarvedState, canRebirthState as canRebirthFn, isTechnologyResearchedState as isTechnologyResearchedFn, canResearchState as canResearchFn, canAffordResearchState as canAffordResearchFn, getTechLevelState, getTechMaterialCostState, hasRequiredEquipmentState, getTechResearchCostState, getTechQueuePlanState, hasResearchQueueState, hasBuildingQueueState, canQueueBuildingState, getResearchQueueWarningsState, canQueueTechState, getPopulationCapacityState, getHousingBreakdownState, getMaxStorageState, getStorageBreakdownState, type StorageBreakdownEntry, meetsTechReqs, getFaithPowerGainedState, getFaithProductivityMultiplierState, getFaithResearchMultiplierState, getResourceCategory, canAffordFaithBuyState, getWorldInfluenceState, getJobTempleBoostState, isJobTempleBoostedState, getTempleBoostSlotsState, getIdleTempleBoostCountState, hasAnyTempleBoostDevotionState, isJobTempleBoostable, type TempleBoostSlot, getCapInfluenceBonusPerSecond, getCappedInfluenceMultiplier, hasProductionInfluenceState, getWiSlotEffects, type WiSlotEffect, getInfluenceAccrualMultiplierState, hasTradePartnerState, getTradableResourcesState, getExtraTradeRoutesState, getExtraTradeRoutesCostState, getDevotionLevelState, getDevotionCostState, getSmithPerkLevelState, isSmithPerkOfferedState, getFaithTabOptionsState, getFaithTabsWithNewOptionsState, isSimpleFaithBuyOfferedState, getOfferedLineageStatsState, getSmithPerkCostState, getSingleYieldLevelState, getSingleYieldCostState, getExtraTradeRouteCapState, getMonumentCompleted, getMonumentProgress, isMonumentBuilding, isMonumentAvailableState, getMonumentCopyCostState, getMonumentStepCostState, getMonumentMaxTargetState, canAffordMonumentStepState, hasStorageForMonumentStepState, getMonumentJobSlots, hasRequiredSkillsState, isTechHiddenBySkillState, getEnabledBoostTechsState, isJobSteamPoweredState, isJobPoweredByState, isBoostTargetOnState } from './engineLogic.js';

// Re-export so existing consumers (tests, RebirthPanel) keep working
export { _REBIRTH_SPRING_DAY_TIME as REBIRTH_SPRING_DAY_TIME };

export { TICKS_PER_SECOND };

/** Raw material doesn't contribute to production influence as much as staffed jobs */
export const RAW_INFLUENCE_MOD = 3;

/** The rebirth count of the second life: one rebirth done. */
const SECOND_LIFE_REBIRTH_COUNT = 1;

/**
 * Generate a unique id for a story log entry.
 *
 * Uses `crypto.randomUUID` when available (browsers and Node 19+), and
 * falls back to a timestamp + random string otherwise.
 */
const generateStoryId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `story-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

/**
 * One-time story beats (see `data/story.ts`) fire only once *ever*, across
 * all rebirths: the story log survives rebirth, so deduping on a beat's id
 * makes it fire on the first occurrence and never again.
 *
 * `story-astronomy` is pushed by `researchTechnology` the first time
 * astronomy is ever researched. Astronomy grants the geo-knowledge that
 * reveals village-2, so this beat lands in the log before any
 * `story-village-2` beat — the "before" ordering is structural.
 */

/** One named additive contribution to a resource's per-second rate. */
export interface BreakdownEntry {
  /** The source's display name, e.g. "Lumberjack". */
  label: string;
  /** Units per second. Positive for producers, negative for consumers. */
  value: number;
}

/**
 * The recency window for the stall warning, in seconds.
 *
 * A resource is flagged the instant a tick cannot supply it (a producer
 * could not afford its inputs, or a consumer could not afford it as an
 * input). The flag stays up while at least one such tick has occurred
 * within this many seconds, and clears once a full window passes with no
 * shortage. So a single bad tick flashes the warning immediately, and a
 * chronic shortage keeps it lit.
 */
export const STALL_WARNING_SECONDS = 5;

/** Why a resource is flagged as stalled. */
export type StallKind =
  /** A producer could not afford its inputs, so it made none of this. */
  | 'output'
  /** A consumer could not afford this as an input, so it ran short. */
  | 'input'
  /** A producer is blocked by a global gate, not by its own inputs. */
  | 'gate';

/** A resource flagged as stalled. */
export interface ProductionStall {
  resource: ResourceEnum;
  /** How long the current stall episode has lasted, in seconds. */
  seconds: number;
  /** Display names of the jobs waiting on inputs. */
  jobs: string[];
  /** Whether the stall is a producer's output, a consumer's input, or a gated job. */
  kind: StallKind;
}

/** A multiplicative boost applied after a resource's producers/consumers. */
export interface MultiplierEntry {
  /** The source's display name, e.g. "Librarian (2)". */
  label: string;
  /** The factor this source multiplies the running total by. */
  value: number;
}

/** The per-source split of a resource's rate. */
export interface ResourceBreakdown {
  producers: BreakdownEntry[];
  consumers: BreakdownEntry[];
  multipliers: MultiplierEntry[];
}

/**
 * How many lives a village starts with.
 *
 * Every rebirth the pool is reset to this many humans; any elves earned
 * from previous villages are carried forward on top.
 */
export const REBIRTH_LIVES = 5;

/**
 * Research overflow converts to scientific influence at this factor: half a
 * unit of influence per unit of overflow research. Several resources
 * co-produce scientific influence, so the overflow path is kept modest.
 *
 * Raw/manufactured overflow uses each resource's `baseFactor`; research has
 * no baseFactor, so a single constant stands in. Used by both the tick
 * accrual (`accrueWorldInfluence`) and the breakdown (`getInfluenceBreakdown`)
 * so they agree.
 */
export const SCIENTIFIC_INFLUENCE_FACTOR = 0.5;

class GameEngine {
  private state: WorldState;
  private intervalId: number | null = null;
  private tickRate: number = 1000 / TICKS_PER_SECOND;
  private tickMultiplier: number = 1;
  /** The offline-boost speed being spent, or null; it overrides `tickMultiplier`. */
  private boostSpeed: number | null = null;
  /** When the clock was stopped; the stopped time accrues to the bank. */
  private stoppedAt: number | null = null;
  /** When the interval last fired. */
  private lastFireAt = 0;
  /** Real time the clock owes the world, kept for ticks that catch it up. */
  private lagMs = 0;
  private marketSystem: MarketSystem;
  private explorationSystem: ExplorationSystem;
  private listeners = new Set<() => void>();
  private buildingInstanceCounter: Record<string, number> = {};
  private loadEpoch = 0;
  private random: () => number;
  /** Source for the birth roll and the newborn's species. */
  private birthRandom: () => number;
  /** Source for explorer cache finds. */
  private discoveryRandom: () => number;
  /** Source for the mana pulse sizes; always drawn from `worldManaSeed`. */
  private manaRandom: () => number;

  /**
   * Stall tracking, kept as a recency window per resource.
   *
   * The warning is immediate: the first tick a resource is short flags it.
   * It stays up while at least one short tick has occurred within the last
   * STALL_WARNING_SECONDS, and clears once a full window passes with no
   * shortage. Each tracked resource holds the tick its current episode
   * began (so the elapsed time reads as the episode length, not the window),
   * the last tick the shortage recurred (the recency anchor), the kind of
   * shortage, and the jobs currently waiting. Cleared whenever the world is
   * replaced.
   */
  private stallSinceTick: Partial<Record<ResourceEnum, number>> = {};
  private stallLastTick: Partial<Record<ResourceEnum, number>> = {};
  private stallKind: Partial<Record<ResourceEnum, StallKind>> = {};
  private stalledJobNames: Partial<Record<ResourceEnum, string[]>> = {};

  /**
   * Whether the bronzesmith produced tools this tick. Set during the job
   * loop at the moment the bronzesmith passes its affordability check
   * (before it consumes its bronze), so the explorer gate and the cache
   * roll can read a tick-level "tools are being made" signal instead of
   * re-checking the stock after the bronzesmith has drained it. Undefined
   * until the bronzesmith is processed (e.g. none is staffed, or the
   * explorer was reordered ahead of it), in which case callers fall back to
   * the live-stock check.
   */
  private bronzeToolsMadeThisTick: boolean | undefined;

  /**
   * Whether the blacksmith produced tools this tick. The iron-era parallel
   * of `bronzeToolsMadeThisTick`: a blacksmith that passes its affordability
   * check (with `iron_machete` researched) also holds the explorer gate
   * open. Undefined until the blacksmith is processed.
   */
  private ironToolsMadeThisTick: boolean | undefined;

  /**
   * Whether the steelsmith produced tools this tick. The steel-era parallel
   * of `ironToolsMadeThisTick`: a steelsmith that passes its affordability
   * check (with `steel_machete` researched) also holds the explorer gate
   * open. Undefined until the steelsmith is processed.
   */
  private steelToolsMadeThisTick: boolean | undefined;

  /**
   * `random` drives the engine's rolls. Births draw from the world's
   * `rebirthSpeciesSeed` (so a seed fixes when and what species are born) and
   * explorer cache finds from its `discoverySeed`, unless a source is
   * injected, in which case the injected source drives both.
   * `options.seededRolls` overrides that default either way.
   */
  constructor(
    initialState?: WorldState,
    random?: () => number,
    options: { seededRolls?: boolean } = {},
  ) {
    const source = random ?? Math.random;
    const seeded = options.seededRolls ?? (random === undefined);
    this.birthRandom = seeded ? createSeededSource(() => this.state, 'rebirthSpeciesSeed') : source;
    this.discoveryRandom = seeded ? createSeededSource(() => this.state, 'discoverySeed') : source;
    this.manaRandom = createSeededSource(() => this.state, 'worldManaSeed');
    this.state = initialState ?? createInitialState();
    this.state.prestige.boostPreferences ??= {};
    this.state.prestige.templeBoostTargets ??= {};
    this.state.equipment ??= {};
    this.state.compaction ??= { completed: 0, progress: 0, building: false };
    this.state.rocket ??= createInitialRocket();
    ensureRocketEntries(this.state.rocket);
    this.state.techLevels ??= {};
    this.state.prestige.faithSeenOptions ??= [];
    this.normalizeResearchMemory();
    ensureMonumentEntries(this.state.monuments);
    this.marketSystem = new MarketSystem(this.state);
    this.explorationSystem = new ExplorationSystem(this.state, this.discoveryRandom);
    this.random = source;

    // The priority order holds every job exactly once, so a world that
    // arrived with a partial order is brought into line.
    this.state.jobOrder = normalizeJobOrder(this.state.jobOrder);

    // Recalculate job capacities from existing completed buildings
    this.recalculateJobCapacities();

    // A world may arrive with more orders than its merchants can carry.
    this.marketSystem.trimAllocationsToMerchants();
  }

  // Recalculate job capacities from completed building counts
  private recalculateJobCapacities(): void {
    this.applyJobTechUpgrades();

    for (const [buildingTypeId, count] of Object.entries(this.state.buildingCounts)) {
      const jobId = BUILDING_JOB_MAP[buildingTypeId];
      if (jobId && this.state.jobs[jobId]) {
        const type = getBuildingType(buildingTypeId);
        // Each building grants +1 to its mapped job, plus any tech-gated
        // jobBonusUpgrades (e.g. a farm supports a second farmer once
        // farm_houses is researched).
        const bonus = type
          ? getEffectiveJobBonus(type, new Set(this.state.researchedTechnologies))
          : 0;
        this.state.jobs[jobId].capacity = count * (1 + bonus);
      }
    }

    // Finished monuments and buildings with extra job slots add capacity on
    // top of the buildings' own.
    this.addMonumentJobSlots();

    // Rebuild instance counter from existing buildings
    for (const instanceKey of Object.keys(this.state.buildings)) {
      const parts = instanceKey.split('-');
      const buildingTypeId = parts.slice(0, -1).join('-');
      const lastPart = parts[parts.length - 1];
      if (!lastPart || !buildingTypeId) {continue;}
      const idx = parseInt(lastPart, 10);
      if (!Number.isNaN(idx)) {
        this.buildingInstanceCounter[buildingTypeId] = Math.max(
          this.buildingInstanceCounter[buildingTypeId] ?? 0,
          idx + 1,
        );
      }
    }
  }

  /**
   * Rebuild the rates of every job with `techUpgrades` from the catalog,
   * applying each upgrade whose tech is researched. Called with the capacity
   * rebuild, so a research, a load and a new world all pick the upgrades up.
   */
  private applyJobTechUpgrades(): void {
    const researched = new Set(this.state.researchedTechnologies);
    for (const catalogJob of Object.values(JOBS)) {
      if (!catalogJob.techUpgrades && !catalogJob.targetConfig) {continue;}
      const job = this.state.jobs[catalogJob.id];
      if (!job) {continue;}
      const production: Resource = { ...EMPTY_RESOURCE_BASE, ...catalogJob.production };
      const consumption: Resource = { ...EMPTY_RESOURCE_BASE, ...catalogJob.consumption };
      for (const upgrade of catalogJob.techUpgrades ?? []) {
        if (!researched.has(upgrade.requiresTech)) {continue;}
        if (upgrade.productionMultiplier !== undefined) {
          for (const key of RESOURCE_DISPLAY_ORDER) {
            production[key] *= upgrade.productionMultiplier;
          }
        }
        for (const [key, amount] of Object.entries(upgrade.consumption ?? {})) {
          consumption[key as ResourceEnum] += amount ?? 0;
        }
      }
      // A configurable booster pays more for each extra target it powers.
      if (catalogJob.targetConfig) {
        const scale = this.getTargetConsumptionMultiplier(catalogJob.id);
        for (const key of RESOURCE_DISPLAY_ORDER) {
          consumption[key] *= scale;
        }
      }
      job.production = production;
      job.consumption = consumption;
    }
  }

  /**
   * Add the job slots finished monuments and buildings with `extraJobSlots`
   * grant. Called after the capacity rebuild from buildings, so it never
   * double-counts: such a job is first reset to its building-derived capacity.
   */
  private addMonumentJobSlots(): void {
    const monumentJobs = new Set<string>(EXTRA_SLOT_JOB_IDS);
    for (const type of MONUMENTS) {
      for (const jobId of Object.keys(type.jobSlots ?? {})) {monumentJobs.add(jobId);}
    }

    for (const jobId of monumentJobs) {
      const job = this.state.jobs[jobId];
      if (!job) {continue;}
      const buildingId = BUILDING_FOR_JOB[jobId];
      const type = buildingId ? getBuildingType(buildingId) : undefined;
      const bonus = type
        ? getEffectiveJobBonus(type, new Set(this.state.researchedTechnologies))
        : 0;
      const buildingCapacity = buildingId
        ? (this.state.buildingCounts[buildingId] ?? 0) * (1 + bonus)
        : 0;
      job.capacity = buildingCapacity
        + getMonumentJobSlots(this.state, jobId)
        + getExtraJobSlots(this.state.buildingCounts, jobId);
    }
  }

  // Subscribe to state changes so the UI can mirror the engine reactively
  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((listener) => listener());
  }

  // Get current game state
  getState(): WorldState {
    this.settleStoppedTime();

    return { ...this.state };
  }

  /**
   * Replace the world with a loaded one.
   *
   * The market system holds a reference to the state object, so it is rebuilt
   * rather than reused. Job capacities and the building instance counter are
   * recalculated from the loaded state, because both are derived values that
   * a save does not carry.
   */
  loadState(state: WorldState): void {
    this.state = state;
    // Time stopped before the load belongs to the world that is gone.
    if (this.stoppedAt !== null) {this.stoppedAt = Date.now();}
    this.state.settings.offlineBank ??= 0;
    this.state.prestige.boostPreferences ??= {};
    this.state.prestige.templeBoostTargets ??= {};
    this.state.equipment ??= {};
    this.state.compaction ??= { completed: 0, progress: 0, building: false };
    this.state.rocket ??= createInitialRocket();
    ensureRocketEntries(this.state.rocket);
    this.state.techLevels ??= {};
    this.state.prestige.faithSeenOptions ??= [];
    this.normalizeResearchMemory();
    ensureMonumentEntries(this.state.monuments);
    this.state.jobOrder = normalizeJobOrder(this.state.jobOrder);
    this.marketSystem = new MarketSystem(this.state);
    this.explorationSystem = new ExplorationSystem(this.state, this.discoveryRandom);

    this.buildingInstanceCounter = {};
    this.recalculateJobCapacities();
    this.marketSystem.trimAllocationsToMerchants();

    // The new world's stalls have not started yet.
    this.stallSinceTick = {};
    this.stallLastTick = {};
    this.stallKind = {};
    this.stalledJobNames = {};

    // The new world's forges have not run yet.
    this.bronzeToolsMadeThisTick = undefined;
    this.ironToolsMadeThisTick = undefined;
    this.steelToolsMadeThisTick = undefined;

    // A load replaces the world, so anything that captured the old one is
    // now stale.
    this.loadEpoch++;

    this.notify();
  }

  /**
   * A counter that changes whenever the world is replaced.
   *
   * A save reads the epoch before it starts writing and compares it
   * afterwards. A change in between means the world was replaced while the
   * save was in flight, so what it wrote belongs to a world that no longer
   * exists.
   */
  getLoadEpoch(): number {
    return this.loadEpoch;
  }

  /**
   * Throw the world away and start a new one.
   *
   * The saved game is left alone, so a player who resets by accident can
   * still load the old world back.
   */
  resetState(): void {
    const next = createInitialState();
    next.settings = this.copySettings();
    this.applyNewLoopDefaultJob(next);
    this.loadState(next);
  }

  /** A deep copy of the player's settings, for carrying onto a new world. */
  private copySettings(): Settings {
    this.settleStoppedTime();
    const { settings } = this.state;

    return {
      ...settings,
      resourceViews: { ...settings.resourceViews },
      shamanAttunement: { ...settings.shamanAttunement },
      story: {
        ...settings.story,
        ...(settings.story.dismissedHints ? { dismissedHints: [...settings.story.dismissedHints] } : {}),
      },
    };
  }

  /** The player's settings. */
  getSettings(): Settings {
    return this.copySettings();
  }

  /** Change the tooltip delay (ms); clamped to the allowed range. */
  setTooltipDelay(milliseconds: number): void {
    this.state.settings.tooltipDelay = clampTooltipDelay(milliseconds);
    this.notify();
  }

  /**
   * Hold the game clock still, or let it run. While a rebirth is pending the
   * clock stays held: no game time passes in the Time Travel view.
   */
  setPaused(paused: boolean): void {
    this.state.settings.paused = paused || this.getPendingRebirth() !== null;
    this.notify();
  }

  /** Choose the resource view a viewport breakpoint uses. */
  setResourceView(breakpoint: Breakpoint, mode: ResourceViewMode): void {
    this.state.settings.resourceViews[breakpoint] = mode;
    this.notify();
  }

  /** Choose the default job a new loop starts with. Ignored for a job that cannot be the default. */
  setNewLoopDefaultJob(jobId: string): boolean {
    if (!this.state.jobs[jobId]?.canDefault) {return false;}
    this.state.settings.newLoopDefaultJob = jobId;
    this.notify();

    return true;
  }

  /**
   * Make a fresh world's default job the one the settings chose, moving the
   * people already in the old default job over to it.
   */
  private applyNewLoopDefaultJob(world: WorldState): void {
    const wanted = world.settings.newLoopDefaultJob;
    const target = world.jobs[wanted];
    if (!target?.canDefault || wanted === world.defaultJob) {return;}

    const from = world.jobs[world.defaultJob];
    world.defaultJob = wanted;
    if (!from) {return;}
    target.workers += from.workers;
    for (const [speciesId, count] of Object.entries(from.species)) {
      target.species[speciesId] = (target.species[speciesId] ?? 0) + count;
    }
    from.workers = 0;
    from.species = {};
  }

  /** Choose how the resource grid colors its cells. */
  setResourceGridScheme(scheme: GridScheme): void {
    this.state.settings.resourceGridScheme = scheme;
    this.notify();
  }

  /** Choose the colors that mean positive and negative. */
  setColorPalette(palette: ColorPalette): void {
    this.state.settings.colorPalette = palette;
    this.notify();
  }

  /** Choose the typeface of the interface. */
  setFont(font: FontChoice): void {
    this.state.settings.font = font;
    this.notify();
  }

  /** Choose whether the game saves just before the tab closes. */
  setSaveOnExit(saveOnExit: boolean): void {
    this.state.settings.saveOnExit = saveOnExit;
    this.notify();
  }

  // Start the game loop
  start(): void {
    if (this.intervalId !== null) {return;}

    this.settleStoppedTime();
    this.stoppedAt = null;
    this.lastFireAt = Date.now();
    this.lagMs = 0;
    this.intervalId = window.setInterval(() => this.fire(), this.tickRate);
  }

  // Stop the game loop
  stop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.boostSpeed = null;
      this.stoppedAt = Date.now();
    }
  }

  /**
   * One interval of the loop. A boost spends the bank on extra ticks. At
   * normal speed, an interval that fired late runs the ticks it missed, up to
   * `CATCHUP_MAX_MS`; the part of a gap beyond that goes to the bank.
   */
  private fire(): void {
    const now = Date.now();
    const elapsed = now - this.lastFireAt;
    this.lastFireAt = now;

    if (this.boostSpeed !== null) {
      this.runBoostTicks(this.boostSpeed);

      return;
    }

    if (this.tickMultiplier !== 1) {
      this.runTicks(this.tickMultiplier);

      return;
    }

    let owed = this.lagMs + elapsed - this.tickRate;
    if (owed > CATCHUP_MAX_MS) {
      this.grantOfflineTime(owed - CATCHUP_MAX_MS);
      owed = CATCHUP_MAX_MS;
    }
    const extra = Math.max(0, Math.floor(owed / this.tickRate));
    this.lagMs = owed - extra * this.tickRate;
    this.runTicks(1 + extra);
  }

  /** Move bank time stopped since the last settle into the bank. */
  private settleStoppedTime(): void {
    if (this.stoppedAt === null) {return;}

    const now = Date.now();
    this.addToBank(now - this.stoppedAt);
    this.stoppedAt = now;
  }

  private addToBank(ms: number): void {
    if (!Number.isFinite(ms) || ms <= 0) {return;}

    const settings = this.state.settings;
    settings.offlineBank = Math.min(MAX_OFFLINE_BANK_MS, settings.offlineBank + ms);
  }

  /** Add real time to the offline bank, up to the cap. */
  grantOfflineTime(ms: number): void {
    this.addToBank(ms);
    this.notify();
  }

  /** The banked offline boost in milliseconds, with paused time counted. */
  getOfflineBank(): number {
    this.settleStoppedTime();

    return this.state.settings.offlineBank;
  }

  /** The boost speed being spent, or null. */
  getBoostSpeed(): number | null {
    return this.boostSpeed;
  }

  /** Spend the bank at a boost speed (one of `BOOST_SPEEDS`), or stop with null. */
  setBoostSpeed(speed: number | null): void {
    if (speed !== null && !BOOST_SPEEDS.some((option) => option.speed === speed)) {return;}

    this.boostSpeed = speed;
    this.notify();
  }

  /** Run `speed` ticks paid from the bank, and end the boost when it cannot pay. */
  private runBoostTicks(speed: number): void {
    const rate = BOOST_SPEEDS.find((option) => option.speed === speed)!.rate;
    const costPerTick = this.tickRate / rate;
    const ticks = Math.min(speed, Math.floor(this.state.settings.offlineBank / costPerTick));

    this.state.settings.offlineBank -= ticks * costPerTick;
    this.runTicks(ticks);
    if (ticks < speed) {
      this.setBoostSpeed(null);
    }
  }

  /**
   * Jump the world ahead by `minutes` of game time, paid from the bank. It
   * does nothing, and returns false, when the bank cannot pay for all of it
   * or the Time Travel view holds the world.
   */
  jumpAhead(minutes: number): boolean {
    const option = BOOST_JUMPS.find((jump) => jump.minutes === minutes);
    if (!option || this.getPendingRebirth() !== null) {return false;}

    const cost = getJumpCostMs(option.minutes, option.rate);
    if (this.getOfflineBank() < cost) {return false;}

    this.state.settings.offlineBank -= cost;
    this.runTicks(Math.round(option.minutes * 60_000 / this.tickRate));

    return true;
  }

  /**
   * How many ticks each interval fires.
   *
   * This does not change what the engine does per tick; it only changes how
   * many ticks run per second, so the UI can refresh at its own pace while
   * the simulation accelerates.
   */
  setTickMultiplier(multiplier: number): void {
    this.tickMultiplier = multiplier;
  }

  /** The tick multiplier in effect: the boost speed while one is spent. */
  getTickMultiplier(): number {
    return this.boostSpeed ?? this.tickMultiplier;
  }

  // Advance the world by one tick without notifying subscribers.
  private stepTick(): void {
    this.state.tick++;
    this.state.gameTime += this.tickRate / 1000; // Convert ms to seconds

    // Resource generation (jobs, World Influence accrual, exploration) and
    // market trades both touch capped resources; the single clamp afterward
    // settles both. Order matters: the market settles after production so a
    // sell drains from the post-production stock, not the pre-production one,
    // and the clamp lands on the cap rather than cap-minus-trade.
    this.processDecay();
    this.processResourceGeneration();
    this.processMonuments();
    this.processCompaction();
    this.processRocket();
    this.marketSystem.processTrades();
    this.clampResources();

    // Queued research is bought from the settled stock.
    this.processResearchQueue();
    this.processBuildingQueue();

    // Mana runs after production, so a tick's boost reads the pool as the
    // last tick left it, the same state `getTickRates` reads.
    this.processMana();

    // Process population growth
    this.processPopulationGrowth();
  }

  // Main game tick function
  private tick(): void {
    this.stepTick();
    this.notify();
  }

  /**
   * Advance the world by `ticks` ticks without notifying between them.
   *
   * The UI drives the engine one tick at a time through `start()`, which
   * notifies subscribers after every tick. Batching runs the same simulation
   * but pays the notification cost once, so a backlog of ticks (a backgrounded
   * tab, a slow frame) can be caught up in a single pass.
   */
  runTicks(ticks: number): void {
    if (!Number.isFinite(ticks) || ticks <= 0) {return;}

    const count = Math.floor(ticks);
    for (let i = 0; i < count; i++) {
      this.stepTick();
    }

    this.notify();
  }

  /**
   * One tick of the world mana pool: any pulse that has come due adds mana
   * (several in a row when a catch-up crosses more than one), the staffed
   * shamans pull their share, the rest decays, and the boosted district is
   * re-chosen. Pulse sizes come from the seeded generator in order, so a
   * reloaded or caught-up world gets the same pulses.
   */
  private processMana(): void {
    const state = this.state;
    const tickSeconds = this.tickRate / 1000;

    // The epsilon keeps a pulse from slipping a tick when the accumulated
    // game time lands a hair under the interval.
    const pulse = () => {
      state.worldMana += (MANA_PULSE_BASE + getEquipmentAetherPulseBonus(state.equipment)) * (1 - MANA_PULSE_SPREAD + 2 * MANA_PULSE_SPREAD * this.manaRandom());
    };

    // A new world's early first pulse. It is spent at the mark whether or not
    // it fired, so learning the skill later does not bring it back.
    if (!state.firstManaPulseDone && state.gameTime >= MANA_FIRST_PULSE_TIME - 1e-6) {
      state.firstManaPulseDone = true;
      if (this.hasSkill('mana_instinct')) {pulse();}
    }

    while (state.gameTime - state.lastPulseTime >= MANA_PULSE_INTERVAL - 1e-6) {
      state.lastPulseTime += MANA_PULSE_INTERVAL;
      pulse();
    }

    // The aether drawn this tick pays aetheric influence, before the pool
    // shrinks by the same draw.
    for (const amount of this.getAethericInfluencePerTick().values()) {
      state.resources.aetheric_influence += amount;
    }

    state.worldMana -= Math.min(state.worldMana, getTotalManaCapturePerSecond(state) * tickSeconds);
    state.worldMana *= Math.pow(0.5, tickSeconds / (MANA_HALF_LIFE + getEquipmentAetherHalfLifeBonus(state.equipment)));

    state.shamanDistrict = resolveShamanDistrict(state);
  }

  /**
   * The aetheric influence each puller job earns this tick: its base (the
   * aether it actually draws, times `AETHERIC_INFLUENCE_PER_AETHER`) scaled by
   * the influence accrual multiplier, like every other influence source.
   */
  private getAethericInfluencePerTick(): Map<string, number> {
    const accrualMult = getInfluenceAccrualMultiplierState(this.state);
    const tickSeconds = this.tickRate / 1000;

    return new Map(
      [...getAethericInfluenceBases(this.state)].map(([jobId, base]) => [jobId, base * tickSeconds * accrualMult]),
    );
  }

  /** The latent mana in the world pool. */
  getWorldMana(): number {
    return this.state.worldMana;
  }

  /** Mana the staffed shamans pull from the pool each second. */
  getManaCapturePerSecond(): number {
    return getManaCapturePerSecond(this.state);
  }

  /** The district the shamans boost and the production multiplier it gets. */
  getShamanBoost(): { district: ShamanAttunement['fallbackDistrict']; boost: number } {
    return { district: this.state.shamanDistrict, boost: getShamanBoostState(this.state) };
  }

  getShamanAttunement(): ShamanAttunement {
    return { ...this.state.settings.shamanAttunement };
  }

  /**
   * Change the shaman settings. A value the catalog does not know is
   * ignored. The boosted district is re-chosen at once.
   */
  setShamanAttunement(partial: Partial<ShamanAttunement>): void {
    const next = { ...this.state.settings.shamanAttunement };

    if (partial.mode !== undefined && isAttunementMode(partial.mode)) {
      next.mode = partial.mode;
    }
    if (partial.fallbackDistrict !== undefined && isBoostableDistrict(partial.fallbackDistrict)) {
      next.fallbackDistrict = partial.fallbackDistrict;
    }
    // `nextLoopFallbackDistrict` may be set to undefined to clear it, so the
    // key's presence (not just a defined value) drives the write.
    if ('nextLoopFallbackDistrict' in partial) {
      const value = partial.nextLoopFallbackDistrict;
      next.nextLoopFallbackDistrict = value === undefined ? undefined
        : isBoostableDistrict(value) ? value : next.nextLoopFallbackDistrict;
    }

    this.state.settings.shamanAttunement = next;
    this.state.shamanDistrict = resolveShamanDistrict(this.state);
    this.notify();
  }

  /**
   * The share of its stock an unstable resource loses each tick: `1 - 0.5 ^
   * (1 / (halfLifeSeconds × ticksPerSecond))`. Zero for a stable resource.
   */
  private getDecayShare(key: ResourceEnum): number {
    const halfLife = (RESOURCES[key] as ResourceEntry).halfLifeSeconds;
    if (!halfLife) {return 0;}

    return 1 - 0.5 ** (1 / (halfLife * this.ticksPerSecond()));
  }

  /**
   * What an unstable resource loses this tick from a stock: its share, but at
   * least `minDecayPerTick`, and never more than the stock holds.
   */
  private getDecayAmount(key: ResourceEnum, stock: number): number {
    const share = this.getDecayShare(key);
    if (share <= 0 || stock <= 0) {return 0;}

    return Math.min(stock, Math.max(stock * share, (RESOURCES[key] as ResourceEntry).minDecayPerTick ?? 0));
  }

  /**
   * Unstable resources (those with a `halfLifeSeconds`) dissipate. Runs before
   * the tick's production, so fresh output is never decayed the tick it is made.
   */
  private processDecay(): void {
    for (const key of RESOURCE_DISPLAY_ORDER) {
      this.state.resources[key] -= this.getDecayAmount(key, this.state.resources[key]);
    }
  }

  // Process resource generation from jobs
  private processResourceGeneration(): void {
    // The sources sitting at their cap as the tick starts: the capped
    // multiplier and the monuments' cap bonus on co-produced influence read
    // this, the same set the rate path reads from the live stock.
    const atCapAtStart = this.getSourcesAtCap();

    // Active productivity granters drive the tool boost; a granter that
    // cannot afford its consumption is cold and grants nothing.
    const activeGranters = this.getActiveGranters();
    const unlockedTechs = new Set(this.state.researchedTechnologies);

    // The librarian boost multiplies the tick's total research yield (direct
    // job production + natural + chief), so the base it scales is the
    // research accumulated from the start of this tick. Captured here before
    // the job loop runs.
    const researchBeforeTick = this.state.resources.research;

    // Granters that actually worked this tick, recorded as each one passes
    // its affordability check in the loop. The explorer reads this instead
    // of the start-of-tick snapshot so its tool boost reflects whether the
    // bronzesmith made tools this tick (it may have warmed up once the
    // caster produced bronze, after the snapshot was taken).
    const liveActiveGranters = new Map<string, number>();

    // Stall bookkeeping: which resources had no production this tick because
    // their producers could not afford their inputs, and which consumed
    // resources a staffed consumer could not afford.
    const waitingProducers = new Map<ResourceEnum, string[]>();
    const waitingConsumers = new Map<ResourceEnum, string[]>();
    // Producers blocked by a global gate (the explorer gate), not by their
    // own inputs. Routed to its own stall kind so the warning can say why.
    const gatedProducers = new Map<ResourceEnum, string[]>();
    const producedAny = new Set<ResourceEnum>();

    // Per-job net production this tick, for the explorer cache roll and the
    // first-village friendly gift. Only jobs that produced are recorded.
    const perTickRatesByJob = new Map<string, Resource>();
    // Per-explorer-job effective cache-find chance this tick. The chance is
    // the base scaled by the explorer's stat factor and tool boost — the same
    // multipliers that scale its geo-knowledge production — captured here in
    // the job loop where both are already computed, then handed to the cache
    // roll below.
    const cacheChanceByJob = new Map<string, number>();

    // Reset the tick-level forge flags; each is set when its forge is
    // processed below.
    this.bronzeToolsMadeThisTick = undefined;
    this.ironToolsMadeThisTick = undefined;
    this.steelToolsMadeThisTick = undefined;

    // Faith Power productivity buys (Foundation Productivity, Yield,
    // Craftsmanship) apply to raw-material and manufactured production only,
    // never to consumption or metaphysical production (research). The
    // multiplier depends only on the resource's category, so it is computed
    // once per resource here rather than per job per resource.
    const faithProdMult: Partial<Record<string, number>> = {};
    for (const key of RESOURCE_DISPLAY_ORDER) {
      const category = getResourceCategory(key);
      faithProdMult[key] = category ? getFaithProductivityMultiplierState(this.state, category, key) : 1;
    }

    // Per-resource production multipliers: the influence accrual multiplier
    // on influence a job produces directly. Applied to the production term
    // only, never to consumption. (The per-job temple and shaman boosts are
    // applied with each job below.)
    const prodBoostMult = this.getProductionBoostMultipliers();

    // Production and consumption from each job
    for (const job of Object.values(this.state.jobs)) {
      if (job.workers <= 0) {continue;}

      // Explorers do not function unless a tool-forge gate is open. They
      // are blocked by the gate, not by their own inputs (explorers consume
      // nothing), so they are routed to the gate stall kind.
      //
      // The gate follows whether a forge actually made tools this tick,
      // recorded at the moment the forge ran (before it drained its metal).
      // Any forge qualifies: the bronzesmith (bronze_machete), the
      // blacksmith (iron_machete) or the steelsmith (steel_machete). A forge runs earlier than the explorer in
      // the default job order, so by here at least the bronzesmith's flag is
      // settled and a caster that replenished bronze mid-tick opens the gate
      // on the same tick. If the explorer was reordered ahead of both
      // forges, the flags are unset and we fall back to the live-stock check.
      if (job.id === 'explorer') {
        const bronzeGate = this.bronzeToolsMadeThisTick ?? false;
        const ironGate = this.ironToolsMadeThisTick ?? false;
        const steelGate = this.steelToolsMadeThisTick ?? false;
        const gateOpen = bronzeGate || ironGate || steelGate || this.explorationSystem.isExplorerGateOpen();
        if (!gateOpen) {
          const blocked = gatedProducers.get('geo_knowledge') ?? [];
          blocked.push(job.name);
          gatedProducers.set('geo_knowledge', blocked);
          continue;
        }
        // Explorers that consume something (paper, once Professional
        // Explorers is researched) stall like any other job when the stock
        // cannot cover every worker.
        let explorerCanAfford = true;
        for (const key of RESOURCE_DISPLAY_ORDER) {
          if (job.consumption[key] && job.consumption[key] * job.workers > this.state.resources[key]) {
            explorerCanAfford = false;
            const waiting = waitingConsumers.get(key) ?? [];
            waiting.push(job.name);
            waitingConsumers.set(key, waiting);
          }
        }
        if (!explorerCanAfford) {
          const waiting = waitingProducers.get('geo_knowledge') ?? [];
          waiting.push(job.name);
          waitingProducers.set('geo_knowledge', waiting);
          continue;
        }
        // The tool boost follows the bronzesmith's tick-level state: it may
        // have started the tick cold but warmed up once the caster produced
        // bronze, so the start-of-tick snapshot would understate its boost.
        // liveActiveGranters holds granters that actually worked this tick,
        // recorded as each one passed its affordability check above.
        const explorerToolBoost = this.getJobToolBoost(
          job.id,
          liveActiveGranters,
          unlockedTechs,
        );
        const factor = this.getJobFactor(job);
        // The cache-find chance scales with the same stat factor and tool
        // boost as geo-knowledge production, so a better-equipped, better-
        // statted explorer finds caches more often.
        cacheChanceByJob.set(
          job.id,
          CACHE_CHANCE_PER_TICK * factor * explorerToolBoost,
        );
        const jobRates: Resource = { ...EMPTY_RESOURCE_BASE };
        const districtBoost = (getJobShamanBoostState(this.state, job.id) * getJobTempleBoostState(this.state, job.id));
        for (const key of RESOURCE_DISPLAY_ORDER) {
          const delta = (job.production[key] * factor * explorerToolBoost * (faithProdMult[key] ?? 1) * (prodBoostMult[key] ?? 1) * districtBoost - job.consumption[key]) * job.workers;
          this.state.resources[key] += delta;
          jobRates[key] = delta;
          if (job.production[key] > 0) {
            producedAny.add(key);
          }
        }
        perTickRatesByJob.set(job.id, jobRates);
        continue;
      }

      // Check if the job can afford its consumption for all workers.
      // If any consumed resource is insufficient, skip the entire job.
      const factor = this.getJobFactor(job);
      const toolBoost = this.getJobToolBoost(job.id, activeGranters, unlockedTechs);
      const consumptionBoost = this.getJobToolBoost(job.id, activeGranters, unlockedTechs, true);

      // Diviners that cannot capture enough aether do no divining.
      let canAfford = isAetherJobWorkingState(this.state, job.id);
      for (const key of RESOURCE_DISPLAY_ORDER) {
        if (job.consumption[key] && job.consumption[key] * consumptionBoost * job.workers > this.state.resources[key]) {
          canAfford = false;
          // This consumed resource ran short for the job this tick.
          const waiting = waitingConsumers.get(key) ?? [];
          waiting.push(job.name);
          waitingConsumers.set(key, waiting);
        }
      }

      if (!canAfford) {
        // A tool forge is staffed but cold this tick: no tools are made.
        // Record that so the explorer gate does not fall back to a
        // live-stock check that could read the caster's mid-tick metal and
        // wrongly open the gate.
        if (job.id === 'brazier_tender') {
          this.bronzeToolsMadeThisTick = false;
        } else if (job.id === 'blacksmith') {
          this.ironToolsMadeThisTick = false;
        } else if (job.id === 'steelsmith') {
          this.steelToolsMadeThisTick = false;
        }
        // A stalled job also waits on inputs for whatever it produces; a
        // pure consumer produces nothing, so it stalls no output resource.
        for (const key of RESOURCE_DISPLAY_ORDER) {
          if (job.production[key] > 0) {
            const waiting = waitingProducers.get(key) ?? [];
            waiting.push(job.name);
            waitingProducers.set(key, waiting);
          }
        }
        continue;
      }

      const jobRates: Resource = { ...EMPTY_RESOURCE_BASE };
      const districtBoost = (getJobShamanBoostState(this.state, job.id) * getJobTempleBoostState(this.state, job.id));
      // A tool forge making tools this tick is a tick-level signal the
      // explorer gate reads; record it here, at the moment the forge passes
      // its affordability check and before it consumes its metal. Each flag
      // is gated on its machete tech, since only that tech lets the forge's
      // work satisfy the explorer gate.
      if (job.id === 'brazier_tender' && unlockedTechs.has('bronze_machete')) {
        this.bronzeToolsMadeThisTick = true;
      } else if (job.id === 'blacksmith' && unlockedTechs.has('iron_machete')) {
        this.ironToolsMadeThisTick = true;
      } else if (job.id === 'steelsmith' && unlockedTechs.has('steel_machete')) {
        this.steelToolsMadeThisTick = true;
      }
      // Record any productivity granter that worked this tick, so the
      // explorer's tool boost can follow the bronzesmith's tick-level state
      // instead of the start-of-tick snapshot.
      if (JOBS[job.id]?.boosts) {
        liveActiveGranters.set(job.id, job.workers);
      }
      for (const key of RESOURCE_DISPLAY_ORDER) {
        const delta
          = (job.production[key] * factor * toolBoost * (faithProdMult[key] ?? 1) * (prodBoostMult[key] ?? 1) * districtBoost - job.consumption[key] * consumptionBoost) * job.workers;
        this.state.resources[key] += delta;
        jobRates[key] = delta;
        if (job.production[key] > 0) {
          producedAny.add(key);
        }
      }
      perTickRatesByJob.set(job.id, jobRates);
    }

    this.updateStalls(waitingProducers, waitingConsumers, gatedProducers, producedAny);

    // Species-based consumption and research from the whole population.
    let naturalResearch = 0;

    for (const [speciesId, entry] of Object.entries(this.state.species)) {
      if (entry.count <= 0) {continue;}

      const speciesData = SPECIES.find((s) => s.id === speciesId);
      if (!speciesData) {continue;}

      // Every person of this species eats their base consumption per tick.
      this.state.resources.food -= speciesData.foodConsumption * entry.count;

      // Every person of this species produces their base research per tick.
      this.state.resources.research += this.getPersonResearch(speciesData) * entry.count;
      naturalResearch += this.getPersonResearch(speciesData) * entry.count;
    }

    // Natural research is production too: while the population generates
    // research, the resource is not stalled even if a job is waiting.
    if (naturalResearch > 0) {
      producedAny.add('research');
    }

    // Chief job: each chief adds research equal to the total natural population
    // research (not job production like the philosopher's), modified by the
    // chief's stats (wisdom primary, charisma secondary).
    const chiefJob = this.state.jobs['chief'];
    if (chiefJob && chiefJob.workers > 0 && naturalResearch > 0) {
      const chiefStats = this.getJobAverageStats(chiefJob);
      const chiefFactor = getJobFactor({ primary: 'wisdom', secondary: 'charisma' }, chiefStats);
      this.state.resources.research += naturalResearch * chiefJob.workers * chiefFactor;
      producedAny.add('research');
    }

    // Librarians: each active librarian multiplies the tick's total research
    // yield (natural + chief + direct job production like the philosopher's),
    // not just the natural portion. A librarian that cannot afford its paper
    // is inactive (counted out by getActiveGranters), so it grants no boost —
    // though it still provides its +100 research storage, which is independent
    // of paper.
    const researchBoost = this.getResearchBoost(activeGranters);
    if (researchBoost !== 1) {
      // Boost the research added so far this tick (the job loop's direct
      // production plus natural plus chief) by the librarian's factor. The
      // base is already in resources.research; add the scaled excess.
      const tickResearch = this.state.resources.research - researchBeforeTick;
      this.state.resources.research += tickResearch * (researchBoost - 1);
    }
    this.state.researchAcquired += Math.max(0, this.state.resources.research - researchBeforeTick);
    this.completeResearchChallenge();

    // Granting jobs (e.g. the bronzesmith) consume their resource via the
    // normal job loop above, gated on canAfford — no separate deduction here.

    // Influence co-production: a resource carrying the productionInfluence
    // flag (e.g. plays) generates the named influence resource from its
    // realized net production this tick. Reads perTickRatesByJob so a
    // stalled producer grants no influence.
    this.applyProductionInfluence(perTickRatesByJob, atCapAtStart);

    this.updateStalls(waitingProducers, waitingConsumers, gatedProducers, producedAny);

    // World Influence accrual (Pillar D): saturated production and research
    // that overflow their caps become World Influence. A capped resource that
    // was produced this tick and now sits above its cap yields influence from
    // the excess; a resource drained by consumption alone never accrues. The
    // accrual multiplier (from prior births' influence history) scales how
    // fast overflow converts. Runs before the single end-of-tick clamp so the
    // overflow is still measurable as the excess over the cap.
    this.accrueWorldInfluence(producedAny);

    // The explorer gate for the cache roll follows whether a forge made
    // tools this tick (recorded in the job loop), falling back to the
    // live-stock check only if no forge was processed.
    const cacheGateOpen = (this.bronzeToolsMadeThisTick ?? false)
      || (this.ironToolsMadeThisTick ?? false)
      || (this.steelToolsMadeThisTick ?? false)
      || this.explorationSystem.isExplorerGateOpen();
    this.processExploration(perTickRatesByJob, cacheChanceByJob, cacheGateOpen);
  }

  /**
   * Run the exploration, diplomacy, and culture rules for this tick.
   *
   * Runs inside `processResourceGeneration`, after the job loop and the
   * World Influence accrual, and before the market settles and the single
   * end-of-tick clamp. It:
   * - generates cultural influence from this tick's plays production,
   * - discovers villages whose geo-knowledge threshold has been crossed,
   * - promotes discovered villages to friendly (the first promotion grants a
   *   one-time production gift),
   * - rolls a cache find for each functioning explorer job.
   *
   * Cultural influence and the gift/caches touch resources, but no clamp is
   * needed here: the gift/caches may push a capped resource above its cap,
   * and the single end-of-tick clamp in `stepTick` catches that.
   */
  private processExploration(
    perTickRatesByJob: ReadonlyMap<string, Resource>,
    cacheChanceByJob: ReadonlyMap<string, number>,
    explorerGateOpen: boolean,
  ): void {
    // Village discovery and promotion read the settled resource totals.
    const discovered = this.explorationSystem.discoverVillages();
    for (const village of discovered) {
      console.info(`Discovered ${village.name} at ${this.state.resources.geo_knowledge} geo-knowledge.`);

      // The first time each village is *ever* discovered (across all
      // rebirths) is a one-time story beat, deduped against the surviving
      // story log so a later rebirth that re-discovers it stays silent.
      this.fireStoryOnce(village.discoveryStoryId);
    }

    // Discovery grants skills, and befriending grants others. Checked against
    // every village in the matching state, not just the ones that changed this
    // tick, so a save written before skills existed catches up on load.
    for (const village of this.state.exploration.villages) {
      if (village.status !== 'undiscovered' && village.grantsSkill) {
        this.grantSkill(village.grantsSkill);
      }
      if (village.status === 'friendly' && village.friendlyGrantsSkill) {
        this.grantSkill(village.friendlyGrantsSkill);
      }
    }

    const { promoted, gift } = this.explorationSystem.promoteVillages(perTickRatesByJob);
    for (const village of promoted) {
      console.info(`${village.name} is now friendly at ${this.state.resources.cultural_influence} cultural influence.`);
      // A freshly friendly village grants its per-world unlocks (techs,
      // buildings) the same tick it flips. See applyVillageUnlocks.
      this.applyVillageUnlocks(village);
      if (village.friendlyGrantsSkill) {this.grantSkill(village.friendlyGrantsSkill);}
      this.fireStoryOnce(village.friendlyStoryId);
      if (this.state.prestige.rebirthCount === SECOND_LIFE_REBIRTH_COUNT) {
        this.fireStoryOnce(village.secondLifeFriendlyStoryId);
      }
    }

    if (gift) {
      for (const key of RESOURCE_DISPLAY_ORDER) {
        if (gift[key] > 0) {
          this.state.resources[key] += gift[key];
        }
      }
    }

    // Cache finds: each functioning explorer job rolls once per worker.
    const caches = this.explorationSystem.rollCaches(
      ['explorer'],
      perTickRatesByJob,
      cacheChanceByJob,
      explorerGateOpen,
    );
    for (const cache of caches) {
      this.state.resources[cache.resource] += cache.amount;
      if (cache.amount > 0) {
        console.info(`Explorer found a cache of ${cache.amount.toFixed(1)} ${cache.resource}.`);
      }
    }
  }

  /**
   * Fold this tick's job outcomes into the per-resource stall tracking.
   *
   * Three independent signals can flag a resource:
   *
   * - Output stall: some producer was waiting to make it and no staffed
   *   producer made any this tick. A resource another producer still makes
   *   is not output-stalled.
   * - Input stall: some staffed consumer could not afford it this tick.
   * - Gate stall: a producer was blocked by a global gate (the explorer
   *   gate), not by its own inputs.
   *
   * They are tracked separately because a resource can be made and still
   * run short for a consumer (copper is mined yet starves the bronzesmith).
   * A single stall entry per resource holds whichever kind applies; if more
   * than one applies in the same tick, the most actionable wins — gate
   * (a fixable global cause) over input (a shortage) over output (an idle
   * producer).
   *
   * The warning is immediate and lingers: the first short tick in an episode
   * flags the resource, and the flag stays up while at least one short tick
   * has occurred within the last STALL_WARNING_SECONDS. A new episode (after
   * the window has fully cleared) resets the start tick; an ongoing episode
   * that switches kind restarts the start tick at that kind, so the elapsed
   * time reflects the current shortage rather than a cleared one.
   */
  private updateStalls(
    waitingProducers: Map<ResourceEnum, string[]>,
    waitingConsumers: Map<ResourceEnum, string[]>,
    gatedProducers: Map<ResourceEnum, string[]>,
    producedAny: Set<ResourceEnum>,
  ): void {
    const windowTicks = STALL_WARNING_SECONDS * TICKS_PER_SECOND;

    for (const key of RESOURCE_DISPLAY_ORDER) {
      const gated = gatedProducers.get(key);
      const gateShort = gated && gated.length > 0;
      const consumers = waitingConsumers.get(key);
      const inputShort = consumers && consumers.length > 0;
      const producers = waitingProducers.get(key);
      const outputShort = producers && producers.length > 0 && !producedAny.has(key);

      // The kind this tick would flag, if any. Priority is gate > input >
      // output: a global, fixable cause (no bronzesmith tools) is more
      // actionable than a shortage, which is more actionable than an idle
      // producer.
      const kind: StallKind | undefined = gateShort
        ? 'gate'
        : inputShort
          ? 'input'
          : outputShort
            ? 'output'
            : undefined;
      const jobs = gateShort
        ? gated!
        : inputShort
          ? consumers!
          : outputShort
            ? producers!
            : undefined;

      if (kind) {
        // A short tick: refresh the recency anchor. If no episode is live,
        // or the kind changed, start a fresh episode anchored to the tick
        // before this one, so N stalled ticks read as N / TICKS_PER_SECOND.
        if (this.stallKind[key] !== kind) {
          this.stallSinceTick[key] = this.state.tick - 1;
          this.stallKind[key] = kind;
        }
        this.stallLastTick[key] = this.state.tick;
        this.stalledJobNames[key] = jobs!;
        continue;
      }

      // No shortage this tick. Keep a live episode up while the last short
      // tick is still within the window; drop it once the window expires.
      const last = this.stallLastTick[key];
      if (last !== undefined && this.state.tick - last < windowTicks) {
        continue;
      }

      delete this.stallSinceTick[key];
      delete this.stallLastTick[key];
      delete this.stallKind[key];
      delete this.stalledJobNames[key];
    }
  }

  /**
   * The resources that are stalled — as a producer's output or a consumer's
   * input — and how long the current episode has lasted, in seconds.
   *
   * Derived from the stall start tick, so the elapsed time advances with
   * the world's clock rather than a wall-clock timer that would keep
   * counting while the game is paused.
   */
  getProductionStalls(): ProductionStall[] {
    return (Object.keys(this.stallSinceTick) as ResourceEnum[]).map((resource) => ({
      resource,
      seconds: (this.state.tick - this.stallSinceTick[resource]!) / TICKS_PER_SECOND,
      jobs: this.stalledJobNames[resource] ?? [],
      kind: this.stallKind[resource] ?? 'output',
    }));
  }

  /**
   * The stats of the creatures working a job, averaged over its workers.
   *
   * A job staffed by one elf and one human has the average of the two.
   */
  private getJobAverageStats(job: Job): Stats {
    return getAverageStats(job.species, (speciesId) =>
      this.state.species[speciesId]?.stats ?? NEUTRAL_STATS);
  }

  /**
   * The factor the people working a job give to its production.
   *
   * The primary stat counts fully and the secondary stat counts half, and
   * the two multiply. A stat of 100 is the average and changes nothing.
   */
  private getJobFactor(job: Job): number {
    const jobStats = JOB_STATS[job.id];

    if (!jobStats) {
      return 1;
    }

    return getJobFactor(jobStats, this.getJobAverageStats(job));
  }

  /**
   * The productivity boost applied to a job this tick.
   *
   * Every job whose catalog entry has a `boosts` field is a "granter": while
   * it has active workers (workers that can afford its consumption), it
   * boosts each job its `byTech` lists, for each of those techs the player
   * has researched.
   *
   * Boosts stack in two layers:
   *  - Within one granter, the contributions of its workers and matching
   *    techs sum additively: two bronzesmiths each at perWorker 0.10 give
   *    `1 + 2×0.10 = 1.20`. A granter whose smith perk is at level 1 or
   *    more compounds instead: each worker multiplies by its rate, so two
   *    such bronzesmiths give `1.10 × 1.10 = 1.21`, and each matching tech
   *    multiplies in the same way.
   *  - Across granters, the per-granter factors multiply: one bronzesmith
   *    (1.10) and one blacksmith (1.10) give `1.10 × 1.10 = 1.21`, so iron
   *    tools compound on bronze tools rather than merely adding to them.
   *
   * A granter whose workers cannot pay for their consumption this tick
   * contributes nothing: its workers are inactive, so no boost is granted
   * (and, via the normal job loop, nothing is consumed). This is the same
   * canAfford rule every consuming job follows.
   *
   * With `configurableOnly`, only the configurable boosters (the steam
   * engineer) count, and their `consumptiveBoost` rates replace the output
   * rates: that is the multiplier a boosted job's consumption scales by.
   * Other boosts raise output alone.
   */
  private getJobToolBoost(
    jobId: string,
    activeGranters: ReadonlyMap<string, number>,
    unlockedTechs: ReadonlySet<string>,
    configurableOnly = false,
  ): number {
    let multiplier = 1;

    for (const [granterId, activeWorkers] of activeGranters) {
      if (activeWorkers <= 0) {continue;}

      // The consumption multiplier counts only the configurable boosters, and
      // reads their own per-target consumption rates.
      const byTech = configurableOnly
        ? JOBS[granterId]?.consumptiveBoost?.byTech
        : JOBS[granterId]?.boosts?.byTech;
      if (!byTech) {continue;}
      if (configurableOnly && !JOBS[granterId]?.targetConfig) {continue;}

      const perWorker = this.getGranterPerWorker(granterId);
      const compounding = getSmithPerkLevelState(this.state, granterId) >= 1;
      // A configurable granter only boosts the targets it is set to power.
      const enabledTechs = JOBS[granterId]?.targetConfig ? this.getEnabledBoostTechs(granterId) : null;
      // Sum this granter's matching-tech contributions (additive within the
      // granter), then fold the total into the running product. A
      // compounding granter multiplies each contribution in directly.
      let granterBoost = 0;
      for (const [tech, targets] of Object.entries(byTech)) {
        if (!unlockedTechs.has(tech)) {continue;}
        if (enabledTechs && !enabledTechs.has(tech)) {continue;}

        let rate: number | undefined;
        if (Array.isArray(targets)) {
          rate = targets.includes(jobId) ? perWorker : undefined;
        } else {
          rate = targets[jobId];
        }
        if (rate === undefined) {continue;}

        if (compounding) {
          multiplier *= (1 + rate) ** activeWorkers;
        } else {
          granterBoost += activeWorkers * rate;
        }
      }

      if (granterBoost > 0) {
        multiplier *= 1 + granterBoost;
      }
    }

    // A job whose yield follows its own aether capture (the infuser) is
    // scaled by how well it is working.
    if (!configurableOnly && JOBS[jobId]?.aetherScaled) {
      multiplier *= getAetherEfficiencyState(this.state, jobId);
    }

    // A job whose yield follows the aether each worker captures (the
    // crystallizer) makes that much in proportion, with no minimum.
    if (!configurableOnly && JOBS[jobId]?.aetherProportional) {
      multiplier *= getAetherCapturePerWorkerState(this.state, jobId);
    }

    // A job that needs its boosters (the oil driller) does nothing unless
    // every one is active and powering it, and a powering diviner scales its
    // output by how well the diviners work.
    const poweredBy = configurableOnly ? undefined : JOBS[jobId]?.poweredBy;
    if (poweredBy) {
      for (const boosterId of poweredBy) {
        if ((activeGranters.get(boosterId) ?? 0) <= 0 || !isJobPoweredByState(this.state, boosterId, jobId)) {
          return 0;
        }
      }
      if (poweredBy.includes('diviner')) {
        multiplier *= getDivinerEfficiencyState(this.state);
      }
    }

    return multiplier;
  }

  /**
   * What one worker of a `byTech` granter adds to a target it lists as a plain
   * job id. Normally the catalog `perWorker`; a granter with a
   * `worldInfluenceCoef` follows the current World Influence instead:
   * `coef × log10(World Influence)`, 0 below 1.
   */
  private getGranterPerWorker(granterId: string): number {
    const boosts = JOBS[granterId]?.boosts;
    if (boosts?.worldInfluenceCoef === undefined) {return boosts?.perWorker ?? 0;}

    return boosts.worldInfluenceCoef * Math.max(0, Math.log10(Math.max(1, getWorldInfluenceState(this.state))));
  }

  /**
   * The rate multiplier a resource receives this tick from resource-boosting
   * granters (jobs whose catalog entry has `boosts.resource`).
   *
   * Each active granter adds `perWorker × activeWorkers` to the multiplier,
   * so the result is `1 + sum` and is meant to multiply the resource's
   * accumulated rate. The same canAfford gate applies: a granter that cannot
   * pay for its consumption grants nothing this tick.
   */
  private getResourceBoost(
    resource: ResourceEnum,
    activeGranters: ReadonlyMap<string, number>,
  ): number {
    let boost = 0;

    for (const [granterId, activeWorkers] of activeGranters) {
      if (activeWorkers <= 0) {continue;}

      const config = JOBS[granterId]?.boosts;
      if (!config?.resource || config.resource !== resource) {continue;}

      boost += activeWorkers * config.perWorker;
    }

    return 1 + boost;
  }

  /**
   * The whole research multiplier this tick: the librarians' boost times the
   * Insight Faith buy. Both scale the tick's total research yield.
   */
  private getResearchBoost(activeGranters: ReadonlyMap<string, number>): number {
    return this.getResourceBoost('research', activeGranters) * getFaithResearchMultiplierState(this.state);
  }

  /**
   * The active worker count of every productivity-granting job this tick.
   *
   * A job is a granter when its catalog entry carries a `boosts` field. Its
   * workers count as active only when the stock covers the full consumption
   * of all of them — the same canAfford test the job loop applies. A granter
   * that cannot pay grants no boost and consumes nothing this tick.
   *
   * Read dynamically from the catalog, so a new granting job needs no engine
   * change: add it to `JOBS` with a `boosts` field and it is picked up here.
   */
  private getActiveGranters(): Map<string, number> {
    const granters = new Map<string, number>();

    for (const [jobId, job] of Object.entries(this.state.jobs)) {
      if (!JOBS[jobId]?.boosts) {continue;}
      if (job.workers <= 0) {continue;}
      // Diviners boost only while enough aether reaches them.
      if (!isAetherJobWorkingState(this.state, jobId)) {continue;}

      let canAfford = true;
      for (const key of RESOURCE_DISPLAY_ORDER) {
        if (job.consumption[key] && job.consumption[key] * job.workers > this.state.resources[key]) {
          canAfford = false;
          break;
        }
      }
      if (!canAfford) {continue;}

      granters.set(jobId, job.workers);
    }

    return granters;
  }

  /**
   * Influence co-production from the productionInfluence flag.
   *
   * A resource carrying `productionInfluence` (e.g. plays) generates the
   * named influence resource from its realized net production (summed per
   * job, production minus consumption): one unit of influence per baseFactor
   * of the source resource. Read from the
   * catalog, so adding a new influence-producing resource needs no engine
   * change — set the flag in `RESOURCES` and it is picked up here.
   *
   * A stalled producer (one that could not afford its consumption) is absent
   * from `perTickRatesByJob`, so it grants no influence, matching the
   * canAfford gate every producing job follows.
   */
  private applyProductionInfluence(
    perTickRatesByJob: ReadonlyMap<string, Resource>,
    atCap: ReadonlySet<ResourceEnum>,
  ): void {
    const influenceByTarget = this.computeProductionInfluence(perTickRatesByJob, atCap);
    for (const [target, amount] of influenceByTarget) {
      if (amount > 0) {
        this.state.resources[target] += amount;
      }
    }
  }

  /**
   * The per-resource production multipliers the tick, the rate panel and the
   * breakdown share, so they never diverge: any resource in the influence
   * category that a job produces directly takes the influence accrual
   * multiplier, and every resource takes its equipment and challenge reward
   * multipliers. Influence from co-production (`computeProductionInfluence`)
   * and from overflow carries the accrual multiplier in its own derivation,
   * not here. The per-job boosts (temple, shaman) are applied per job.
   */
  private getProductionBoostMultipliers(): Partial<Record<string, number>> {
    const accrualMult = getInfluenceAccrualMultiplierState(this.state);
    const mult: Partial<Record<string, number>> = {};
    for (const key of RESOURCE_DISPLAY_ORDER) {
      const category = getResourceCategory(key);
      mult[key] = (category === 'influence' ? accrualMult : 1)
        * getEquipmentResourceMultiplier(this.state.equipment, key)
        * getChallengeMultiplierState(this.state, category);
    }

    return mult;
  }

  /**
   * The influence each productionInfluence source generates this tick, one
   * entry per (source resource, influence target) pair, scaled by the
   * influence accrual multiplier. A source's output is the sum of its
   * per-job NET rates (production minus consumption), so a resource one job
   * consumes and another produces counts only its surplus. Each target
   * receives its catalog share of the source's amount. With Production
   * Influence owned, capped raw and manufactured resources co-generate
   * production influence too, at the overflow rate. A source in `atCap`
   * (sitting at its storage cap) multiplies its amount by the capped
   * multiplier and adds the monuments' cap bonus. Every influence path
   * (tick, rate, breakdown) reads this one derivation, so they cannot diverge.
   */
  private computeProductionInfluenceEntries(
    perTickRatesByJob: ReadonlyMap<string, Resource>,
    atCap: ReadonlySet<ResourceEnum>,
  ): { source: ResourceEnum; target: ResourceEnum; amount: number }[] {
    const entries: { source: ResourceEnum; target: ResourceEnum; amount: number }[] = [];
    const accrualMult = getInfluenceAccrualMultiplierState(this.state);
    const cappedMult = getCappedInfluenceMultiplier(this.state);

    const coGeneratesProduction = hasProductionInfluenceState(this.state);

    for (const [source, entry] of Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]) {
      let shares = getProductionInfluenceShares(entry);
      let factor = entry.baseFactor;
      if (shares.length === 0 && coGeneratesProduction && entry.capped
        && (entry.category === 'rawMaterial' || isManufacturedCategory(entry.category))) {
        // Production Influence: raw and manufactured production pays
        // production influence as it is produced, at the overflow rate.
        shares = [['production_influence', 1]];
        factor = entry.category === 'rawMaterial' ? entry.baseFactor / RAW_INFLUENCE_MOD : entry.baseFactor;
      }
      if (shares.length === 0) {continue;}

      let produced = 0;
      for (const rates of perTickRatesByJob.values()) {
        produced += rates[source];
      }
      if (produced <= 0) {continue;}

      // A source at its storage cap pays this influence in place of
      // overflow influence, so it takes the capped multiplier and the
      // monuments' cap bonus here.
      const capped = atCap.has(source);
      // Narrowed from string (see ResourceEntry.productionInfluence) — the
      // catalog only ever assigns real resource ids here.
      for (const [target, share] of shares) {
        const base = produced * factor * share;
        const amount = capped
          ? base * cappedMult + this.capBonusPerTick(target as InfluenceKey, this.getMaxStorage(source as CappedResource))
          : base;
        entries.push({ source, target: target as ResourceEnum, amount: amount * accrualMult });
      }
    }

    return entries;
  }

  /**
   * The capped resources whose stock sits at (or above) their storage cap
   * right now. The tick reads it before production, the rate and breakdown
   * paths between ticks, so both see the same set. A resource with no
   * storage yet (cap 0) is not at its cap: an empty store is not a full one.
   */
  private getSourcesAtCap(): Set<ResourceEnum> {
    const atCap = new Set<ResourceEnum>();
    for (const key of CAPPED_RESOURCES) {
      const cap = this.getMaxStorage(key);
      if (cap > 0 && this.state.resources[key] >= cap) {atCap.add(key);}
    }

    return atCap;
  }

  /**
   * The influence delta per target resource: the per-source entries summed.
   * Shared by the tick path (`applyProductionInfluence`) and the rate path
   * (`getTickRates`) so the UI rate agrees with the realized flow.
   */
  private computeProductionInfluence(
    perTickRatesByJob: ReadonlyMap<string, Resource>,
    atCap: ReadonlySet<ResourceEnum>,
  ): Map<ResourceEnum, number> {
    const result = new Map<ResourceEnum, number>();
    for (const { target, amount } of this.computeProductionInfluenceEntries(perTickRatesByJob, atCap)) {
      result.set(target, (result.get(target) ?? 0) + amount);
    }

    return result;
  }

  // Apply the effects of a building that has just been paid for
  private applyBuildingEffects(buildingId: string): void {
    console.info(`Building ${buildingId} built!`);

    // Each building adds its job capacity (1 plus any tech-gated
    // jobBonusUpgrades) to its associated job.
    const jobId = BUILDING_JOB_MAP[buildingId];
    if (jobId && this.state.jobs[jobId]) {
      const type = getBuildingType(buildingId);
      const bonus = type
        ? getEffectiveJobBonus(type, new Set(this.state.researchedTechnologies))
        : 0;
      this.state.jobs[jobId].capacity += 1 + bonus;
      this.balanceWorkers();
    }

    // A building may also grant slots to jobs that belong to other buildings.
    for (const [extraJobId, slots] of Object.entries(getBuildingType(buildingId)?.extraJobSlots ?? {})) {
      const extraJob = this.state.jobs[extraJobId];
      if (!extraJob) {continue;}
      extraJob.capacity += slots;
      this.balanceWorkers();
    }
  }

  /**
   * Roll for a birth.
   *
   * The world rolls once every growth interval. A birth needs somewhere to
   * live, so it only happens when the huts have room.
   */
  private processPopulationGrowth(): void {
    const medicine = this.state.researchedTechnologies.includes('medicine');
    const interval = medicine ? MEDICINE_GROWTH_INTERVAL_TICKS : GROWTH_INTERVAL_TICKS;

    if (this.state.tick % interval !== 0) {
      return;
    }

    if (this.getPopulation() >= this.getPopulationCapacity() || isFoodStarvedState(this.state)) {
      return;
    }

    if (this.birthRandom() >= getBirthChance(this.getPopulation())) {
      return;
    }

    // A new person joins the default job, which is where the unassigned
    // people live. The child's species is drawn weighted by the loop's
    // starting mix, so 1 human, 2 elves and 2 gnomes at the start means a 40%
    // chance of an elf however the roster has drifted since. A species that
    // started with nobody is never drawn. A world with no starting counts
    // (an old save) draws by the current counts instead.
    const defaultJob = this.state.jobs[this.state.defaultJob];
    const counts: Record<string, number> = {};
    const starting: Record<string, number> = {};

    for (const [speciesId, entry] of Object.entries(this.state.species)) {
      counts[speciesId] = entry.count;
      starting[speciesId] = entry.startingCount;
    }

    // Birth Policy: Preserved replaces the roll with the species furthest
    // below its share of the starting people. It draws nothing.
    let birthSpecies: string | undefined;
    if ((this.state.prestige.purchases['birth_policy_preserved'] ?? 0) > 0) {
      birthSpecies = pickPreservedBirthSpecies(counts, starting);
    }
    birthSpecies ??= pickBirthSpecies(starting, this.birthRandom)
      ?? pickBirthSpecies(counts, this.birthRandom);
    if (!birthSpecies) {
      // Fallback: nobody has been counted yet, so use the default.
      if (defaultJob) {
        defaultJob.workers++;
        this.addSpecies(defaultJob, 1, DEFAULT_SPECIES_ID);
      }

      const species = this.state.species[DEFAULT_SPECIES_ID];
      if (species) {
        species.count++;
      }

      this.balanceWorkers();

      this.updatePeakPopulation();

      console.info(`A child (${DEFAULT_SPECIES_ID}) is born. Population is now ${this.getPopulation()}.`);

      return;
    }

    if (defaultJob) {
      defaultJob.workers++;
      this.addSpecies(defaultJob, 1, birthSpecies);
    }

    const species = this.state.species[birthSpecies];
    if (species) {
      species.count++;
    }

    this.balanceWorkers();

    this.updatePeakPopulation();

    console.info(`A child (${birthSpecies}) is born. Population is now ${this.getPopulation()}.`);
  }

  /**
   * The total people alive in the world.
   *
   * Population is derived from the species roster, so it can never drift
   * out of sync with the actual species counts.
   */
  getPopulation(): number {
    let total = 0;
    for (const entry of Object.values(this.state.species)) {
      total += entry.count;
    }

    return total;
  }

  /**
   * Raise the peak-population high-water mark when the population grows.
   *
   * The only path that grows the population is a birth, so this is called
   * right after one. A load sets the peak from the save, so this never has
   * to lower it.
   */
  private updatePeakPopulation(): void {
    const pop = this.getPopulation();
    if (pop > this.state.peakPopulation) {
      this.state.peakPopulation = pop;
    }
  }

  /**
   * The people the huts, the city center, and any tech-gated housing can hold.
   *
   * Every hut counts, because a building is finished the moment it is paid
   * for. The city center provides its own housing from village creation.
   * Buildings add their per-copy `housingBonus`, plus the housing of each
   * researched `housingBonusUpgrades` entry.
   */
  /** Each housing source and the people it holds; sums to the population cap. */
  getHousingBreakdown(): Array<{ label: string; value: number }> {
    return getHousingBreakdownState(this.state);
  }

  /**
   * One person's base research per tick: the species' base, times Medicine's
   * multiplier once researched.
   */
  private getPersonResearch(speciesData: { baseResearch: number }): number {
    return this.state.researchedTechnologies.includes('medicine')
      ? speciesData.baseResearch * MEDICINE_RESEARCH_MULTIPLIER
      : speciesData.baseResearch;
  }

  getPopulationCapacity(): number {
    return getPopulationCapacityState(this.state);
  }

  /**
   * The maximum amount of a resource the storage structures can hold.
   *
   * Gold is uncapped. Wood and stone share the city-center cap; food has
   * its own city-center cap. Research has its own city-center cap.
   * Each building that declares a storageBonus in the catalog adds its
   * per-copy amount to the relevant cap.
   * Clay storage is only revealed once clay making is researched.
   * Each ceramist employed makes sheds 5% more spacious for wood, stone,
   * and clay.
   */
  getMaxStorage(resource: CappedResource): number {
    return getMaxStorageState(this.state, resource);
  }

  /**
   * Break down storage capacity by source for a resource.
   *
   * Returns an array of `{ label, value }` pairs, one per source that
   * contributes (city center always first, then each building with a
   * non-zero count).
   */
  getStorageBreakdown(resource: CappedResource): StorageBreakdownEntry[] {
    return getStorageBreakdownState(this.state, resource);
  }

  /**
   * Banked, unspent Faith Power. A rebirth-type resource: it never resets.
   */
  getFaithPower(): number {
    return this.state.prestige.faithPower;
  }

  /**
   * The current World Influence: a per-world, influence-type resource that
   * resets each rebirth. Only its history snapshots (on the prestige ledger)
   * survive. See `game_design/rebirth.md` (World Influence).
   */
  getWorldInfluence(): number {
    return getWorldInfluenceState(this.state);
  }

  /** Every temple boost slot, with the job it is assigned to. */
  getTempleBoostSlots(): TempleBoostSlot[] {
    return getTempleBoostSlotsState(this.state);
  }

  /** Whether any monument's Devotion is owned to the level that unlocks temple boosts (the Temple Boost column shows). */
  hasAnyTempleBoostDevotion(): boolean {
    return hasAnyTempleBoostDevotionState(this.state);
  }

  /** Whether the job holds a temple boost slot that is in effect. */
  isJobTempleBoosted(jobId: string): boolean {
    return isJobTempleBoostedState(this.state, jobId);
  }

  /** The temple boost on one job's production (1 with none). */
  getJobTempleBoost(jobId: string): number {
    return getJobTempleBoostState(this.state, jobId);
  }

  /** Temple boost slots that are available: assigned to no job, or to a job locked this loop. */
  getUnassignedTempleBoostCount(): number {
    return getIdleTempleBoostCountState(this.state);
  }

  /**
   * Assign a temple boost slot to a job, or unassign it with `null`. A job
   * holds at most one slot: a slot it already held is unassigned. Refused
   * (false) for a slot that does not exist yet or a job that cannot be
   * boosted.
   */
  setTempleBoost(monumentId: string, slot: number, jobId: string | null): boolean {
    const exists = getTempleBoostSlotsState(this.state)
      .some((s) => s.monumentId === monumentId && s.slot === slot);
    if (!exists) {return false;}
    if (jobId !== null && (!this.state.jobs[jobId] || !isJobTempleBoostable(jobId))) {return false;}

    const all = this.state.prestige.templeBoostTargets;
    if (jobId !== null) {
      for (const [id, assigned] of Object.entries(all)) {
        all[id] = assigned.map((target) => (target === jobId ? null : target));
      }
    }
    const targets = [...(all[monumentId] ?? [])];
    while (targets.length <= slot) {targets.push(null);}
    targets[slot] = jobId;
    this.state.prestige.templeBoostTargets = { ...all, [monumentId]: targets };

    return true;
  }

  /**
   * The accrual multiplier that scales how fast overflow becomes new World
   * Influence. x1 for a first-ever rebirth.
   */
  getInfluenceAccrualMultiplier(): number {
    return getInfluenceAccrualMultiplierState(this.state);
  }

  /** Each monument slot's effect, for the monument tooltip. */
  getWiSlotEffects(): WiSlotEffect[] {
    return getWiSlotEffects(this.state);
  }

  /**
   * The rings of prior births' influence snapshots, one per influence type,
   * most-recent first.
   */
  getInfluenceHistory(): Record<string, number[]> {
    return Object.fromEntries(
      Object.entries(this.state.prestige.influenceHistory).map(([key, ring]) => [key, [...ring]]),
    );
  }

  /**
   * Faith Power a rebirth begun from this world would earn: the
   * friendly-village count, gated on the Spring-day-14 entry.
   */
  getFaithPowerGained(): number {
    return getFaithPowerGainedState(this.state);
  }

  /** The Faith screen tabs that offer something, with the option ids each offers. */
  getFaithTabOptions(): Record<FaithTabId, string[]> {
    return getFaithTabOptionsState(this.state);
  }

  /** The Faith screen tabs holding an option the player has never seen. */
  getFaithTabsWithNewOptions(): FaithTabId[] {
    return getFaithTabsWithNewOptionsState(this.state);
  }

  /** Whether a smith perk line is offered (its required skills are known). */
  isSmithPerkOffered(smithJobId: string): boolean {
    return isSmithPerkOfferedState(this.state, smithJobId);
  }

  /** Whether a simple Faith buy is offered at all. */
  isFaithBuyOffered(id: SimpleFaithBuyId): boolean {
    return isSimpleFaithBuyOfferedState(this.state, id);
  }

  /** The Lineage stats the Faith screen offers. */
  getOfferedLineageStats(): readonly StatName[] {
    return getOfferedLineageStatsState(this.state);
  }

  /**
   * Record that the player has viewed a Faith screen tab: every option the
   * tab offers now counts as seen, for every later loop too.
   */
  markFaithTabSeen(tab: FaithTabId): void {
    const seen = this.state.prestige.faithSeenOptions;
    const fresh = this.getFaithTabOptions()[tab].filter((id) => !seen.includes(id));
    if (fresh.length === 0) {return;}
    this.state.prestige.faithSeenOptions = [...seen, ...fresh];
    this.notify();
  }

  /** How many of a simple Faith buy the player owns. */
  getFaithBuyCount(id: SimpleFaithBuyId): number {
    return this.state.prestige.purchases[id] ?? 0;
  }

  /** Whether a simple Faith buy is affordable and not maxed (one-time). */
  canAffordFaithBuy(id: SimpleFaithBuyId): boolean {
    return canAffordFaithBuyState(this.state, id);
  }

  /**
   * Buy a simple Faith upgrade. Deducts the flat cost, records the
   * purchase, and returns true. Returns false if the buy is not affordable
   * or is a one-time buy already owned.
   */
  purchaseFaithBuy(id: SimpleFaithBuyId): boolean {
    const entry = FAITH_BUYS[id];
    if (!entry || !this.canAffordFaithBuy(id)) {
      return false;
    }
    this.state.prestige.faithPower -= simpleFaithBuyCost(id, this.getFaithBuyCount(id));
    this.state.prestige.purchases[id] = (this.state.prestige.purchases[id] ?? 0) + 1;
    if (entry.grantsSkill) {this.grantSkill(entry.grantsSkill);}
    // The queue adds a tab; the shorter labels make room for it.
    if (id === 'building_queue') {this.state.settings.shortTabLabels = true;}
    this.notify();

    return true;
  }

  /** How many City Vault buys the player owns for one resource. */
  getCityVaultCount(resource: CappedResource): number {
    return this.state.prestige.purchases[cityVaultBuyKey(resource)] ?? 0;
  }

  /** The Faith Power cost of the next City Vault buy for one resource. */
  getCityVaultCost(resource: CappedResource): number {
    return cityVaultCost(this.getCityVaultCount(resource));
  }

  /** Whether the next City Vault buy for a resource is affordable. */
  canAffordCityVault(resource: CappedResource): boolean {
    return this.state.prestige.faithPower >= this.getCityVaultCost(resource);
  }

  /**
   * Buy a City Vault: +flat storage to the city center for one resource.
   * The flat addend is derived from the purchase count (see
   * `getCityVaultAddendState`), so it re-applies every world. Returns false
   * if not affordable.
   */
  purchaseCityVault(resource: CappedResource): boolean {
    const cost = this.getCityVaultCost(resource);
    if (this.state.prestige.faithPower < cost) {
      return false;
    }
    this.state.prestige.faithPower -= cost;
    const key = cityVaultBuyKey(resource);
    this.state.prestige.purchases[key] = (this.state.prestige.purchases[key] ?? 0) + 1;
    this.notify();

    return true;
  }

  /** The capped resources a City Vault buy may target. */
  getCityVaultEligibleResources(): readonly CappedResource[] {
    return CITY_VAULT_ELIGIBLE_RESOURCES;
  }

  /** The flat storage one City Vault buy grants (per resource). */
  getCityVaultFlatStorage(): number {
    return CITY_VAULT_FLAT_STORAGE;
  }

  /**
   * Whether `resource` has a trade partner: a friendly village that opens it
   * to trade, or a `trade_partner:<resource>` Faith buy. A resource is
   * tradable at market only when the catalog marks it `tradeable` AND this
   * returns true. See `game_design/market.md` (Trade partners).
   */
  hasTradePartner(resource: ResourceEnum): boolean {
    return hasTradePartnerState(this.state, resource);
  }

  /**
   * The resources tradable at market right now: catalog-tradable AND with a
   * trade partner. The authoritative list the market trades and the UI lists.
   */
  getTradableResources(): readonly ResourceEnum[] {
    return getTradableResourcesState(this.state);
  }

  /** How many Trade Partner buys the player owns for one resource (0 or 1). */
  getTradePartnerCount(resource: ResourceEnum): number {
    return this.state.prestige.purchases[tradePartnerBuyKey(resource)] ?? 0;
  }

  /** The Faith Power cost to guarantee a trade partner for one resource. */
  getTradePartnerCost(resource: ResourceEnum): number {
    return tradePartnerCost(resource);
  }

  /** Whether the Trade Partner buy for one resource is affordable. */
  canAffordTradePartner(resource: ResourceEnum): boolean {
    return this.getTradePartnerCount(resource) === 0
      && this.state.prestige.faithPower >= this.getTradePartnerCost(resource);
  }

  /**
   * Buy a trade partner for one resource: guarantees it is tradable at market
   * without a friendly village. One-time per resource. Returns false if not
   * affordable or already owned.
   */
  purchaseTradePartner(resource: ResourceEnum): boolean {
    if (this.getTradePartnerCount(resource) > 0) {
      return false;
    }
    const cost = this.getTradePartnerCost(resource);
    if (this.state.prestige.faithPower < cost) {
      return false;
    }
    this.state.prestige.faithPower -= cost;
    const key = tradePartnerBuyKey(resource);
    this.state.prestige.purchases[key] = (this.state.prestige.purchases[key] ?? 0) + 1;
    this.notify();

    return true;
  }

  /** The tradable resources a Trade Partner buy may target. */
  getTradePartnerEligibleResources(): readonly ResourceEnum[] {
    return TRADE_PARTNER_ELIGIBLE_RESOURCES;
  }

  /** How many Extra Trade Routes Faith buys the player owns. */
  getExtraTradeRoutesCount(): number {
    return getExtraTradeRoutesState(this.state);
  }

  /** The Faith Power cost of the next Extra Trade Routes buy. */
  getExtraTradeRoutesCost(): number {
    return getExtraTradeRoutesCostState(this.state);
  }

  /** Whether the next Extra Trade Routes buy is affordable. */
  canAffordExtraTradeRoutes(): boolean {
    return this.state.prestige.faithPower >= this.getExtraTradeRoutesCost();
  }

  /**
   * Buy an Extra Trade Route: raises the per-type copy cap of both the
   * Market and the Caravanserai by one apiece. Repeatable, steeply scaling.
   * Returns false if not affordable.
   */
  purchaseExtraTradeRoutes(): boolean {
    const cost = this.getExtraTradeRoutesCost();
    if (this.state.prestige.faithPower < cost) {
      return false;
    }
    this.state.prestige.faithPower -= cost;
    const key = EXTRA_TRADE_ROUTES_BUY_ID;
    this.state.prestige.purchases[key] = (this.state.prestige.purchases[key] ?? 0) + 1;
    this.notify();

    return true;
  }

  /** A monument's Devotion level owned (0 to its top level). */
  getDevotionLevel(monumentId: string): number {
    return getDevotionLevelState(this.state, monumentId);
  }

  /** The Faith Power cost of a monument's next Devotion level (0 when maxed out). */
  getDevotionCost(monumentId: string): number {
    return getDevotionCostState(this.state, monumentId);
  }

  /** Whether a monument's next Devotion level can be bought: it has one, not maxed out, affordable. */
  canAffordDevotion(monumentId: string): boolean {
    return this.getDevotionLevel(monumentId) < devotionMaxLevel(monumentId)
      && this.state.prestige.faithPower >= this.getDevotionCost(monumentId);
  }

  /**
   * Buy a monument's next Devotion level, which gates that monument's
   * production boost (level 1) and cap bonus (level 2). Returns false when
   * the monument has no Devotion, it is maxed out, or it is not affordable.
   */
  purchaseDevotion(monumentId: string): boolean {
    if (!this.canAffordDevotion(monumentId)) {
      return false;
    }
    this.state.prestige.faithPower -= this.getDevotionCost(monumentId);
    const key = devotionBuyKey(monumentId);
    this.state.prestige.purchases[key] = (this.state.prestige.purchases[key] ?? 0) + 1;
    this.notify();

    return true;
  }

  /** A smith perk's level owned (0 to its top level; 0 for a job with no line). */
  getSmithPerkLevel(smithJobId: string): number {
    return getSmithPerkLevelState(this.state, smithJobId);
  }

  /** The Faith Power cost of a smith perk's next level (0 when maxed out). */
  getSmithPerkCost(smithJobId: string): number {
    return getSmithPerkCostState(this.state, smithJobId);
  }

  /** Whether a smith perk's next level can be bought: the line exists, its skill is known, it is not maxed out, and it is affordable. */
  canAffordSmithPerk(smithJobId: string): boolean {
    return isSmithPerkOfferedState(this.state, smithJobId)
      && this.getSmithPerkLevel(smithJobId) < SMITH_PERK_MAX_LEVEL
      && this.state.prestige.faithPower >= this.getSmithPerkCost(smithJobId);
  }

  /**
   * Buy a smith perk's next level. Level 1 makes the smith's tool boost
   * compound per worker; level 2 grants the line's skill, which opens its
   * caster tech. Returns false when the job has no line, its skill is unknown, the line is maxed
   * out, or the level is not affordable.
   */
  purchaseSmithPerk(smithJobId: string): boolean {
    const line = getSmithPerk(smithJobId);
    if (!line || !this.canAffordSmithPerk(smithJobId)) {
      return false;
    }
    this.state.prestige.faithPower -= this.getSmithPerkCost(smithJobId);
    const key = smithPerkBuyKey(smithJobId);
    const level = (this.state.prestige.purchases[key] ?? 0) + 1;
    this.state.prestige.purchases[key] = level;
    if (level >= SMITH_PERK_MAX_LEVEL) {this.grantSkill(line.skillId);}
    this.notify();

    return true;
  }

  /** A raw resource's Single Yield level owned (0 to its top level). */
  getSingleYieldLevel(resource: ResourceEnum): number {
    return getSingleYieldLevelState(this.state, resource);
  }

  /** The Faith Power cost of a resource's next Single Yield level (0 when maxed out). */
  getSingleYieldCost(resource: ResourceEnum): number {
    return getSingleYieldCostState(this.state, resource);
  }

  /** Whether a resource's next Single Yield level can be bought: it is a raw resource, not maxed out, and affordable. */
  canAffordSingleYield(resource: ResourceEnum): boolean {
    return SINGLE_YIELD_RESOURCES.includes(resource)
      && this.getSingleYieldLevel(resource) < SINGLE_YIELD_MAX_LEVEL
      && this.state.prestige.faithPower >= this.getSingleYieldCost(resource);
  }

  /**
   * Buy one Single Yield level for a raw resource (+5% of its production;
   * the last level doubles the boost). Returns false for a non-raw
   * resource, a maxed-out one, or an unaffordable level.
   */
  purchaseSingleYield(resource: ResourceEnum): boolean {
    if (!this.canAffordSingleYield(resource)) {
      return false;
    }
    this.state.prestige.faithPower -= this.getSingleYieldCost(resource);
    const key = singleYieldBuyKey(resource);
    this.state.prestige.purchases[key] = (this.state.prestige.purchases[key] ?? 0) + 1;
    this.notify();

    return true;
  }

  /** The raw resources the avatar has ever discovered, in any loop, in catalog order. */
  getSingleYieldDiscoveredResources(): readonly ResourceEnum[] {
    const discovered = this.state.prestige.discoveredTechnologies;

    return SINGLE_YIELD_RESOURCES.filter((resource) => isResourceEverDiscovered(resource, discovered));
  }

  /** How many Lineage buys the player owns for one species+stat. */
  getLineageCount(speciesId: string, stat: StatName): number {
    return this.state.prestige.purchases[lineageBuyKey(speciesId, stat)] ?? 0;
  }

  /**
   * The Faith Power cost of the next Lineage buy for a species+stat, based
   * on the stat's value after the Lineage gains already purchased
   * (the aether and faith efficiencies are 5x the core stats). Buys apply to the next world,
   * so the cost band tracks the post-purchase stat, not the live one.
   */
  getLineageCost(speciesId: string, stat: StatName): number {
    const base = this.state.species[speciesId]?.stats[stat] ?? 0;
    const owned = this.getLineageCount(speciesId, stat);

    return lineageCost(stat, base + owned * LINEAGE_STAT_GAIN);
  }

  /** Whether the next Lineage buy for a species+stat is affordable. */
  canAffordLineage(speciesId: string, stat: StatName): boolean {
    return this.state.prestige.faithPower >= this.getLineageCost(speciesId, stat);
  }

  /**
   * Buy a Lineage upgrade: records +{@link LINEAGE_STAT_GAIN} to one
   * species+stat on the ledger. The gain is applied to the species in the
   * next world at `confirmRebirth` (buys apply to the next world, per the
   * plan), on top of the rebirth roll. Returns false if not affordable or
   * the species is unknown.
   */
  purchaseLineage(speciesId: string, stat: StatName): boolean {
    if (!this.state.species[speciesId]) {
      return false;
    }
    const cost = this.getLineageCost(speciesId, stat);
    if (this.state.prestige.faithPower < cost) {
      return false;
    }
    this.state.prestige.faithPower -= cost;
    const key = lineageBuyKey(speciesId, stat);
    this.state.prestige.purchases[key] = (this.state.prestige.purchases[key] ?? 0) + 1;
    this.notify();

    return true;
  }

  /** Every Faith purchase made to date, one row per ledger key. */
  getFaithPurchases(): FaithPurchase[] {
    return Object.entries(this.state.prestige.purchases)
      .filter(([, count]) => count > 0)
      .map(([key, count]) => ({
        key,
        name: faithPurchaseName(key),
        count,
        description: faithPurchaseDescription(key, count),
        repeatable: isRepeatableFaithPurchase(key),
      }));
  }

  /** The stat gain a single Lineage buy grants. */
  getLineageStatGain(): number {
    return LINEAGE_STAT_GAIN;
  }

  /**
   * Accrue saturated production/research overflow into the two true accrued
   * influence resources (Pillar D). For each capped resource that was
   * produced this tick and now sits above its cap, the amount the clamp is
   * about to discard becomes influence: `overflow × baseFactor` of
   * `production_influence` for raw/manufactured resources, and
   * `overflow × 0.5` of `scientific_influence` for research. Each is scaled by
   * the capped-resource multiplier (see `getCappedInfluenceMultiplier`), and
   * also adds the monuments' cap bonus (a flat add per second, see
   * `getCapInfluenceBonusPerSecond`). A resource that co-produces its
   * influence (see `computeProductionInfluenceEntries`) pays nothing here. The sum is scaled by the influence
   * accrual multiplier (from prior births' history).
   *
   * World Influence itself is *not* accrued here: it is a derived value, the
   * live sum of cultural + production + scientific influence (see
   * `getWorldInfluenceState`). Runs before `clampResources`, so the overflow
   * is still measurable as the excess over the cap. The influence resources
   * are uncapped, so they are not clamped.
   */
  private accrueWorldInfluence(producedAny: ReadonlySet<ResourceEnum>): void {
    const accrualMult = getInfluenceAccrualMultiplierState(this.state);
    const coGeneratesProduction = hasProductionInfluenceState(this.state);
    let productionGained = 0;
    let scientificGained = 0;

    for (const key of CAPPED_RESOURCES) {
      if (!producedAny.has(key)) {continue;}
      const cap = this.getMaxStorage(key);
      const overflow = this.state.resources[key] - cap;
      if (overflow <= 0) {continue;}

      const entry: ResourceEntry = RESOURCES[key];
      const category = entry.category;
      // Only raw materials, manufactured goods, and research generate
      // influence from overflow. Metaphysical/influence resources do not.
      if (key === 'research') {
        scientificGained += overflow * SCIENTIFIC_INFLUENCE_FACTOR * getCappedInfluenceMultiplier(this.state)
          + this.capBonusPerTick('scientific_influence', cap);
      } else if (entry.productionInfluence) {
        // A resource that co-produces influence (plays → cultural, discourse
        // → cultural + scientific, manuscript → scientific) already pays out
        // at production; its overflow must not also become production
        // influence, or it would be counted twice.
        continue;
      } else if (coGeneratesProduction && (category === 'rawMaterial' || isManufacturedCategory(category))) {
        // With Production Influence owned, raw and manufactured resources
        // co-produce their influence (capped multiplier included), so their
        // overflow pays nothing more.
        continue;
      } else if (category === 'rawMaterial') {
        productionGained += overflow * (entry.baseFactor / RAW_INFLUENCE_MOD) * getCappedInfluenceMultiplier(this.state)
          + this.capBonusPerTick('production_influence', cap);
      } else if (isManufacturedCategory(category)) {
        productionGained += overflow * entry.baseFactor * getCappedInfluenceMultiplier(this.state)
          + this.capBonusPerTick('production_influence', cap);
      }
    }

    if (productionGained > 0) {
      this.state.resources.production_influence += productionGained * accrualMult;
    }
    if (scientificGained > 0) {
      this.state.resources.scientific_influence += scientificGained * accrualMult;
    }
  }

  /**
   * The monuments' cap bonus for one overflowing resource, per tick: the
   * per-second bonus spread over a second of ticks, before the accrual
   * multiplier. See `getCapInfluenceBonusPerSecond`.
   */
  private capBonusPerTick(influenceType: InfluenceKey, cap: number): number {
    return getCapInfluenceBonusPerSecond(this.state, influenceType, cap) / TICKS_PER_SECOND;
  }

  /**
   * Clamp all capped resources to their storage limits.
   *
   * Gold is never capped. Production can overshoot a cap within a tick, so
   * this is called after every production step.
   */
  private clampResources(): void {
    for (const key of CAPPED_RESOURCES) {
      this.state.resources[key] = Math.min(
        this.state.resources[key],
        this.getMaxStorage(key),
      );
    }
  }

  // Build a building
  addBuilding(buildingId: string, cost?: Resource): boolean {
    const buildingType = getBuildingType(buildingId);
    if (!buildingType) {
      return false; // Unknown building type
    }

    const count = this.state.buildingCounts[buildingId] ?? 0;

    // Market and Caravanserai are gated by friendly villages, raised by the
    // Extra Trade Routes Faith buy: each friendly village allows one more of
    // each, and each buy adds one more. A player with zero friendly villages
    // and no buy cannot build either, even with `trading` researched.
    if (this.isVillageGatedBuilding(buildingId)) {
      if (this.getVillageGatedBuildRemaining(buildingId) <= 0) {
        return false;
      }
    }

    // Some buildings have a hard cap on copies, raised by tech (the shed:
    // 10 before bronze reinforcement, 15 after, 20 after iron).
    if (count >= this.getBuildingCap(buildingId)) {
      return false;
    }

    // Use provided cost or calculate scaled cost, including tech-gated
    // cost additions (e.g. sheds cost bronze after bronze reinforcement).
    const buildingCost = cost ?? getBuildingScaledCost(
      buildingType,
      count,
      new Set(this.state.researchedTechnologies),
    );

    // Check if player has enough resources
    // Only the lines the building actually costs count, so a stock that has
    // gone negative (food, when the people outeat the farms) never blocks a
    // building that does not cost it.
    for (const [key, amount] of Object.entries(buildingCost)) {
      if (amount > 0 && (this.state.resources[key as keyof typeof buildingCost] ?? 0) < amount) {
        return false;
      }
    }

    // Deduct resources
    for (const [key, amount] of Object.entries(buildingCost)) {
      this.state.resources[key as keyof typeof this.state.resources] -= amount;
    }

    // Generate a unique instance key for this building
    const instanceIndex = this.buildingInstanceCounter[buildingId] ?? 0;
    this.buildingInstanceCounter[buildingId] = instanceIndex + 1;
    const instanceKey = `${buildingId}-${instanceIndex}`;

    // Add building to state. A building is finished the moment it is paid for.
    this.state.buildings[instanceKey] = {
      id: buildingId,
      name: buildingType.name,
      description: buildingType.description,
      cost: buildingCost,
    };

    this.state.buildingCounts[buildingId] = count + 1;

    // The Observatory is the classical capstone: the first one ever built
    // (across all rebirths) is a one-time story event.
    if (buildingId === 'observatory') {
      this.fireStoryOnce(STORIES.observatoryBuilt.id);
    }

    this.applyBuildingEffects(buildingId);

    this.notify();

    return true;
  }

  /**
   * How many distinct unlocked building types can have at least one more
   * built right now: the cost is affordable and any village gate is open.
   *
   * A building with copies already up still counts while another copy is
   * affordable. Village-gated buildings (market, caravanserai) count only
   * while a friendly village leaves room for one more.
   */
  getBuildableBuildingCount(): number {
    const researched = new Set(this.state.researchedTechnologies);
    let count = 0;

    for (const type of BUILDING_TYPES) {
      if (!this.state.unlockedBuildings.includes(type.id)) {continue;}

      const existing = this.state.buildingCounts[type.id] ?? 0;
      if (this.isVillageGatedBuilding(type.id) && this.getVillageGatedBuildRemaining(type.id) <= 0) {
        continue;
      }
      if (existing >= this.getBuildingCap(type.id)) {
        continue;
      }

      const cost = getBuildingScaledCost(type, existing, researched);
      const affordable = Object.entries(cost).every(
        ([key, amount]) => (amount ?? 0) <= 0 || (this.state.resources[key as keyof Resource] ?? 0) >= (amount ?? 0),
      );
      if (affordable) {count++;}
    }

    return count;
  }

  /** The research queue's warnings (the head tech cannot fit in storage). Derived from the world. */
  getResearchQueueWarnings(): ResearchQueueWarning[] {
    return getResearchQueueWarningsState(this.state);
  }

  /** The active job warnings (see `systems/jobWarnings.ts`), derived from the world on each call. */
  getJobWarnings(): JobWarning[] {
    return getJobWarnings(this.state);
  }

  /**
   * How many lives are sitting in the unlimited, building-less jobs
   * (settler and unemployed), regardless of which is the current default.
   */
  getUnlimitedJobWorkerCount(): number {
    let count = 0;

    for (const job of Object.values(this.state.jobs)) {
      if (JOBS[job.id]?.canDefault) {
        count += job.workers;
      }
    }

    return count;
  }

  /**
   * The research tab's `XX / YY` badge: how many visible, unresearched
   * technologies are researchable right now (prereqs met and affordable),
   * over how many are visible and unresearched.
   *
   * "Visible" matches the Research panel: a tech is visible once all of its
   * prerequisites are researched, so a tech behind an unresearched prereq
   * is not yet on the player's radar.
   */
  getResearchableTechCount(): { researchable: number; visible: number } {
    let researchable = 0;
    let visible = 0;

    for (const tech of Object.values(TECHNOLOGIES) as TechnologyEntry[]) {
      if (tech.grantedOnly) {continue;}
      if (this.isTechnologyResearched(tech.id)) {continue;}
      // Visible = every prerequisite is already researched.
      if (!tech.prereqs.every((prereq) => this.isTechnologyResearched(prereq))) {continue;}
      if (!hasRequiredSkillsState(this.state, tech.requiresSkills)) {continue;}
      if (!hasRequiredEquipmentState(this.state, tech.requiresEquipment)) {continue;}
      if (isTechHiddenBySkillState(this.state, tech)) {continue;}

      visible++;
      if (this.canResearch(tech.id) && this.canAffordResearch(tech.id)) {
        researchable++;
      }
    }

    return { researchable, visible };
  }

  /**
   * Assign workers to a job.
   *
   * The species of the people working the job is tracked alongside the
   * worker count, because a job's production depends on the stats of the
   * creatures working it. A job can be staffed by more than one species.
   *
   * When `speciesId` is omitted, the best available species for the job is
   * picked automatically, and the whole workforce is rebalanced afterwards.
   */
  assignWorkers(jobId: string, count: number, speciesId?: string): boolean {
    const job = this.state.jobs[jobId];
    if (!job) {return false;}

    if (count > 0) {
      const defaultJob = this.state.jobs[this.state.defaultJob];

      // No species specified — pick the best available, then rebalance.
      if (speciesId === undefined) {
        const roomInJob = job.capacity > 0
          ? Math.max(0, job.capacity - job.workers)
          : Infinity;

        if (roomInJob <= 0) {return true;}

        const remaining: Record<string, number> = {};
        for (const [sid, entry] of Object.entries(this.state.species)) {
          remaining[sid] = entry.count - this.getWorking(sid);
        }

        // Species never limit which jobs fill: the best-suited species go
        // first, and the next species make up the rest of the request.
        let toMove = Math.min(roomInJob, count);

        for (const picked of this.sortedSpeciesForJob(job, remaining, this.state)) {
          if (toMove <= 0) {break;}

          const canMove = Math.min(remaining[picked] ?? 0, toMove);
          if (canMove <= 0) {continue;}

          // People not in any job are taken first, then from the default job.
          const unassigned = defaultJob?.species[picked] ?? 0;
          const free = Math.max(
            0,
            (this.state.species[picked]?.count ?? 0) - unassigned - this.getWorking(picked),
          );
          const fromFree = Math.min(canMove, free);
          const fromDefault = canMove - fromFree;

          if (fromDefault > 0 && defaultJob) {
            defaultJob.workers = Math.max(0, defaultJob.workers - fromDefault);
            this.removeSpecies(defaultJob, fromDefault, picked);
          }

          job.workers += canMove;
          this.addSpecies(job, canMove, picked);
          toMove -= canMove;
        }
      } else {
        // Room in job (0 capacity = unlimited)
        const roomInJob = job.capacity > 0
          ? Math.max(0, job.capacity - job.workers)
          : Infinity;

        const unassigned = defaultJob?.species[speciesId] ?? 0;
        const free = Math.max(
          0,
          (this.state.species[speciesId]?.count ?? 0) - unassigned - this.getWorking(speciesId),
        );
        const availableOfSpecies = free + unassigned;

        const canMove = Math.min(availableOfSpecies, roomInJob, count);
        if (canMove <= 0) {return true;}

        const fromFree = Math.min(canMove, free);
        const fromDefault = canMove - fromFree;

        if (fromDefault > 0 && defaultJob) {
          defaultJob.workers = Math.max(0, defaultJob.workers - fromDefault);
          this.removeSpecies(defaultJob, fromDefault, speciesId);
        }

        job.workers += canMove;
        this.addSpecies(job, canMove, speciesId);
      }
    } else {
      const removing = Math.min(job.workers, Math.abs(count));
      job.workers -= removing;

      const leaving = this.takeSpecies(job, removing);

      if (jobId !== this.state.defaultJob) {
        const defaultJob = this.state.jobs[this.state.defaultJob];
        if (defaultJob) {
          defaultJob.workers += removing;

          for (const [id, leavingCount] of Object.entries(leaving)) {
            this.addSpecies(defaultJob, leavingCount, id);
          }
        }
      }
    }

    // Free the market slots held by merchants that are no longer assigned.
    this.marketSystem.trimAllocationsToMerchants();

    // Rebalance species across jobs without changing worker counts.
    this.balanceWorkers();

    this.notify();

    return true;
  }

  /**
   * How many people of a species are working a job.
   *
   * The default job is left out, because the people in it are the ones who
   * are not working anything yet.
   */
  private getWorking(speciesId: string): number {
    let working = 0;

    for (const job of Object.values(this.state.jobs)) {
      if (job.id === this.state.defaultJob) {
        continue;
      }

      working += job.species[speciesId] ?? 0;
    }

    return working;
  }

  /**
   * Record that `count` more people of `speciesId` work a job.
   */
  private addSpecies(job: Job, count: number, speciesId: string): void {
    if (count <= 0) {return;}

    job.species[speciesId] = (job.species[speciesId] ?? 0) + count;
  }

  /**
   * Record that `count` people stop working a job.
   *
   * The people who leave are taken from the largest group first, so a mixed
   * job empties out evenly rather than emptying one species first. The
   * groups are ordered by size and then by name, so the choice does not
   * depend on the order the species were added.
   */
  private takeSpecies(job: Job, count: number): Record<string, number> {
    const leaving: Record<string, number> = {};

    if (count <= 0) {
      return leaving;
    }

    let remaining = count;

    for (const speciesId of this.getSpeciesOrder(job)) {
      if (remaining <= 0) {break;}

      const have = job.species[speciesId] ?? 0;

      if (have <= 0) {continue;}

      const taken = Math.min(have, remaining);

      leaving[speciesId] = taken;
      remaining -= taken;

      if (taken >= have) {
        delete job.species[speciesId];
      } else {
        job.species[speciesId] = have - taken;
      }
    }

    return leaving;
  }

  /**
   * The species working a job, largest group first.
   */
  private getSpeciesOrder(job: Job): string[] {
    return Object.keys(job.species).sort((a, b) => {
      const difference = (job.species[b] ?? 0) - (job.species[a] ?? 0);

      if (difference !== 0) {
        return difference;
      }

      return a.localeCompare(b);
    });
  }

  /**
   * Record that `count` people of `speciesId` stop working a job.
   */
  private removeSpecies(job: Job, count: number, speciesId: string): void {
    if (count <= 0) {return;}

    const have = job.species[speciesId] ?? 0;
    const removed = Math.min(have, count);

    if (removed >= have) {
      delete job.species[speciesId];
    } else {
      job.species[speciesId] = have - removed;
    }
  }

  /**
   * Move a job up or down in the priority order.
   *
   * The order the player sees is the order of the jobs that are available.
   * A job moves one place among those, so a job that is not on screen does
   * not get in the way.
   *
   * @param direction -1 to move the job up, 1 to move it down.
   */
  moveJob(jobId: string, direction: -1 | 1): boolean {
    if (!this.state.jobs[jobId]) {return false;}

    // Defaultable jobs are locked at the bottom and cannot be moved.
    if (JOBS[jobId]?.canDefault) {return false;}

    const visible = getAvailableJobIds(this.state.buildingCounts, this.state.jobOrder);
    const index = visible.indexOf(jobId);

    if (index < 0) {return false;}

    const neighbour = visible[index + direction];

    // The neighbour is a defaultable job — refuse, because the defaultable
    // block is locked at the bottom.
    if (!neighbour || JOBS[neighbour]?.canDefault) {return false;}

    // The two jobs swap places in the full order, so the order stays a
    // permutation of every job.
    const order = this.state.jobOrder;
    const first = order.indexOf(jobId);
    const second = order.indexOf(neighbour);

    if (first < 0 || second < 0) {return false;}

    order[first] = neighbour;
    order[second] = jobId;

    this.balanceWorkers();

    this.notify();

    return true;
  }
  /**
   * Move a job to a given place in the priority order.
   *
   * The place is counted among the jobs the player can see, so a job that is
   * not on screen does not take a spot.
   *
   * @param jobId - The job to move.
   * @param targetIndex - The place to move it to, counted among the visible jobs.
   */
  reorderJob(jobId: string, targetIndex: number): boolean {
    if (!this.state.jobs[jobId]) {return false;}

    const visible = getAvailableJobIds(this.state.buildingCounts, this.state.jobOrder);
    const from = visible.indexOf(jobId);

    if (from < 0) {return false;}

    if (!Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= visible.length) {
      return false;
    }

    if (from === targetIndex) {return false;}

    // The job leaves its place and goes to the new one.
    const nextVisible = [...visible];
    const [moved] = nextVisible.splice(from, 1);

    if (moved === undefined) {return false;}

    nextVisible.splice(targetIndex, 0, moved);

    // The visible jobs keep the places they hold in the full order, so a job
    // that is not on screen stays where it was.
    const order = this.state.jobOrder;
    const slots: number[] = [];

    order.forEach((id, index) => {
      if (visible.includes(id)) {
        slots.push(index);
      }
    });

    nextVisible.forEach((id, index) => {
      const slot = slots[index];

      if (slot !== undefined) {
        order[slot] = id;
      }
    });

    this.balanceWorkers();

    this.notify();

    return true;
  }

  /**
   * True when the player has enough gold to rebirth.
   *
   * A rebirth costs gold, and the gold is spent by throwing the world away,
   * so the world never carries a gold balance across a rebirth.
   */
  canRebirth(): boolean {
    return canRebirthFn(this.state);
  }

  /**
   * The rebirth the player is in the middle of.
   *
   * It is absent while no rebirth is pending. The rolls were made when the
   * rebirth began, so the numbers the player was shown are the numbers the
   * rebirth gives.
   */
  getPendingRebirth(): PendingRebirth | null {
    return this.state.pendingRebirth ?? null;
  }

  /**
   * Start a rebirth.
   *
   * The world is not thrown away yet: the player is shown what the rebirth
   * brings and confirms it. The rolls are made here and kept, so a reload
   * does not roll again.
   *
   * Each species rolls its own stat increases: the rolls of one race do not
   * help another race. The composition of the next village is set to all
   * humans by default, and the player can change it before confirming.
   */
  beginRebirth(): boolean {
    if (!this.canRebirth()) {
      return false;
    }

    if (this.state.pendingRebirth) {
      return false;
    }

    // Each friendly village's `friendlyBoost.rebirthSpecies` adds lives of a
    // species to the pool. Without a friendly village the pool holds only
    // what earlier rebirths banked.
    // The default species fills every village: it always has the full
    // REBIRTH_LIVES, and the other species' lives take places from it.
    const pool: Record<string, number> = {
      ...this.state.rebirthPool,
      [DEFAULT_SPECIES_ID]: REBIRTH_LIVES,
    };

    for (const village of this.state.exploration.villages) {
      if (village.status !== 'friendly') {continue;}

      for (const [speciesId, lives] of Object.entries(village.friendlyBoost?.rebirthSpecies ?? {})) {
        pool[speciesId] = (pool[speciesId] ?? 0) + lives;
      }
    }

    this.state.rebirthPool = pool;

    // If a pooled species is not yet in the world roster, add it now so
    // confirmRebirth can find it as a template.
    for (const [speciesId, lives] of Object.entries(pool)) {
      if (lives <= 0 || this.state.species[speciesId]) {continue;}

      const template = SPECIES.find((s) => s.id === speciesId);

      if (template) {
        this.state.species[speciesId] = {
          id: speciesId,
          name: template.name,
          description: template.description,
          stats: { ...template.baseStats },
          count: 0,
          startingCount: 0,
        };
      }
    }

    // Species already in the roster.
    const speciesIds = new Set(Object.keys(this.state.species));

    // Species from the rebirth pool that are not in the roster yet.
    for (const [speciesId, count] of Object.entries(this.state.rebirthPool ?? {})) {
      if ((count ?? 0) > 0 && !speciesIds.has(speciesId)) {
        speciesIds.add(speciesId);
      }
    }

    const before: PendingRebirth['before'] = {};

    for (const speciesId of speciesIds) {
      const entry = this.state.species[speciesId];

      if (entry) {
        before[speciesId] = { ...entry.stats };
      } else {
        // Not yet in the roster; use the catalog's base stats.
        const template = SPECIES.find((s) => s.id === speciesId);

        if (template) {
          before[speciesId] = { ...template.baseStats };
        }
      }
    }

    const speciesStats: Record<string, Stats> = {};
    const speciesCounts: Record<string, number> = {};

    for (const speciesId of speciesIds) {
      const entry = this.state.species[speciesId];

      if (entry) {
        speciesStats[speciesId] = entry.stats;
        // The lives the village began with do not roll; only the people it
        // bred do.
        speciesCounts[speciesId] = Math.max(0, entry.count - entry.startingCount);
      } else {
        const template = SPECIES.find((s) => s.id === speciesId);

        if (template) {
          speciesStats[speciesId] = { ...template.baseStats };
          speciesCounts[speciesId] = 0;
        }
      }
    }

    const after = getRebirthStatsPerSpecies(speciesStats, speciesCounts, this.random);

    // Default composition: the allocation the last loop started with, kept
    // as far as the pool still offers it. With none remembered, every life is
    // of the default species, minus the lives every other pooled species has
    // earned, taken in catalog order while places remain. The player can
    // change the split before confirming.
    const remembered = this.state.prestige.lastComposition ?? {};
    let composition: Record<string, number> = {};

    if (Object.values(remembered).some((lives) => lives > 0)) {
      composition = prefillComposition(remembered, pool, REBIRTH_LIVES, SPECIES.map((species) => species.id));
    } else {
      let remaining = pool[DEFAULT_SPECIES_ID] ?? REBIRTH_LIVES;

      for (const species of SPECIES) {
        if (species.id === DEFAULT_SPECIES_ID) {continue;}
        const lives = Math.min(pool[species.id] ?? 0, remaining);
        if (lives <= 0) {continue;}
        composition[species.id] = lives;
        remaining -= lives;
      }
      composition[DEFAULT_SPECIES_ID] = remaining;
    }

    this.state.pendingRebirth = {
      before,
      after,
      composition,
      faithPowerGained: this.getFriendlyVillageCount(),
      influenceSnapshot: Object.fromEntries(
        INFLUENCE_KEYS.map((key) => [key, this.state.resources[key]]),
      ),
      equipment: {},
    };

    // Entering the Time Travel view holds the clock. The new loop inherits
    // the pause, so the player starts it paused.
    this.state.settings.paused = true;

    // The Faith Power this rebirth earns is banked now, not at confirm: the
    // rebirth is irreversible, and the player spends it in this very view
    // before confirming. `faithPowerGained` stays on the pending rebirth for
    // the Faith tab's "earned this rebirth" note.
    this.state.prestige.faithPower += this.state.pendingRebirth.faithPowerGained;
    this.state.prestige.faithPowerEarned
      = (this.state.prestige.faithPowerEarned ?? 0) + this.state.pendingRebirth.faithPowerGained;

    // The story compaction (paid in Faith Power just banked) is forced onto
    // the Diviner's Staff. Every compaction this loop finished is further
    // compacted influence, left for the player to spend.
    const storyCompacted = this.compactInfluence();
    this.state.pendingRebirth.compactedInfluence = storyCompacted + this.state.compaction.completed;
    this.state.pendingRebirth.equipment = storyCompacted > 0 ? { [COMPACTED_INFLUENCE_EQUIPMENT]: storyCompacted } : {};

    // A rebirth is functionally done the moment the player enters the
    // rebirth view: the world they are leaving is set aside. Record its
    // story entry now, so the history already reflects the rebirth while
    // the player is choosing their next village. A rebirth is
    // irreversible, so the entry is never rolled back.
    this.recordRebirthBegin();

    this.notify();

    return true;
  }

  /**
   * The story compaction as a rebirth begins; returns how much it made.
   *
   * The automatic one-Faith-Power deduction is a one-time story beat, not
   * the compaction mechanic itself: the first time travel with the Faith
   * Production Knowledge skill and Faith Power to spare spends one Faith
   * Power, makes one compacted influence and fires the story beat. Other
   * time travels make no automatic compaction. The caller forces it onto the
   * Diviner's Staff; the player can move it on the confirm screen.
   */
  private compactInfluence(): number {
    if (this.state.prestige.compactionDone
      || !this.state.prestige.skills.includes(EQUIPMENT_SKILL_ID)
      || this.state.prestige.faithPower < COMPACTION_FAITH_POWER_COST) {
      return 0;
    }

    this.state.prestige.faithPower -= COMPACTION_FAITH_POWER_COST;
    this.state.prestige.compactionDone = true;
    this.fireStoryOnce(STORIES.protoDivinersStaff.id);

    return COMPACTED_INFLUENCE_PER_COMPACTION;
  }

  /**
   * Compacted influence the pending rebirth made that no equipment holds yet.
   * Confirming the rebirth needs this to be zero.
   */
  getUnallocatedCompactedInfluence(): number {
    const pending = this.state.pendingRebirth;

    if (!pending) {return 0;}

    return (pending.compactedInfluence ?? 0) - getEquipmentInfluenceSpent(pending.equipment ?? {});
  }

  /**
   * Set how much compacted influence one equipment holds in the pending
   * rebirth. Rejected for an unknown equipment, a negative or fractional
   * count, or a count that would allocate more than was compacted.
   */
  setEquipmentAllocation(equipmentId: string, count: number): boolean {
    const pending = this.state.pendingRebirth;

    if (!pending || !getEquipment(equipmentId) || !Number.isInteger(count) || count < 0) {
      return false;
    }
    if (count > (getEquipment(equipmentId)?.maxCount ?? Infinity)) {
      return false;
    }
    if (count > 0 && !(getEquipment(equipmentId)?.requiresSkills ?? []).every((skill) => this.hasSkill(skill))) {
      return false;
    }

    const next = { ...(pending.equipment ?? {}), [equipmentId]: count };
    if (getEquipmentInfluenceSpent(next) > (pending.compactedInfluence ?? 0)) {
      return false;
    }

    pending.equipment = next;
    this.notify();

    return true;
  }

  /** The aether the pullers can draw on: the pool plus what is left of the floor. */
  getAetherAvailable(): number {
    return this.state.worldMana + getAetherFloorScheduleState(this.state).current;
  }

  /** The aether floor this loop: purchased, what is left, and when it next steps. */
  getAetherFloorSchedule(): ReturnType<typeof getAetherFloorScheduleState> {
    return getAetherFloorScheduleState(this.state);
  }

  /** The aether crystals this world holds (they carry through time travel). */
  getAetherCrystals(): number {
    return this.state.resources.aether_crystals;
  }

  /**
   * Set the aether floor the pending rebirth leaves in the next world. Rejected
   * for a negative or fractional floor, or one the crystals cannot pay for.
   */
  setAetherFloor(floor: number): boolean {
    const pending = this.state.pendingRebirth;

    if (!pending || !Number.isInteger(floor) || floor < 0) {return false;}
    if (getAetherFloorCost(floor) > this.state.resources.aether_crystals) {return false;}

    pending.aetherFloor = floor;
    this.notify();

    return true;
  }

  /**
   * Apply Faith Power Lineage grants to a fresh world's species stats.
   *
   * Each `lineage:<species>:<stat>` purchase on the (old world's) ledger
   * adds {@link LINEAGE_STAT_GAIN} to that species' carried stat in the new
   * world. A species the new world does not hold is skipped. Called from
   * `confirmRebirth` after the rebirth-roll stats are copied, so the gain
   * stacks on top of the roll.
   */
  private applyLineageGrants(next: WorldState): void {
    for (const [key, count] of Object.entries(this.state.prestige.purchases)) {
      if (!key.startsWith('lineage:') || !count) {
        continue;
      }
      const parts = key.split(':');
      const speciesId = parts[1];
      const stat = parts[2] as StatName | undefined;
      if (!speciesId || !stat) {
        continue;
      }
      const entry = next.species[speciesId];
      if (!entry || !(stat in entry.stats)) {
        continue;
      }
      entry.stats[stat] += count * LINEAGE_STAT_GAIN;
    }
  }

  /**
   * Carry out the pending rebirth.
   *
   * The world is replaced by a new one, built from the player's chosen
   * composition. The pool carries into the new world as the player left it.
   * Jobs are auto-staffed by species quality.
   *
   * With a `challengeId` the loop starts that challenge under the standard
   * challenge reset (`game_design/challenges.md`): the compacted influence
   * need not be allocated, and the new world gets no equipment, no aether
   * floor, no aether crystals and no World Influence history. Skills, Faith
   * Power, Faith buys and the species pool carry as in any time travel. An
   * `infinite` challenge keeps all of those as a normal loop does, so its
   * start needs the compacted influence allocated.
   */
  confirmRebirth(challengeId?: string): boolean {
    const pending = this.state.pendingRebirth;

    if (!pending) {
      return false;
    }

    const startsChallenge = challengeId !== undefined;
    const resets = startsChallenge && isResetChallenge(getChallenge(challengeId));

    if (startsChallenge && !canStartChallengeState(this.state, challengeId)) {
      return false;
    }

    // Every compacted influence must be spent on equipment first, unless the
    // challenge reset drops it.
    if (!resets && this.getUnallocatedCompactedInfluence() > 0) {
      return false;
    }

    const next = createInitialState();

    // The pool persists into the new world as the player left it.
    next.rebirthPool = { ...this.state.rebirthPool };

    // The next world wears what this rebirth compacted; this world's
    // equipment is not preserved.
    next.equipment = resets ? {} : { ...(pending.equipment ?? {}) };

    // The aether crystals carry, less what bought the next world's aether
    // floor. The challenge reset clears both.
    const floor = resets ? 0 : pending.aetherFloor ?? 0;

    next.aetherFloor = floor;
    next.resources.aether_crystals = resets
      ? 0
      : this.state.resources.aether_crystals - getAetherFloorCost(floor);

    // The birth and discovery seeds carry on from where the old world left it.
    next.rebirthSpeciesSeed = this.state.rebirthSpeciesSeed;
    next.discoverySeed = this.state.discoverySeed;

    // The player's preferred job order persists into the new world, and so
    // do their shaman settings. The mana pool starts empty with a fresh seed.
    next.jobOrder = [...this.state.jobOrder];
    next.settings = this.copySettings();
    // A next-loop fallback, when set, overrides the carried fallback so a
    // mid-loop switch (e.g. to Steamworks) does not bleed into the next run.
    const nextLoopFallback = next.settings.shamanAttunement.nextLoopFallbackDistrict;
    if (nextLoopFallback !== undefined) {
      next.settings.shamanAttunement.fallbackDistrict = nextLoopFallback;
    }
    next.shamanDistrict = next.settings.shamanAttunement.fallbackDistrict;

    // Build the new village's population from the chosen composition.
    const comp = pending.composition;

    // Add any species from the composition that are not in the new world
    // yet (e.g. elf), so they have an entry before we assign counts or
    // copy improved stats.
    for (const [speciesId, count] of Object.entries(comp)) {
      if (count > 0 && !next.species[speciesId]) {
        const template = this.state.species[speciesId];

        if (template) {
          next.species[speciesId] = {
            id: speciesId,
            name: template.name,
            description: template.description,
            stats: { ...template.stats },
            count: 0,
            startingCount: 0,
          };
        }
      }
    }

    // The species carry their improved stats into the new world. A species
    // the new world does not know about is skipped, because there is no way
    // to put it in the roster.
    for (const [speciesId, stats] of Object.entries(pending.after)) {
      const entry = next.species[speciesId];

      if (!entry) {
        continue;
      }

      entry.stats = { ...stats };
    }

    // Faith Power Lineage buys apply to the next world on top of the
    // rebirth roll: each `lineage:<species>:<stat>` purchase adds its gain
    // to the species' carried stat. Read from the old world's ledger (the
    // same one copied onto `next.prestige` below). A species absent from
    // the new world is skipped.
    this.applyLineageGrants(next);

    // Set the species counts from the composition, then the population is
    // derived from them.
    // A new world starts with a default village of humans, so every species
    // is cleared first: a species the player left out of the composition
    // (humans included) must not keep the default people.
    let population = 0;

    for (const entry of Object.values(next.species)) {
      const count = Math.max(0, comp[entry.id] ?? 0);

      entry.count = count;
      entry.startingCount = count;
      population += count;
    }

    next.population = population;

    // Staff the jobs by species quality, then load the world. People no job
    // takes go to the default job the player chose for new loops.
    this.applyNewLoopDefaultJob(next);
    this.autoStaffJobs(next);

    if (DEBUG) {
      console.info('[debug] confirmRebirth — composition:', JSON.stringify(comp),
        '→ species before load:', Object.keys(next.species),
        '→ species counts:', JSON.stringify(Object.fromEntries(Object.entries(next.species).map(([id, e]) => [id, e.count]))),
        '→ old pool:', JSON.stringify(this.state.rebirthPool),
        '→ new pool:', JSON.stringify(next.rebirthPool));
    }

    // The rebirth entry was recorded when the rebirth began, so the story
    // log already holds it. Carry the log, the settings, and the
    // cumulative counter onto the new world. The new run's peak starts at
    // its starting population.
    next.storyLog = [...this.state.storyLog];
    next.cumulativeGameDays = this.state.cumulativeGameDays;
    next.peakPopulation = next.population;

    // The prestige ledger survives rebirth wholesale: Faith Power (a
    // rebirth-type resource), Faith purchases, and the World Influence
    // history ring. See `game_design/rebirth.md` (the prestige ledger).
    // The Faith Power earned by this rebirth (the friendly-village count,
    // computed at beginRebirth) is banked here, and the rebirth count ticks
    // up. Buys already apply to the next world because the ledger is copied
    // wholesale. The World Influence snapshot taken at beginRebirth is
    // pushed onto the front of each influence's depth-5 history ring so it
    // becomes the latest snapshot for the next world.
    const snapshot = this.state.pendingRebirth?.influenceSnapshot ?? {};
    const nextHistory: Record<string, number[]> = {};
    for (const key of INFLUENCE_KEYS) {
      const ring = this.state.prestige.influenceHistory[key] ?? [];
      const gained = snapshot[key] ?? 0;
      nextHistory[key] = resets
        ? []
        : (gained > 0 ? [gained, ...ring] : [...ring]).slice(0, INFLUENCE_HISTORY_DEPTH);
    }
    next.prestige = {
      faithPower: this.state.prestige.faithPower,
      purchases: { ...this.state.prestige.purchases },
      influenceHistory: nextHistory,
      rebirthCount: this.state.prestige.rebirthCount + 1,
      faithPowerEarned: this.state.prestige.faithPowerEarned ?? 0,
      skills: [...this.state.prestige.skills],
      boostPreferences: Object.fromEntries(
        Object.entries(this.state.prestige.boostPreferences).map(([jobId, techs]) => [jobId, { ...techs }]),
      ),
      templeBoostTargets: Object.fromEntries(
        Object.entries(this.state.prestige.templeBoostTargets).map(([id, targets]) => [id, [...targets]]),
      ),
      faithSeenOptions: [...this.state.prestige.faithSeenOptions],
      compactionDone: this.state.prestige.compactionDone ?? false,
      discoveredTechnologies: [...new Set([
        ...this.state.prestige.discoveredTechnologies,
        ...this.state.researchedTechnologies,
      ])],
      activeChallenge: challengeId ?? this.state.prestige.activeChallenge ?? null,
      challengeCompletions: { ...(this.state.prestige.challengeCompletions ?? {}) },
      lastComposition: { ...comp },
    };

    this.loadState(next);

    console.info('The world was reborn. The people carry better genes.');

    // The first rebirth ever lands the player back on the same world; the
    // beat fires once, deduped against the surviving log.
    this.fireStoryOnce(STORIES.firstRebirth.id);

    return true;
  }

  /**
   * Rebalance species across jobs while preserving each job's worker count.
   *
   * Each job keeps its current number of workers; only the species
   * composition changes.  Jobs are processed in priority order so that
   * higher-priority jobs get the best species first.
   */
  balanceWorkers(): void {
    const state = this.state;

    // Snapshot each job's current worker count — these must not change.
    const preservedWorkers: Record<string, number> = {};
    for (const [jobId, job] of Object.entries(state.jobs)) {
      preservedWorkers[jobId] = job.workers;
    }

    // Put everyone back into the default job.
    const defaultJob = state.jobs[state.defaultJob];
    for (const job of Object.values(state.jobs)) {
      if (job !== defaultJob) {
        job.workers = 0;
      }
      job.species = {};
    }
    if (defaultJob) {
      defaultJob.workers = 0;
      defaultJob.species = {};
      for (const [speciesId, entry] of Object.entries(state.species)) {
        if (entry.count > 0) {
          defaultJob.species[speciesId] = entry.count;
          defaultJob.workers += entry.count;
        }
      }
    }

    // Track how many of each species are still free to assign.
    const remaining: Record<string, number> = {};
    for (const [speciesId, entry] of Object.entries(state.species)) {
      remaining[speciesId] = entry.count;
    }

    // Fill non-default jobs in priority order, capped at their preserved
    // worker count. The default job keeps whatever is left over.
    for (const jobId of state.jobOrder) {
      const job = state.jobs[jobId];
      if (!job || job === defaultJob) continue;

      const target = preservedWorkers[jobId] ?? 0;
      if (target <= 0) continue;

      let filled = 0;

      const sortedSpecies = this.sortedSpeciesForJob(job, remaining, state);

      for (const speciesId of sortedSpecies) {
        if (filled >= target) {
          break;
        }

        const canTake = Math.min(remaining[speciesId] ?? 0, target - filled);

        if (canTake <= 0) {
          continue;
        }

        remaining[speciesId] = (remaining[speciesId] ?? 0) - canTake;
        job.workers += canTake;
        job.species[speciesId] = canTake;
        filled += canTake;

        if (defaultJob) {
          defaultJob.workers -= canTake;
          defaultJob.species[speciesId] = Math.max(
            0,
            (defaultJob.species[speciesId] ?? 0) - canTake,
          );
        }
      }
    }
  }

  /**
   * Staff the jobs in a given world state by species quality, filling
   * capacity-limited jobs from scratch.
   *
   * Used during rebirth to staff the new world before it is loaded.
   */
  private autoStaffJobs(state: WorldState): void {
    // Swap the engine's state pointer temporarily, run balance, restore.
    const saved = this.state;
    this.state = state;

    // Clear all job assignments so rebirth fills from scratch.
    for (const job of Object.values(state.jobs)) {
      job.workers = 0;
      job.species = {};
    }

    this.balanceWorkers();
    this.state = saved;
  }

  /**
   * Species sorted by how well they perform a job, best first.
   *
   * Only species that have remaining free people are considered.
   */
  private sortedSpeciesForJob(
    job: Job,
    remaining: Record<string, number>,
    state: WorldState,
  ): string[] {
    const jobStats = JOB_STATS[job.id];

    const scored: { speciesId: string; stats: Stats; meets: boolean; score: number }[] = [];

    for (const [speciesId, count] of Object.entries(remaining)) {
      if (count <= 0) {
        continue;
      }

      const stats = state.species[speciesId]?.stats;

      if (!stats) {
        continue;
      }

      const requires = jobStats?.requires;
      const meets = !requires || stats[requires.stat] >= requires.min;
      const score = jobStats ? getJobFactor(jobStats, stats) : 1;

      scored.push({ speciesId, stats, meets, score });
    }

    // A job with a required stat tries the species that meet it first; within a
    // group the required stat, then the primary, then the secondary decide,
    // highest first. A job always gets someone: no species is ever ruled out.
    // Any other job simply takes the best job factor.
    const required = jobStats?.requires;
    const statOf = (entry: { stats: Stats }, stat: StatName | undefined): number =>
      stat ? entry.stats[stat] : 0;

    scored.sort((a, b) => required
      ? Number(b.meets) - Number(a.meets)
        || statOf(b, required.stat) - statOf(a, required.stat)
        || statOf(b, jobStats?.primary) - statOf(a, jobStats?.primary)
        || statOf(b, jobStats?.secondary) - statOf(a, jobStats?.secondary)
      : b.score - a.score);

    return scored.map((entry) => entry.speciesId);
  }

  /** The equipment this world wears, by equipment id. */
  getEquipmentOwned(): Record<string, number> {
    return this.state.equipment;
  }

  /**
   * The rebirth pool.
   *
   * Tells the UI what races the player can pick from.
   */
  getRebirthPool(): WorldState['rebirthPool'] {
    return this.state.rebirthPool;
  }

  /**
   * Update the composition of the next village.
   *
   * The player picks which races make up the 5 lives. The engine only
   * stores the change; it is not applied until the player confirms.
   */
  setComposition(composition: Record<string, number>): boolean {
    if (!this.state.pendingRebirth) {
      return false;
    }

    this.state.pendingRebirth.composition = { ...composition };

    this.notify();

    return true;
  }

  // ---------------------------------------------------------------------------
  // Story history
  // ---------------------------------------------------------------------------

  /**
   * The story log, most recent entry first.
   */
  getStoryLog(): StoryLogEntry[] {
    return this.state.storyLog;
  }

  /**
   * The story log settings (the rebirth-entry cap, etc.).
   */
  getStorySettings(): StorySettings {
    return this.state.settings.story;
  }

  /** Whether the player dismissed the hint of the story beat with this id. */
  isStoryHintDismissed(storyId: string): boolean {
    return (this.state.settings.story.dismissedHints ?? []).includes(storyId);
  }

  /** Dismiss one story hint (a soft delete; `restoreStoryHints` undoes it). */
  dismissStoryHint(storyId: string): void {
    if (this.isStoryHintDismissed(storyId)) {return;}

    this.state.settings.story = {
      ...this.state.settings.story,
      dismissedHints: [...(this.state.settings.story.dismissedHints ?? []), storyId],
    };
    this.notify();
  }

  /** Bring every dismissed story hint back. */
  restoreStoryHints(): void {
    if ((this.state.settings.story.dismissedHints ?? []).length === 0) {return;}

    this.state.settings.story = { ...this.state.settings.story, dismissedHints: [] };
    this.notify();
  }

  /**
   * The id of the most recent entry, or null when the log is empty.
   *
   * The UI watches this to open the dialog automatically when a new
   * `autoShow` entry arrives.
   */
  getLatestStoryEntryId(): string | null {
    return this.state.storyLog[0]?.id ?? null;
  }

  /**
   * Whether an entry with the given id is already in the log.
   *
   * The story log survives rebirth (it is copied onto the fresh world in
   * `confirmRebirth`), so this is the cross-rebirth "has this ever
   * happened?" check. One-time story beats use it to fire only on the
   * first discovery ever, never on a later rebirth.
   */
  hasStoryEntry(id: string): boolean {
    return this.state.storyLog.some((entry) => entry.id === id);
  }

  /**
   * Mark every story entry as read.
   *
   * Called when the player opens the story dialog or lands on the rebirth
   * Avatar tab. Entries are unread by default (no `read` field); this sets
   * `read: true` on any that are still unread, so the header button's
   * unread indicator can clear.
   */
  markAllStoryRead(): void {
    let changed = false;
    const next = this.state.storyLog.map((entry) => {
      if (entry.read) {return entry;}

      changed = true;

      return { ...entry, read: true };
    });

    if (changed) {
      this.state.storyLog = next;
      this.notify();
    }
  }

  /**
   * Add a story entry to the log.
   *
   * The entry is prepended, so the most recent is first. Rebirth entries
   * are trimmed to the cap afterwards. When `autoShow` is set, the UI opens
   * the story dialog — used by event-triggered story chapters.
   *
   * This is the generic entry point for everything that is not a rebirth:
   * discovery events, milestones, narrative beats. It returns the entry so
   * the caller can inspect the id it was given.
   */
  addStoryEntry(entry: Omit<StoryLogEntry, 'id'> & { id?: string }): StoryLogEntry {
    const full: StoryLogEntry = {
      id: entry.id ?? generateStoryId(),
      type: entry.type,
      text: entry.text,
      gameTime: entry.gameTime,
      rebirthNumber: entry.rebirthNumber ?? this.state.prestige.rebirthCount,
      ...(entry.rebirthType !== undefined ? { rebirthType: entry.rebirthType } : {}),
      ...(entry.stats !== undefined ? { stats: { ...entry.stats } } : {}),
      ...(entry.autoShow !== undefined ? { autoShow: entry.autoShow } : {}),
    };

    this.state.storyLog = [full, ...this.state.storyLog];
    this.trimRebirthLog(this.state.settings.story.maxRebirthEntries);
    this.notify();

    return full;
  }

  /**
   * Update the story log settings.
   *
   * Lowering the rebirth-entry cap trims the log right away.
   */
  setStorySettings(partial: Partial<StorySettings>): void {
    this.state.settings.story = { ...this.state.settings.story, ...partial };

    if (partial.maxRebirthEntries !== undefined) {
      this.trimRebirthLog(partial.maxRebirthEntries);
    }

    this.notify();
  }

  /**
   * Keep all non-rebirth entries and only the most recent `keepCount`
   * rebirth entries, dropping the older ones.
   */
  trimRebirthLog(keepCount: number): void {
    if (keepCount < 0) {
      keepCount = 0;
    }

    let rebirthSeen = 0;
    const kept: StoryLogEntry[] = [];

    for (const entry of this.state.storyLog) {
      if (entry.type !== 'rebirth') {
        kept.push(entry);
        continue;
      }

      if (rebirthSeen < keepCount) {
        kept.push(entry);
        rebirthSeen++;
      }
    }

    this.state.storyLog = kept;
  }

  /**
   * Record a rebirth entry in the story log when the rebirth begins.
   *
   * The rebirth is functionally done the moment the player enters the
   * rebirth view, so the entry is written against the run that is ending
   * (its population, peak, game-days) and prepended to the live log.
   * Cumulative game-days advance now, since the run has ended. A rebirth
   * is irreversible, so the entry is never rolled back.
   */
  private recordRebirthBegin(): void {
    const finalPopulation = this.state.population;
    const peakPopulation = this.state.peakPopulation;
    const gameDays = Math.floor(this.state.gameTime / SECONDS_PER_DAY);
    const cumulativeGameDays = this.state.cumulativeGameDays + gameDays;

    // The species life-weighted average of the total of all stats: each
    // species contributes its summed stats weighted by how many lives of
    // it the village held. A village of one species reads its own total.
    let weightedSum = 0;
    const speciesInVillage: string[] = [];

    for (const entry of Object.values(this.state.species)) {
      if (entry.count <= 0) {
        continue;
      }

      const statTotal = STAT_NAMES.reduce(
        (sum, stat) => sum + entry.stats[stat],
        0,
      );

      weightedSum += statTotal * entry.count;
      speciesInVillage.push(entry.name);
    }

    const weightedAvgStatTotal = finalPopulation > 0
      ? weightedSum / finalPopulation
      : 0;

    const date = getCalendarDate(this.state.gameTime);
    const text = rebirthStoryText(date, speciesInVillage);

    const entry: StoryLogEntry = {
      id: generateStoryId(),
      type: 'rebirth',
      rebirthType: 'observatory',
      text,
      gameTime: this.state.gameTime,
      rebirthNumber: this.state.prestige.rebirthCount + 1,
      stats: {
        finalPopulation,
        peakPopulation,
        gameDays,
        cumulativeGameDays,
        cumulativeFaithPower: this.state.prestige.faithPowerEarned ?? 0,
        faithPowerGained: this.state.pendingRebirth?.faithPowerGained ?? 0,
        weightedAvgStatTotal,
        speciesInVillage,
        ...(this.state.prestige.activeChallenge ? { challenge: this.state.prestige.activeChallenge } : {}),
        ...(this.state.challengesCompleted.length > 0 ? { challengesCompleted: [...this.state.challengesCompleted] } : {}),
      },
    };

    this.state.storyLog = [entry, ...this.state.storyLog];
    this.state.cumulativeGameDays = cumulativeGameDays;

    this.trimRebirthLog(this.state.settings.story.maxRebirthEntries);
  }

  // ---------------------------------------------------------------------
  // Skills
  // ---------------------------------------------------------------------

  /** Skill ids the avatar knows. Permanent: survives rebirth. */
  getSkills(): string[] {
    return [...this.state.prestige.skills];
  }

  hasSkill(skillId: string): boolean {
    return this.state.prestige.skills.includes(skillId);
  }

  /** Grant a skill. Idempotent; an unknown skill id is ignored. */
  private grantSkill(skillId: string): void {
    if (!getSkill(skillId) || this.hasSkill(skillId)) {return;}
    this.state.prestige.skills = [...this.state.prestige.skills, skillId];
    const skill = getSkill(skillId);
    console.info(`The avatar gained a skill: ${skill?.name}.`);
    // A hidden skill is never announced in the story log.
    if (skill?.hidden) {return;}
    this.addStoryEntry({
      id: `${SKILL_ENTRY_ID_PREFIX}${skillId}`,
      type: 'skill',
      text: `Gained skill: ${skill?.name}`,
      gameTime: this.state.gameTime,
    });
  }

  // ---------------------------------------------------------------------
  // Monuments (see game_design/monuments.md)
  // ---------------------------------------------------------------------

  /** Whether the monument's techs are researched, so it shows in the City Center. */
  isMonumentAvailable(monumentId: string): boolean {
    return isMonumentAvailableState(this.state, monumentId);
  }

  getMonumentCompleted(monumentId: string): number {
    return getMonumentCompleted(this.state, monumentId);
  }

  /** Whole-percent progress (0-99) on the copy being built. */
  getMonumentProgress(monumentId: string): number {
    return getMonumentProgress(this.state, monumentId);
  }

  isMonumentBuilding(monumentId: string): boolean {
    return isMonumentBuilding(this.state, monumentId);
  }

  /** The full bill of the next copy, influence sink included. */
  getMonumentCopyCost(monumentId: string): Partial<Record<ResourceEnum, number>> {
    return getMonumentCopyCostState(this.state, monumentId);
  }

  /** The bill of the next 1% step. */
  getMonumentStepCost(monumentId: string): Partial<Record<ResourceEnum, number>> {
    return getMonumentStepCostState(this.state, monumentId);
  }

  /** Whether storage can hold the next 1% step, the condition for toggling on. */
  hasStorageForMonumentStep(monumentId: string): boolean {
    return hasStorageForMonumentStepState(this.state, monumentId);
  }

  /**
   * Toggle a monument's build on or off. Turning on needs the monument
   * available and storage large enough for a 1% step; turning off always
   * works. Returns whether the monument is building afterward.
   */
  setMonumentBuilding(monumentId: string, on: boolean): boolean {
    if (!getMonumentType(monumentId)) {return false;}

    if (on) {
      if (!this.isMonumentAvailable(monumentId)) {return this.isMonumentBuilding(monumentId);}
      if (!this.hasStorageForMonumentStep(monumentId)) {return this.isMonumentBuilding(monumentId);}
    }

    const entry = this.state.monuments[monumentId]
      ?? { completed: 0, progress: 0, building: false };
    // Starting with no target ahead of it (or one already met) aims at one more copy.
    const target = on && (entry.target ?? 0) <= entry.completed ? entry.completed + 1 : entry.target;
    this.state.monuments[monumentId] = { ...entry, building: on, target };
    this.notify();

    return on;
  }

  /** The monument's target (finished copies to build up to), or null when none is set. */
  getMonumentTarget(monumentId: string): number | null {
    return this.state.monuments[monumentId]?.target ?? null;
  }

  /** The highest target the player may set: what storage can hold, lower copies' gains included. */
  getMonumentMaxTarget(monumentId: string): number {
    return getMonumentMaxTargetState(this.state, monumentId);
  }

  /**
   * Set how many finished copies the monument builds up to. Null, or a target
   * at or below the finished copies, clears it; a target above
   * `getMonumentMaxTarget` is held to it. Returns the stored target (null when cleared).
   */
  setMonumentTarget(monumentId: string, target: number | null): number | null {
    const entry = this.state.monuments[monumentId];
    if (!entry || !getMonumentType(monumentId)) {return null;}

    const whole = target === null || !Number.isFinite(target) ? 0 : Math.floor(target);
    const clamped = Math.min(whole, this.getMonumentMaxTarget(monumentId));
    const next = clamped <= entry.completed ? undefined : clamped;
    this.state.monuments[monumentId] = { ...entry, target: next };
    this.notify();

    return next ?? null;
  }

  /**
   * Monument counts for the City Center tab badge: how many are toggled on,
   * and how many the player has the storage to start (a toggled-on one counts
   * as startable, so the first never exceeds the second).
   */
  getMonumentCounts(): { building: number; startable: number } {
    let building = 0;
    let startable = 0;
    for (const type of MONUMENTS) {
      if (!this.isMonumentAvailable(type.id)) {continue;}
      const on = this.isMonumentBuilding(type.id);
      if (on) {building += 1;}
      if (on || this.hasStorageForMonumentStep(type.id)) {startable += 1;}
    }

    return { building, startable };
  }

  /**
   * Buy one 1% step of every monument whose build is on and whose stock
   * covers the step. A finished copy grants Faith Power at the 1st completion
   * of its type and every even one after, turns the toggle off, and the next copy
   * starts at 0% with a higher bill.
   */
  private processMonuments(): void {
    for (const type of MONUMENTS) {
      const entry = this.state.monuments[type.id];
      if (!entry?.building) {continue;}
      if (!canAffordMonumentStepState(this.state, type.id)) {continue;}

      for (const [key, amount] of Object.entries(getMonumentStepCostState(this.state, type.id))) {
        this.state.resources[key as ResourceEnum] -= amount;
      }

      const firstStep = entry.progress === 0 && entry.completed === 0;
      entry.progress += 1;
      entry.lastStepTime = this.state.gameTime;

      if (firstStep) {
        this.fireStoryOnce(type.firstBuildStoryTriggerId);
      }

      if (entry.progress >= MONUMENT_STEPS) {
        entry.progress = 0;
        entry.completed += 1;
        // The build runs on to its target while the next step fits in storage.
        if (entry.target !== undefined && entry.completed >= entry.target) {entry.target = undefined;}
        entry.building = entry.target !== undefined && this.hasStorageForMonumentStep(type.id);
        if (monumentGrantsFaith(entry.completed)) {
          this.state.prestige.faithPower += 1;
          this.state.prestige.faithPowerEarned = (this.state.prestige.faithPowerEarned ?? 0) + 1;
        }
        // Storage and job slots change with a finished copy.
        this.recalculateJobCapacities();
        this.balanceWorkers();
        this.fireStoryOnce(type.firstCompleteStoryTriggerId);
        if (type.grantsSkill) {this.grantSkill(type.grantsSkill);}
      }
    }
  }

  // ---------------------------------------------------------------------
  // Influence compaction (see game_design/compaction.md)
  // ---------------------------------------------------------------------

  /** Whether the compaction tech is researched, so the project shows in the City Center. */
  isCompactionAvailable(): boolean {
    return isCompactionAvailableState(this.state);
  }

  /** Copies finished this loop; each is compacted influence to spend at time travel. */
  getCompactionCompleted(): number {
    return this.state.compaction.completed;
  }

  /** Progress (0 to under 1) on the copy being built. */
  getCompactionProgress(): number {
    return this.state.compaction.progress;
  }

  isCompactionBuilding(): boolean {
    return this.state.compaction.building;
  }

  /** The fraction of a copy the staffed compactors build each second. */
  getCompactionRatePerSecond(): number {
    return getCompactionRatePerSecond(this.state);
  }

  /** The influence bill of the next copy. */
  getCompactionCopyCost(): number {
    return getCompactionCopyCostState(this.state);
  }

  /** The influence the next tick's bill is drawn from: the largest non-world stock. */
  getCompactionSource(): InfluenceKey {
    return getCompactionSourceState(this.state);
  }

  /** Whether the project is paused, has no compactor, is waiting on influence, or is building. */
  getCompactionStatus(): CompactionStatus {
    return getCompactionStatusState(this.state, this.tickRate / 1000);
  }

  /**
   * Toggle the compaction build on or off. Turning on needs the tech;
   * turning off always works. Returns whether it is building afterward.
   */
  setCompactionBuilding(on: boolean): boolean {
    if (on && !this.isCompactionAvailable()) {return this.state.compaction.building;}

    const { completed, target } = this.state.compaction;
    // Starting with no target ahead of it (or one already met) aims at one more copy.
    this.state.compaction = {
      ...this.state.compaction,
      building: on,
      target: on && (target ?? 0) <= completed ? completed + 1 : target,
    };
    this.notify();

    return on;
  }

  /** The compaction target (copies to compact up to this loop), or null when none is set. */
  getCompactionTarget(): number | null {
    return this.state.compaction.target ?? null;
  }

  /**
   * Set how many copies the project compacts up to this loop. Null, or a
   * target at or below the copies finished, clears it. Returns the stored target.
   */
  setCompactionTarget(target: number | null): number | null {
    const whole = target === null || !Number.isFinite(target) ? 0 : Math.floor(target);
    const next = whole <= this.state.compaction.completed ? undefined : whole;
    this.state.compaction = { ...this.state.compaction, target: next };
    this.notify();

    return next ?? null;
  }

  /**
   * Advance the compaction build by one tick. The staffed compactors' progress
   * for the tick (never more than the copy has left) is billed in influence,
   * drawn from the single largest non-world stock; when that stock cannot
   * cover the bill the tick makes no progress. A finished copy counts toward
   * the next loop's charges and turns the toggle off.
   */
  private processCompaction(): void {
    const compaction = this.state.compaction;

    if (!compaction.building) {return;}

    const { delta, draw } = getCompactionTickDraw(this.state, this.tickRate / 1000);

    if (delta <= 0) {return;}

    const source = getCompactionSourceState(this.state);

    if (this.state.resources[source] < draw) {return;}

    this.state.resources[source] -= draw;
    compaction.progress += delta;

    if (compaction.progress >= 1 - COMPACTION_COMPLETE_EPSILON) {
      compaction.progress = 0;
      compaction.completed += 1;
      // The project runs on to its target, then stops.
      if (compaction.target !== undefined && compaction.completed >= compaction.target) {compaction.target = undefined;}
      compaction.building = compaction.target !== undefined;
    }
  }

  // ---------------------------------------------------------------------
  // Rocket (see game_design/rocket.md)
  // ---------------------------------------------------------------------

  /** Whether the rocket's techs are researched, so the project shows in the City Center. */
  isRocketAvailable(): boolean {
    return isRocketAvailableState(this.state);
  }

  /** Whole-percent progress on a stage. */
  getRocketStageProgress(stageId: string): number {
    return getRocketStageProgressState(this.state, stageId);
  }

  /** Whether the project's one switch is on. */
  isRocketBuilding(): boolean {
    return this.state.rocket.building;
  }

  isRocketStageDone(stageId: string): boolean {
    return isRocketStageDoneState(this.state, stageId);
  }

  isRocketStageUnlocked(stageId: string): boolean {
    return isRocketStageUnlockedState(this.state, stageId);
  }

  /** The bill of one 1% step of a stage. */
  getRocketStepCost(stageId: string): Partial<Record<ResourceEnum, number>> {
    return getRocketStepCostState(stageId);
  }

  hasStorageForRocketStep(stageId: string): boolean {
    return hasStorageForRocketStepState(this.state, stageId);
  }

  getRocketStageStatus(stageId: string): RocketStageStatus {
    return getRocketStageStatusState(this.state, stageId);
  }

  /** The stage the player is on, the launch counting as the last. */
  getRocketStageNumber(): number {
    return getRocketStageNumberState(this.state);
  }

  isRocketBuilt(): boolean {
    return isRocketBuiltState(this.state);
  }

  isRocketLaunched(): boolean {
    return this.state.rocket.launched;
  }

  canLaunchRocket(): boolean {
    return canLaunchRocketState(this.state);
  }

  /**
   * Switch the whole project on or off. On carries the rocket through every
   * stage in order: it needs the rocket available, a stage left to build, and
   * storage for one step of every capped resource in the first unfinished
   * stage's bill. Off always works and keeps progress. Returns whether it is
   * on afterward.
   */
  setRocketBuilding(on: boolean): boolean {
    if (on) {
      const active = getRocketActiveStageId(this.state);
      if (!this.isRocketAvailable() || active === null || !this.hasStorageForRocketStep(active)) {
        return this.state.rocket.building;
      }
    }

    this.state.rocket.building = on;
    this.notify();

    return on;
  }

  /**
   * Buy one 1% step of the active stage while the switch is on and the stock
   * covers it. A step that cannot be paid for, or whose bill does not fit
   * storage, just waits with the switch still on. A finished stage hands over
   * to the next on the following tick; finishing the last turns the switch off.
   */
  private processRocket(): void {
    if (!this.state.rocket.building) {return;}

    const active = getRocketActiveStageId(this.state);
    if (active === null) {
      this.state.rocket.building = false;

      return;
    }

    if (!hasStorageForRocketStepState(this.state, active)) {return;}
    if (!canAffordRocketStepState(this.state, active)) {return;}

    for (const [key, amount] of Object.entries(getRocketStepCostState(active))) {
      this.state.resources[key as ResourceEnum] -= amount;
    }

    this.state.rocket.stages[active]!.progress += 1;

    if (getRocketActiveStageId(this.state) === null) {this.state.rocket.building = false;}
  }

  /**
   * Launch the rocket: needs every stage finished and the launch bill held in
   * stock, spends it, and marks the rocket launched. Returns whether it launched.
   */
  launchRocket(): boolean {
    if (!this.canLaunchRocket()) {return false;}

    for (const [key, amount] of Object.entries(ROCKET.launchCost)) {
      this.state.resources[key as ResourceEnum] -= amount;
    }

    this.state.rocket.launched = true;
    this.fireStoryOnce(ROCKET.launchStoryTriggerId);

    if (!this.state.prestige.skills.includes(ROCKET.launchSkillId)) {
      this.state.prestige.skills.push(ROCKET.launchSkillId);
    }

    this.completeChallengeGoal('launchRocket');
    this.notify();

    return true;
  }

  /**
   * Finish the active challenge if its goal is `goal`: count the completion
   * and leave the challenge. No story beat fires.
   */
  private completeChallengeGoal(goal: ChallengeGoal['type']): void {
    const challenge = getActiveChallengeState(this.state);

    if (!challenge || challenge.goal.type !== goal) {return;}

    const completions = this.state.prestige.challengeCompletions;
    completions[challenge.id] = Math.min(getChallengeCompletionsState(this.state, challenge.id) + 1, challenge.limit);
    this.state.prestige.activeChallenge = null;
    this.state.challengesCompleted.push(challenge.id);
  }

  /** Finish the active challenge once this loop's research reaches its target. */
  private completeResearchChallenge(): void {
    const challenge = getActiveChallengeState(this.state);
    const target = challenge && getChallengeResearchTargetState(this.state, challenge);

    if (target !== undefined && this.state.researchAcquired >= target) {
      this.completeChallengeGoal('acquireResearch');
    }
  }

  /**
   * Give up the active challenge: it ends with no completion and no reward,
   * and the world is left as it is. Returns whether one was active.
   */
  cancelChallenge(): boolean {
    if (!this.state.prestige.activeChallenge) {return false;}

    this.state.prestige.activeChallenge = null;
    this.notify();

    return true;
  }

  /** The challenge the player is in, or undefined. */
  getActiveChallenge(): ChallengeDef | undefined {
    return getActiveChallengeState(this.state);
  }

  /** How many times a challenge has been completed. */
  getChallengeCompletions(challengeId: string): number {
    return getChallengeCompletionsState(this.state, challengeId);
  }

  /** Whether a challenge can be started now (the skill is known, none is active, it is not maxed out). */
  canStartChallenge(challengeId: string): boolean {
    return canStartChallengeState(this.state, challengeId);
  }

  /** The production multiplier the challenge rewards give a resource category. */
  getChallengeMultiplier(category: ResourceCategory): number {
    return getChallengeMultiplierState(this.state, category);
  }

  /** Fire a catalog story beat once ever, deduped against the surviving log. */
  private fireStoryOnce(storyId: string | undefined): void {
    if (!storyId || this.hasStoryEntry(storyId)) {return;}
    const beat = Object.values(STORIES).find((b) => b.id === storyId);
    if (!beat) {return;}
    this.addStoryEntry({
      id: beat.id,
      type: 'story',
      text: beat.text,
      gameTime: this.state.gameTime,
      autoShow: true,
    });
  }

  // Set the default job (where new workers go)
  setDefaultJob(jobId: string): boolean {
    const job = this.state.jobs[jobId];
    if (!job || !job.canDefault) {return false;}

    this.state.defaultJob = jobId;
    this.notify();

    return true;
  }

  // Get merchant count from market system
  getMerchantCount(): number {
    return this.marketSystem.getMerchantCount();
  }

  /** True once a market has been built. */
  isMarketBuilt(): boolean {
    return this.marketSystem.isMarketBuilt();
  }

  /** Caravanserai that are completed. */
  getCaravanseraiCount(): number {
    return this.marketSystem.getCaravanseraiCount();
  }

  /**
   * Whether a building type is gated by the friendly-village count.
   *
   * Market and Caravanserai each allow `friendlyVillageCount` copies: the
   * first friendly village allows one of each, the second allows a second,
   * and so on. The gate is per building type, never shared.
   */
  isVillageGatedBuilding(buildingId: string): boolean {
    return buildingId === 'market' || buildingId === 'caravanserai';
  }

  /**
   * How many more of a village-gated building the player may build.
   *
   * Market and Caravanserai are gated by the friendly-village count, raised
   * by the Extra Trade Routes Faith buy (one extra of each per buy). Returns
   * `Infinity` for non-village-gated buildings; negative-safe otherwise.
   */
  getVillageGatedBuildRemaining(buildingId: string): number {
    if (!this.isVillageGatedBuilding(buildingId)) {
      return Number.POSITIVE_INFINITY;
    }
    const friendly = this.explorationSystem.getFriendlyVillageCount();
    const extra = getExtraTradeRouteCapState(this.state);
    const existing = this.state.buildingCounts[buildingId] ?? 0;

    return Math.max(0, friendly + extra - existing);
  }

  /** The friendly-village count, used to gate market/caravanserai builds. */
  getFriendlyVillageCount(): number {
    return this.explorationSystem.getFriendlyVillageCount();
  }

  /** Discovered villages, friendly ones included (the Diplomacy tab badge). */
  getDiscoveredVillageCount(): number {
    return this.explorationSystem.getDiscoveredVillageCount();
  }

  /**
   * The maximum number of copies of a building that may exist, given the
   * techs researched. Returns `Infinity` for buildings with no cap. Used
   * to gate `addBuilding` and to surface the limit in the UI.
   */
  getBuildingCap(buildingId: string): number {
    const type = getBuildingType(buildingId);
    if (!type) {
      return Number.POSITIVE_INFINITY;
    }

    return getBuildingCap(type, new Set(this.state.researchedTechnologies), this.state.buildingCounts, this.state.techLevels);
  }

  /**
   * How many more of a capped building the player may build.
   *
   * Returns `Infinity` for buildings with no cap, so the UI can treat it
   * as "no limit". Negative-safe.
   */
  getBuildingBuildRemaining(buildingId: string): number {
    const cap = this.getBuildingCap(buildingId);
    if (cap === Number.POSITIVE_INFINITY) {
      return Number.POSITIVE_INFINITY;
    }
    const existing = this.state.buildingCounts[buildingId] ?? 0;

    return Math.max(0, cap - existing);
  }

  /**
   * The influence compared against a village's `friendlyThreshold`: the
   * larger of cultural and scientific influence, never their sum.
   */
  getFriendlyInfluence(): number {
    return this.explorationSystem.getFriendlyInfluence();
  }

  /** Every village on the map, in discovery order. */
  getVillages(): Village[] {
    return this.explorationSystem.getVillages();
  }

  /** Whether the explorer bronzesmith gate is open this tick. */
  isExplorerGateOpen(): boolean {
    return this.explorationSystem.isExplorerGateOpen();
  }

  /**
   * What a resource-mode granter (the librarian) multiplies right now: the
   * resource and the combined factor of every staffed granter of it, via the
   * same `getResourceBoost` the tick uses. Null for a job that has no such
   * boost.
   */
  getJobResourceBoost(jobId: string): { resource: ResourceEnum; factor: number } | null {
    const resource = JOBS[jobId]?.boosts?.resource;
    if (!resource) {return null;}

    return { resource, factor: this.getResourceBoost(resource, this.getActiveGranters()) };
  }

  /**
   * The boosts, beyond worker stats, that scale one resource of a job's
   * production right now: the smiths' tool boost, the Faith productivity
   * buys, the temple boost assigned to the job, and the shamans' district
   * boost, and the challenge rewards. These are the same helpers the tick loop multiplies by, so the
   * tooltip matches the realized rate.
   */
  getJobProductionBoosts(jobId: string, resource: ResourceEnum): {
    tool: number;
    faith: number;
    temple: number;
    district: number;
    challenge: number;
  } {
    const category = getResourceCategory(resource);

    return {
      tool: this.getJobToolBoost(
        jobId,
        this.getActiveGranters(),
        new Set(this.state.researchedTechnologies),
      ),
      faith: category ? getFaithProductivityMultiplierState(this.state, category, resource) : 1,
      temple: getJobTempleBoostState(this.state, jobId),
      district: getJobShamanBoostState(this.state, jobId),
      challenge: getChallengeMultiplierState(this.state, category),
    };
  }

  /**
   * The factor a job's consumption is scaled by this tick: the configurable
   * boosters' (steam engineers') boost, 1 when none powers the job.
   */
  getJobConsumptionBoost(jobId: string): number {
    return this.getJobToolBoost(
      jobId,
      this.getActiveGranters(),
      new Set(this.state.researchedTechnologies),
      true,
    );
  }

  /**
   * The effective per-tick chance one worker of an explorer job has of finding
   * a resource cache.
   *
   * The base `CACHE_CHANCE_PER_TICK` scaled by the explorer's stat factor and
   * tool boost — the same multipliers that scale its geo-knowledge production,
   * so this reads identically to the chance the cache roll actually uses. The
   * tool boost uses the start-of-tick snapshot of granters, the same source
   * `getTickRates` reads, so the tooltip's figure tracks the live chance as
   * forges warm and cool.
   */
  getCacheChancePerTick(jobId: string): number {
    const job = this.state.jobs[jobId];
    if (!job || job.workers <= 0) {
      return 0;
    }
    const activeGranters = this.getActiveGranters();
    const unlockedTechs = new Set(this.state.researchedTechnologies);
    const factor = this.getJobFactor(job);
    const toolBoost = this.getJobToolBoost(jobId, activeGranters, unlockedTechs);

    return CACHE_CHANCE_PER_TICK * factor * toolBoost;
  }

  /**
   * The boosts a `byTech` granter job (the smiths, the dramaturge) is
   * currently granting to the jobs it improves, broken down by researched
   * tech and target job. Each entry's `boost` is the contribution that
   * granter folds into the target's multiplier this tick —
   * `perWorker × activeWorkers` (or the per-target override rate ×
   * activeWorkers) — so a single bronzesmith with `perWorker` 0.25 reports
   * `0.25`, meaning the target runs at `×1.25`. A compounding granter
   * (smith perk level 1 or more) reports `(1 + rate) ^ activeWorkers - 1`,
   * so the target still runs at `×(1 + boost)` for that entry.
   *
   * A granter whose workers cannot afford their consumption this tick is
   * *starved*: it grants nothing, and `starved` is set so the tooltip can
   * say so rather than silently listing zeroes. Techs the player has not
   * researched are omitted, since they grant nothing yet. Returns `null`
   * for a job that is not a `byTech` granter (the librarian uses `resource`
   * mode; the smiths and dramaturge use `byTech`).
   */
  getGranterBreakdown(jobId: string): {
    activeWorkers: number;
    starved: boolean;
    entries: Array<{ jobId: string; jobName: string; techId: string; techName: string; boost: number }>;
  } | null {
    const config = JOBS[jobId]?.boosts;
    // Only `byTech` granters have a granter-style breakdown.
    if (!config?.byTech) {return null;}

    const job = this.state.jobs[jobId];
    const workers = job?.workers ?? 0;
    if (workers <= 0) {
      return { activeWorkers: 0, starved: false, entries: [] };
    }

    const unlockedTechs = new Set(this.state.researchedTechnologies);

    // The same canAfford gate as the tick loop: a granter that cannot pay
    // for its consumption grants (and consumes) nothing this tick.
    let canAfford = isAetherJobWorkingState(this.state, jobId);
    const consumption = job?.consumption ?? JOBS[jobId]?.consumption ?? {};
    for (const key of RESOURCE_DISPLAY_ORDER) {
      if (consumption[key] && consumption[key] * workers > this.state.resources[key]) {
        canAfford = false;
        break;
      }
    }
    if (!canAfford) {
      return { activeWorkers: workers, starved: true, entries: [] };
    }

    const enabledTechs = JOBS[jobId]?.targetConfig ? this.getEnabledBoostTechs(jobId) : null;

    const perWorker = this.getGranterPerWorker(jobId);
    const compounding = getSmithPerkLevelState(this.state, jobId) >= 1;
    const boostFor = (rate: number): number => (compounding ? (1 + rate) ** workers - 1 : workers * rate);
    const entries: Array<{ jobId: string; jobName: string; techId: string; techName: string; boost: number }> = [];

    for (const [techId, targets] of Object.entries(config.byTech)) {
      if (!unlockedTechs.has(techId)) {continue;}
      if (enabledTechs && !enabledTechs.has(techId)) {continue;}
      const tech = getTechnology(techId);

      if (Array.isArray(targets)) {
        for (const targetJobId of targets) {
          const target = JOBS[targetJobId];
          if (!target) {continue;}
          entries.push({
            jobId: targetJobId,
            jobName: target.name,
            techId,
            techName: tech?.name ?? techId,
            boost: boostFor(perWorker),
          });
        }
      } else {
        for (const [targetJobId, rate] of Object.entries(targets)) {
          const target = JOBS[targetJobId];
          if (!target) {continue;}
          entries.push({
            jobId: targetJobId,
            jobName: target.name,
            techId,
            techName: tech?.name ?? techId,
            boost: boostFor(rate),
          });
        }
      }
    }

    return { activeWorkers: workers, starved: false, entries };
  }

  /**
   * The techs a configurable booster job (`targetConfig`) is powering.
   *
   * Only techs that are researched count. A job the player has not
   * configured powers the first researched target in catalog order, so a
   * freshly staffed engineer always works; once configured, the saved
   * choice rules, and a newly researched target stays off until picked.
   */
  private getEnabledBoostTechs(jobId: string): Set<string> {
    return getEnabledBoostTechsState(this.state, jobId);
  }

  /**
   * The factor a configurable booster's consumption is scaled by: each
   * target past the first adds `consumptionPerExtraTarget` of the base, so
   * N targets scale it by `1 + extra × (N - 1)`. A booster powering no
   * target does nothing and consumes nothing.
   */
  private getTargetConsumptionMultiplier(jobId: string): number {
    const extra = JOBS[jobId]?.targetConfig?.consumptionPerExtraTarget;
    if (extra === undefined) {return 1;}

    const count = this.getEnabledBoostTechs(jobId).size;

    return count === 0 ? 0 : 1 + extra * (count - 1);
  }

  /** Whether the steam engineers are powering the job right now. */
  isJobSteamPowered(jobId: string): boolean {
    return isJobSteamPoweredState(this.state, jobId);
  }

  /**
   * What a configurable booster job can power, for the job's configuration
   * dialog: one entry per researched target tech with the jobs it boosts
   * and whether it is on, plus the consumption multiplier the current
   * choice costs. Null for a job that is not configurable.
   */
  getBoostTargets(jobId: string): {
    targets: Array<{ techId: string; techName: string; jobNames: string[]; enabled: boolean }>;
    consumptionMultiplier: number;
    aetherPullMultiplier: number;
  } | null {
    const catalog = JOBS[jobId];
    if (!catalog?.targetConfig || !catalog.boosts?.byTech) {return null;}

    const enabled = this.getEnabledBoostTechs(jobId);
    const targets = Object.entries(catalog.boosts.byTech)
      .filter(([techId]) => this.state.researchedTechnologies.includes(techId))
      .map(([techId, targetJobs]) => ({
        techId,
        techName: getTechnology(techId)?.name ?? techId,
        jobNames: (Array.isArray(targetJobs) ? targetJobs : Object.keys(targetJobs))
          .map((targetJobId) => JOBS[targetJobId]?.name ?? targetJobId),
        enabled: enabled.has(techId),
      }));

    return {
      targets,
      consumptionMultiplier: this.getTargetConsumptionMultiplier(jobId),
      aetherPullMultiplier: getAetherPullMultiplierState(this.state, jobId),
    };
  }

  /**
   * Turn one target of a configurable booster job on or off. An unknown job
   * or an unresearched target is ignored. The job's consumption is rebuilt
   * at once.
   */
  setBoostTarget(jobId: string, techId: string, enabled: boolean): void {
    const byTech = JOBS[jobId]?.boosts?.byTech;
    if (!JOBS[jobId]?.targetConfig || !byTech || !(techId in byTech)) {return;}
    if (!this.state.researchedTechnologies.includes(techId)) {return;}

    this.state.prestige.boostPreferences = {
      ...this.state.prestige.boostPreferences,
      [jobId]: { ...this.state.prestige.boostPreferences[jobId], [techId]: enabled },
    };
    this.applyJobTechUpgrades();
    this.notify();
  }

  /** Total trade positions the merchants can carry per tick. */
  getTradeCapacity(): number {
    return this.marketSystem.getTradeCapacity();
  }

  /** The current per-tick market orders. */
  getMarketOrders(): MarketOrders {
    return this.marketSystem.getOrders();
  }

  /**
   * Net resource change per tick that the market orders will settle.
   *
   * The engine plans the tick's trades from the current state, so this
   * matches what actually settles.
   */
  getMarketTickRates(): Resource {
    return this.marketSystem.getTickRates();
  }

  /**
   * Net resource change per second from the market orders alone.
   *
   * This is the market's own contribution, so it holds no job production.
   * A job that makes gold later does not show up here; the market panel
   * reports what the exchanges earn.
   */
  getMarketRates(): Resource {
    const tickRates = this.marketSystem.getTickRates();
    const ticksPerSecond = 1000 / this.tickRate;

    const rates: Resource = { ...EMPTY_RESOURCE_BASE };
    for (const key of RESOURCE_DISPLAY_ORDER) {
      rates[key] = tickRates[key] * ticksPerSecond;
    }

    return rates;
  }

  /**
   * The units bought and sold per second, split by direction.
   *
   * The quantities come from the plan for the next tick, so they are what
   * actually settles: a buy that cannot be paid for is left out.
   */
  getMarketFlow(): MarketFlow {
    return this.marketSystem.getFlow(1000 / this.tickRate);
  }

  /**
   * Allocate `count` units of `resource` to be bought or sold per tick.
   *
   * Every unit occupies one of the merchants' trades, so buys and sells
   * together are capped at the capacity the merchants provide.
   */
  setMarketAllocation(action: MarketAction, resource: MarketResource, count: number): boolean {
    const allocated = this.marketSystem.setAllocation(action, resource, count);

    if (allocated) {
      this.notify();
    }

    return allocated;
  }

  /** Trades still free, across buys and sells. */
  getFreeMarketTrades(): number {
    return this.marketSystem.getFreeTrades();
  }

  /**
   * Release the buy and the sell order for `resource`.
   *
   * The resource stops being traded and the trades both orders held are
   * freed.
   */
  clearMarketAllocation(resource: MarketResource): boolean {
    const cleared = this.marketSystem.clearAllocations(resource);

    if (cleared) {
      this.notify();
    }

    return cleared;
  }

  /** The price the player pays to buy one unit of `resource`. */
  getBuyPrice(resource: MarketResource): number {
    return this.marketSystem.getBuyPrice(resource);
  }

  /** The price the player receives for selling one unit of `resource`. */
  getSellPrice(resource: MarketResource): number {
    return this.marketSystem.getSellPrice(resource);
  }

  /** The resources that can be traded at the market. */
  getMarketResources(): MarketResource[] {
    return [...MARKET_RESOURCES];
  }

  /**
   * Net resource change per tick, derived from the staffed jobs and the
   * market orders.
   *
   * This is the authoritative source for the rates shown in the UI. It is
   * computed from the job table rather than from a before/after snapshot of
   * the resource amounts, so one-off events (building costs, market trades)
   * cannot leak into the rate.
   */
  getTickRates(): Resource {
    const rates: Resource = { ...EMPTY_RESOURCE_BASE };

    // Active productivity granters drive the tool boost; a granter that
    // cannot afford its consumption is cold and grants nothing. Its
    // consumption is handled by the job loop below, gated on canAfford.
    const activeGranters = this.getActiveGranters();
    const unlockedTechs = new Set(this.state.researchedTechnologies);

    // Faith Power productivity buys, mirroring the tick path so the rate
    // panel agrees with the realized flow. See the tick loop for the rule.
    const faithProdMult: Partial<Record<string, number>> = {};
    for (const key of RESOURCE_DISPLAY_ORDER) {
      const category = getResourceCategory(key);
      faithProdMult[key] = category ? getFaithProductivityMultiplierState(this.state, category, key) : 1;
    }

    // World Influence production boost, mirroring the tick path so the rate
    // panel agrees with the realized flow. See the tick loop for the rule.
    const prodBoostMult = this.getProductionBoostMultipliers();

    // Gross production per job this tick, mirroring the tick path so the
    // productionInfluence logic can derive the influence rate from the same
    // realized output the engine applies at tick time.
    const perTickRatesByJob = new Map<string, Resource>();

    for (const job of Object.values(this.state.jobs)) {
      if (job.workers <= 0) {continue;}

      // Production is scaled by the stats of the people working the job
      // and by any productivity boosts from active granting jobs.
      const factor = this.getJobFactor(job);
      const toolBoost = this.getJobToolBoost(job.id, activeGranters, unlockedTechs);
      const consumptionBoost = this.getJobToolBoost(job.id, activeGranters, unlockedTechs, true);

      // Diviners that cannot capture enough aether do no divining.
      let canAfford = isAetherJobWorkingState(this.state, job.id);
      for (const key of RESOURCE_DISPLAY_ORDER) {
        if (job.consumption[key] && job.consumption[key] * consumptionBoost * job.workers > this.state.resources[key]) {
          canAfford = false;
          break;
        }
      }
      if (!canAfford) {continue;}

      const jobRates: Resource = { ...EMPTY_RESOURCE_BASE };
      const districtBoost = (getJobShamanBoostState(this.state, job.id) * getJobTempleBoostState(this.state, job.id));
      for (const key of RESOURCE_DISPLAY_ORDER) {
        const delta
          = (job.production[key] * factor * toolBoost * (faithProdMult[key] ?? 1) * (prodBoostMult[key] ?? 1) * districtBoost - job.consumption[key] * consumptionBoost) * job.workers;
        rates[key] += delta;
        jobRates[key] = delta;
      }
      perTickRatesByJob.set(job.id, jobRates);
    }

    // Influence co-production: derived from the realized gross output of any
    // resource carrying the productionInfluence flag. Matches the tick path
    // (applyProductionInfluence) so the rate panel agrees with the flow.
    for (const [target, amount] of this.computeProductionInfluence(perTickRatesByJob, this.getSourcesAtCap())) {
      rates[target] += amount;
    }

    // Overflow-based influence (Pillar D): saturated production and research
    // that overflow their caps accrue into production_influence and
    // scientific_influence. Matches the tick path (accrueWorldInfluence),
    // projecting the post-production stock so the rate is correct even when
    // a resource sits exactly at its cap at equilibrium.
    const overflow = this.computeOverflowAccrual();
    rates.production_influence += overflow.productionGain;
    rates.scientific_influence += overflow.scientificGain;
    // Aetheric influence: the aether the pullers draw (matches processMana).
    for (const amount of this.getAethericInfluencePerTick().values()) {
      rates.aetheric_influence += amount;
    }
    // world_influence is derived (the live sum of the four), not accrued;
    // its rate is the sum of the four component rates.
    rates.world_influence
      = rates.cultural_influence + rates.production_influence + rates.scientific_influence + rates.aetheric_influence;

    const marketRates = this.marketSystem.getTickRates();
    for (const key of RESOURCE_DISPLAY_ORDER) {
      rates[key] += marketRates[key];
      rates[key] -= this.getDecayAmount(key, this.state.resources[key]);
    }

    // Species-based consumption and research from the whole population.
    // naturalResearch is tracked separately because the chief bonus applies to
    // it alone — a job's direct research output (the philosopher's) is never
    // amplified by the chief. The librarian, by contrast, multiplies the
    // whole research yield (see below). This mirrors the tick loop, so the
    // rate panel agrees with the realized flow.
    let naturalResearch = 0;
    for (const [speciesId, entry] of Object.entries(this.state.species)) {
      if (entry.count <= 0) {continue;}

      const speciesData = SPECIES.find((s) => s.id === speciesId);
      if (!speciesData) {continue;}

      rates.food -= speciesData.foodConsumption * entry.count;
      rates.research += this.getPersonResearch(speciesData) * entry.count;
      naturalResearch += this.getPersonResearch(speciesData) * entry.count;
    }

    // Chief job: each chief adds research equal to the total natural population
    // research (not job production like the philosopher's), modified by the
    // chief's stats (wisdom primary, charisma secondary).
    const chiefJob = this.state.jobs['chief'];
    if (chiefJob && chiefJob.workers > 0 && naturalResearch > 0) {
      const chiefStats = this.getJobAverageStats(chiefJob);
      const chiefFactor = getJobFactor({ primary: 'wisdom', secondary: 'charisma' }, chiefStats);
      rates.research += naturalResearch * chiefJob.workers * chiefFactor;
    }

    // Librarians: each active librarian multiplies the tick's total research
    // yield (natural + chief + direct job production like the philosopher's),
    // not just the natural portion. A librarian that cannot afford its paper
    // grants no boost this tick. Mirrors the tick loop so the rate panel
    // agrees with the realized flow.
    rates.research *= this.getResearchBoost(activeGranters);

    return rates;
  }

  /**
   * Net resource change per second, derived from the per-tick rate.
   *
   * The engine runs at a fixed 5 ticks per second, multiplied by the tick
   * multiplier. The per-second rate is the per-tick rate multiplied by the
   * effective tick frequency.
   */
  getResourceRates(): Resource {
    const tickRates = this.getTickRates();
    const ticksPerSecond = (1000 / this.tickRate) * this.getTickMultiplier();

    const rates: Resource = { ...EMPTY_RESOURCE_BASE };
    for (const key of RESOURCE_DISPLAY_ORDER) {
      rates[key] = tickRates[key] * ticksPerSecond;
    }

    return rates;
  }

  /**
   * How much each resource serves what the player is working toward: the
   * summed `GOAL_WEIGHTS` of every source that names it. A resource that
   * serves no goal is absent. The sources are research that fits the research
   * cap, the bills of the monuments being built, the next village's bill, and
   * the influences flowing in (`rates` holds the current per-second rates).
   */
  getResourceGoalWeights(rates: Resource = this.getResourceRates()): Partial<Record<ResourceEnum, number>> {
    const weights: Partial<Record<ResourceEnum, number>> = {};
    const add = (key: string, weight: number): void => {
      const resource = key as ResourceEnum;
      weights[resource] = (weights[resource] ?? 0) + weight;
    };

    const researchCap = this.getMaxStorage('research');
    const researchFits = (Object.values(TECHNOLOGIES) as TechnologyEntry[]).some((tech) =>
      !tech.grantedOnly
      && !this.isTechnologyResearched(tech.id)
      && tech.prereqs.every((prereq) => this.isTechnologyResearched(prereq))
      && hasRequiredSkillsState(this.state, tech.requiresSkills)
      && hasRequiredEquipmentState(this.state, tech.requiresEquipment)
      && !isTechHiddenBySkillState(this.state, tech)
      && this.getTechResearchCost(tech.id) <= researchCap);
    if (researchFits) {add('research', GOAL_WEIGHTS.research);}

    for (const type of MONUMENTS) {
      if (!this.isMonumentBuilding(type.id)) {continue;}
      for (const key of Object.keys(this.getMonumentStepCost(type.id))) {add(key, GOAL_WEIGHTS.monument);}
    }

    const nextVillage = this.state.exploration.villages.find((village) => village.status !== 'friendly');
    if (nextVillage?.status === 'undiscovered') {
      add('geo_knowledge', GOAL_WEIGHTS.village);
      for (const key of Object.keys(nextVillage.requiresResources ?? {})) {add(key, GOAL_WEIGHTS.village);}
    } else if (nextVillage) {
      add('cultural_influence', GOAL_WEIGHTS.village);
      add('scientific_influence', GOAL_WEIGHTS.village);
      for (const key of Object.keys(nextVillage.friendlyRequiresResources ?? {})) {add(key, GOAL_WEIGHTS.village);}
    }

    for (const key of [...INFLUENCE_KEYS, 'world_influence'] as const) {
      if (rates[key] > 0) {add(key, GOAL_WEIGHTS.influence);}
    }

    return weights;
  }

  /**
   * `keys` in the order the resource grid shows them: draining resources
   * first, then those serving the player's goals, then the rest, with food
   * last unless it is draining (see `resourceUrgency.ts`).
   */
  getResourceUrgencyOrder(keys: readonly ResourceEnum[]): ResourceEnum[] {
    const rates = this.getResourceRates();
    const weights = this.getResourceGoalWeights(rates);
    const influenceTotal = INFLUENCE_KEYS.reduce((sum, key) => sum + this.state.resources[key], 0);
    const ranked = RESOURCE_DISPLAY_ORDER.filter((key) => keys.includes(key));

    return sortByUrgency(ranked.map((key) => ({
      key,
      rate: rates[key],
      amount: key === 'world_influence' ? influenceTotal : this.state.resources[key],
      cap: RESOURCES[key].capped ? this.getMaxStorage(key as CappedResource) : undefined,
      goalWeight: weights[key] ?? 0,
    })));
  }

  /**
   * One named contribution to a resource's rate, in units per second.
   *
   * A positive `value` is a producer (adds to the resource) and a negative
   * one is a consumer (removes from it). The sign is kept on the value so a
   * single list can hold both directions.
   */
  private ticksPerSecond(): number {
    return (1000 / this.tickRate) * this.getTickMultiplier();
  }

  /**
   * The per-source breakdown of a resource's rate, in units per second.
   *
   * This mirrors {@link getTickRates} source by source, so the entries it
   * returns add up to the rate shown in the resources panel. The split is:
   *
   * - `producers`: job production (and, for research, the population base
   *   research and the chief bonus). Each entry is one job or one named
   *   source that adds to the resource.
   * - `consumers`: job consumption (and, for food, the per-species
   *   population consumption). Each entry is one job or one named source
   *   that removes from the resource. The brazier tender's bronze burn is a
   *   normal job-consumption entry here.
   * - `multipliers`: multiplicative boosts applied after the producers and
   *   consumers are summed. Research is the only resource with these today
   *   (the librarian bonus); the list is generic so more can be added.
   *
   * Market orders add a purchases producer and a sales consumer; gold's
   * entries come from the market alone.
   */
  getResourceBreakdown(resource: ResourceEnum): ResourceBreakdown {
    // Gold comes only from the market: sales earn it, purchases spend it.
    if (resource === 'gold') {
      return this.getGoldBreakdown();
    }

    const tps = this.ticksPerSecond();
    const activeGranters = this.getActiveGranters();
    const unlockedTechs = new Set(this.state.researchedTechnologies);
    const category = getResourceCategory(resource);
    const faithMult = category
      ? getFaithProductivityMultiplierState(this.state, category, resource)
      : 1;
    // The World Influence boost (raw and manufactured) or the accrual
    // multiplier (influence), the same per-resource term the tick applies.
    const worldMult = this.getProductionBoostMultipliers()[resource] ?? 1;

    const producers: BreakdownEntry[] = [];
    const consumers: BreakdownEntry[] = [];

    for (const job of Object.values(this.state.jobs)) {
      if (job.workers <= 0) {continue;}

      const factor = this.getJobFactor(job);
      const toolBoost = this.getJobToolBoost(job.id, activeGranters, unlockedTechs);
      const consumptionBoost = this.getJobToolBoost(job.id, activeGranters, unlockedTechs, true);

      // A job that cannot pay for its consumption is skipped entirely, so
      // it contributes neither production nor consumption this tick.
      // Diviners that cannot capture enough aether do no divining.
      let canAfford = isAetherJobWorkingState(this.state, job.id);
      for (const key of RESOURCE_DISPLAY_ORDER) {
        if (job.consumption[key] && job.consumption[key] * consumptionBoost * job.workers > this.state.resources[key]) {
          canAfford = false;
          break;
        }
      }
      if (!canAfford) {continue;}

      const prodRate = job.production[resource];
      if (prodRate) {
        const perTick = prodRate * factor * toolBoost * faithMult * worldMult * (getJobShamanBoostState(this.state, job.id) * getJobTempleBoostState(this.state, job.id)) * job.workers;
        if (perTick !== 0) {
          producers.push({ label: JOBS[job.id]?.name ?? job.id, value: perTick * tps });
        }
      }

      const consRate = job.consumption[resource];
      if (consRate) {
        const perTick = consRate * consumptionBoost * job.workers;
        if (perTick !== 0) {
          consumers.push({ label: JOBS[job.id]?.name ?? job.id, value: perTick * tps });
        }
      }
    }

    // An unstable resource dissipates from its stock.
    const dissipated = this.getDecayAmount(resource, this.state.resources[resource]);
    if (dissipated > 0) {
      consumers.push({ label: 'Dissipation', value: dissipated * tps });
    }

    // Food: every person of every species eats, employed or not.
    if (resource === 'food') {
      for (const [speciesId, entry] of Object.entries(this.state.species)) {
        if (entry.count <= 0) {continue;}
        const speciesData = SPECIES.find((s) => s.id === speciesId);
        if (!speciesData) {continue;}
        consumers.push({
          label: `${speciesData.name} (${entry.count})`,
          value: speciesData.foodConsumption * entry.count * tps,
        });
      }
    }

    // Research: population base research, the chief bonus, and multipliers.
    const multipliers: MultiplierEntry[] = [];
    if (resource === 'research') {
      let naturalPerTick = 0;
      for (const [speciesId, entry] of Object.entries(this.state.species)) {
        if (entry.count <= 0) {continue;}
        const speciesData = SPECIES.find((s) => s.id === speciesId);
        if (!speciesData) {continue;}
        naturalPerTick += this.getPersonResearch(speciesData) * entry.count;
        producers.push({
          label: `${speciesData.name} base research (${entry.count})`,
          value: this.getPersonResearch(speciesData) * entry.count * tps,
        });
      }

      const chiefJob = this.state.jobs['chief'];
      if (chiefJob && chiefJob.workers > 0 && naturalPerTick > 0) {
        const chiefStats = this.getJobAverageStats(chiefJob);
        const chiefFactor = getJobFactor({ primary: 'wisdom', secondary: 'charisma' }, chiefStats);
        const chiefPerTick = naturalPerTick * chiefJob.workers * chiefFactor;
        producers.push({
          label: `Chief (${chiefJob.workers})`,
          value: chiefPerTick * tps,
        });
      }

      // Resource-boosting granters (e.g. librarians) multiply the research
      // rate. A granter that cannot afford its consumption is inactive and
      // contributes no multiplier this tick.
      for (const [granterId, activeWorkers] of activeGranters) {
        const config = JOBS[granterId]?.boosts;
        if (!config?.resource || config.resource !== 'research') {continue;}
        if (activeWorkers <= 0) {continue;}

        multipliers.push({
          label: `${JOBS[granterId]?.name ?? granterId} (${activeWorkers})`,
          value: 1 + activeWorkers * config.perWorker,
        });
      }

      const insight = getFaithResearchMultiplierState(this.state);
      if (insight !== 1) {
        multipliers.push({ label: 'Insight', value: insight });
      }
    }

    // Market orders: only what actually settles, as in the rate.
    if (MARKET_RESOURCES.includes(resource)) {
      const flow = this.marketSystem.getFlow(tps);
      const bought = flow.bought[resource];
      const sold = flow.sold[resource];
      if (bought) {producers.push({ label: 'Market purchases', value: bought });}
      if (sold) {consumers.push({ label: 'Market sales', value: sold });}
    }

    return { producers, consumers, multipliers };
  }

  /** Gold per second earned by the sales and spent on the purchases. */
  private getGoldBreakdown(): ResourceBreakdown {
    const flow = this.marketSystem.getFlow(this.ticksPerSecond());
    let earned = 0;
    let spent = 0;

    for (const resource of MARKET_RESOURCES) {
      earned += (flow.sold[resource] ?? 0) * getSellPrice(resource);
      spent += (flow.bought[resource] ?? 0) * getBuyPrice(resource);
    }

    return {
      producers: earned > 0 ? [{ label: 'Market sales', value: earned }] : [],
      consumers: spent > 0 ? [{ label: 'Market purchases', value: spent }] : [],
      multipliers: [],
    };
  }

  /**
   * The per-source breakdown of an accrued influence resource's rate, in
   * units per second. Used by the resource tooltip to show what feeds each
   * component of World Influence.
   *
   * - Influence a job produces directly is not listed here: the Producing
   *   list of `getResourceBreakdown` already carries it, accrual multiplier included.
   * - `cultural_influence`: one entry per resource carrying the
   *   `productionInfluence` flag, valued at `netProduction × baseFactor × share × accrualMultiplier`
   *   (the same derivation as the rate path and the tick's `applyProductionInfluence`).
   * - `production_influence`: one entry per capped raw-material or
   *   manufactured resource that is being produced this tick and sits above
   *   its cap, valued at `(overflow × baseFactor × cappedMultiplier + capBonus) × accrualMultiplier`.
   *   With Production Influence owned the co-produced entries are listed too.
   * - `scientific_influence`: a single entry for research overflow, valued
   *   at `(overflow × SCIENTIFIC_INFLUENCE_FACTOR × cappedMultiplier + capBonus) × accrualMultiplier`.
   * - `aetheric_influence`: one entry per puller job, valued at
   *   `aether drawn × AETHERIC_INFLUENCE_PER_AETHER × accrualMultiplier`.
   *
   * The overflow-based entries project the post-production stock
   * (`state + netPerTickProduction`) to recover the overflow the tick sees
   * before the clamp, mirroring `accrueWorldInfluence`. At equilibrium a
   * capped resource sits exactly at its cap, so reading the live stock
   * directly would yield zero overflow; the projection fixes that.
   * `world_influence` is derived (not accrued) and returns no breakdown.
   */
  getInfluenceBreakdown(resource: ResourceEnum): BreakdownEntry[] {
    if (
      resource !== 'cultural_influence'
      && resource !== 'production_influence'
      && resource !== 'scientific_influence'
      && resource !== 'aetheric_influence'
    ) {
      return [];
    }

    const tps = this.ticksPerSecond();

    if (resource === 'aetheric_influence') {
      return [...this.getAethericInfluencePerTick()]
        .map(([jobId, amount]) => ({ label: JOBS[jobId]?.name ?? jobId, value: amount * tps }))
        .sort((a, b) => b.value - a.value);
    }

    // Co-produced influence: the per-source entries of the same derivation
    // the rate path uses (net per-job rates, catalog share, accrual
    // multiplier), so the entries sum to the displayed rate.
    const coProduced = (): BreakdownEntry[] => {
      const netRatesByJob = new Map<string, Resource>();
      const granters = this.getActiveGranters();
      const techs = new Set(this.state.researchedTechnologies);
      for (const [jobId, gross] of this.computeGrossRatesByJob()) {
        const job = this.state.jobs[jobId];
        if (!job) {continue;}
        const consumptionBoost = this.getJobToolBoost(jobId, granters, techs, true);
        const net: Resource = { ...EMPTY_RESOURCE_BASE };
        for (const key of RESOURCE_DISPLAY_ORDER) {
          net[key] = gross[key] - job.consumption[key] * consumptionBoost * job.workers;
        }
        netRatesByJob.set(jobId, net);
      }

      return this.computeProductionInfluenceEntries(netRatesByJob, this.getSourcesAtCap())
        .filter((e) => e.target === resource)
        .map((e) => ({ label: RESOURCES[e.source].name, value: e.amount * tps }));
    };

    if (resource === 'cultural_influence') {
      return coProduced().sort((a, b) => b.value - a.value);
    }

    // Production / scientific influence: overflow-based. Share the same
    // projected-overflow derivation as getTickRates so the breakdown's
    // entries sum to the rate shown in the column. Scientific influence also
    // takes the co-produced share of discourse and manuscripts.
    const { productionEntries, scientificEntries } = this.computeOverflowAccrual();

    if (resource === 'scientific_influence') {
      return [...scientificEntries, ...coProduced()].sort((a, b) => b.value - a.value);
    }

    return [...productionEntries, ...coProduced()].sort((a, b) => b.value - a.value);
  }

  /**
   * Gross production per job this tick, mirroring the rate path so the
   * influence breakdown agrees with the realized flow. Shared by
   * `getInfluenceBreakdown` for the cultural (productionInfluence) and
   * overflow-based (production / scientific) paths.
   */
  private computeGrossRatesByJob(): Map<string, Resource> {
    const activeGranters = this.getActiveGranters();
    const unlockedTechs = new Set(this.state.researchedTechnologies);

    const faithProdMult: Partial<Record<string, number>> = {};
    for (const key of RESOURCE_DISPLAY_ORDER) {
      const category = getResourceCategory(key);
      faithProdMult[key] = category ? getFaithProductivityMultiplierState(this.state, category, key) : 1;
    }
    const prodBoostMult = this.getProductionBoostMultipliers();

    const perTickRatesByJob = new Map<string, Resource>();
    for (const job of Object.values(this.state.jobs)) {
      if (job.workers <= 0) {continue;}
      const factor = this.getJobFactor(job);
      const toolBoost = this.getJobToolBoost(job.id, activeGranters, unlockedTechs);
      const consumptionBoost = this.getJobToolBoost(job.id, activeGranters, unlockedTechs, true);
      // Diviners that cannot capture enough aether do no divining.
      let canAfford = isAetherJobWorkingState(this.state, job.id);
      for (const key of RESOURCE_DISPLAY_ORDER) {
        if (job.consumption[key] && job.consumption[key] * consumptionBoost * job.workers > this.state.resources[key]) {
          canAfford = false;
          break;
        }
      }
      if (!canAfford) {continue;}
      const jobRates: Resource = { ...EMPTY_RESOURCE_BASE };
      const districtBoost = (getJobShamanBoostState(this.state, job.id) * getJobTempleBoostState(this.state, job.id));
      for (const key of RESOURCE_DISPLAY_ORDER) {
        jobRates[key]
          = job.production[key] * factor * toolBoost * (faithProdMult[key] ?? 1) * (prodBoostMult[key] ?? 1) * districtBoost * job.workers;
      }
      perTickRatesByJob.set(job.id, jobRates);
    }

    return perTickRatesByJob;
  }

  /**
   * The per-tick overflow each capped resource generates, mirroring
   * {@link accrueWorldInfluence}. The tick measures overflow as
   * `state.resources[key] - cap` *after* production is applied but *before*
   * the clamp; at equilibrium the live state is already clamped, so reading
   * `state - cap` directly yields 0. This projects the post-production stock
   * (`state + netPerTickProduction`) to recover the same overflow the tick
   * sees, so the rate panel and the influence breakdown agree with the
   * realized flow even when a resource sits exactly at its cap.
   *
   * Returns the per-source breakdown (in units per second) for the two
   * overflow-based influence resources, plus their total per-tick gain, so
   * both {@link getTickRates} (the rate column) and
   * {@link getInfluenceBreakdown} (the contributions tooltip) share one
   * derivation.
   */
  private computeOverflowAccrual(): {
    productionGain: number;
    scientificGain: number;
    productionEntries: BreakdownEntry[];
    scientificEntries: BreakdownEntry[];
    } {
    const accrualMult = getInfluenceAccrualMultiplierState(this.state);
    const perTickRatesByJob = this.computeGrossRatesByJob();

    // producedAny: the set of resources with gross production > 0 this tick,
    // matching the gate accrueWorldInfluence applies. A resource drained by
    // consumption alone is never in producedAny.
    const producedAny = new Set<ResourceEnum>();
    // netPerTick: the net change the job loop applies to each resource this
    // tick (gross production minus consumption), used to project the
    // post-production stock. Market and clamp are not applied yet, matching
    // the point in the tick accrueWorldInfluence reads.
    const netPerTick: Resource = { ...EMPTY_RESOURCE_BASE };
    const granters = this.getActiveGranters();
    const techs = new Set(this.state.researchedTechnologies);
    for (const [jobId, rates] of perTickRatesByJob) {
      const job = this.state.jobs[jobId];
      if (!job) {continue;}
      const consumptionBoost = this.getJobToolBoost(jobId, granters, techs, true);
      for (const key of RESOURCE_DISPLAY_ORDER) {
        const gross = rates[key];
        if (gross > 0) {producedAny.add(key);}
        const consumed = job.consumption[key] * consumptionBoost * job.workers;
        netPerTick[key] += gross - consumed;
      }
    }

    // Natural research is production too (see the tick loop), and it carries
    // the chief bonus and the librarian boost. Mirror the tick's research
    // mutation so the projected research stock matches what accrueWorldInfluence
    // reads: state.research += natural, += natural×chief×factor, += natural×(boost-1).
    //
    // Species food consumption is subtracted here too, mirroring the tick's
    // `state.resources.food -= speciesData.foodConsumption * count`. Without
    // it, the projected food stock overstates the overflow (the population
    // eats part of the surplus) and the rate panel reports production
    // influence that never accrues. Consumption alone never adds to
    // producedAny, matching the tick — only gross job production does.
    const activeGranters = this.getActiveGranters();
    let naturalResearch = 0;
    for (const [speciesId, entry] of Object.entries(this.state.species)) {
      if (entry.count <= 0) {continue;}
      const speciesData = SPECIES.find((s) => s.id === speciesId);
      if (!speciesData) {continue;}
      naturalResearch += this.getPersonResearch(speciesData) * entry.count;
      netPerTick.food -= speciesData.foodConsumption * entry.count;
    }
    if (naturalResearch > 0) {
      producedAny.add('research');
      let researchDelta = naturalResearch;
      const chiefJob = this.state.jobs['chief'];
      if (chiefJob && chiefJob.workers > 0) {
        const chiefStats = this.getJobAverageStats(chiefJob);
        const chiefFactor = getJobFactor({ primary: 'wisdom', secondary: 'charisma' }, chiefStats);
        researchDelta += naturalResearch * chiefJob.workers * chiefFactor;
      }
      // The librarian multiplies the tick's total research yield (direct job
      // production + natural + chief), mirroring the tick loop so the
      // projected research stock matches what accrueWorldInfluence reads.
      // netPerTick.research already holds the job loop's direct production
      // (the philosopher's, the astronomer's); the multiplier applies to the
      // whole, so fold the natural+chief base in before scaling.
      const researchBoost = this.getResearchBoost(activeGranters);
      netPerTick.research = (netPerTick.research + researchDelta) * researchBoost;
    }

    const productionEntries: BreakdownEntry[] = [];
    let scientificEntries: BreakdownEntry[] = [];
    let scientificGain = 0;
    let productionGain = 0;

    for (const key of CAPPED_RESOURCES) {
      if (!producedAny.has(key)) {continue;}
      const cap = this.getMaxStorage(key);
      const projected = this.state.resources[key] + netPerTick[key];
      const overflow = projected - cap;
      if (overflow <= 0) {continue;}

      const entry: ResourceEntry = RESOURCES[key];
      if (key === 'research') {
        const gained = overflow * SCIENTIFIC_INFLUENCE_FACTOR * getCappedInfluenceMultiplier(this.state)
          + this.capBonusPerTick('scientific_influence', cap);
        scientificGain += gained;
        scientificEntries = [{ label: 'Research', value: gained * accrualMult * this.ticksPerSecond() }];
      } else if (entry.productionInfluence) {
        // Co-produces its own influence at production; no overflow payout.
        continue;
      } else if (entry.category === 'rawMaterial' || isManufacturedCategory(entry.category)) {
        // With Production Influence owned this resource co-produces its
        // influence instead; no overflow payout.
        if (hasProductionInfluenceState(this.state)) {continue;}
        const rawMod = entry.category === 'rawMaterial' ? RAW_INFLUENCE_MOD : 1;
        const gained = overflow * entry.baseFactor / rawMod * getCappedInfluenceMultiplier(this.state)
          + this.capBonusPerTick('production_influence', cap);
        productionGain += gained;
        productionEntries.push({
          label: entry.name,
          value: gained * accrualMult * this.ticksPerSecond(),
        });
      }
    }

    productionGain *= accrualMult;
    scientificGain *= accrualMult;
    productionEntries.sort((a, b) => b.value - a.value);

    return { productionGain, scientificGain, productionEntries, scientificEntries };
  }

  // Update method for external control
  update(_deltaTime: number): void {
    // Each update runs one whole tick; there is no interpolation between ticks.
    this.tick();
  }

  /**
   * Debug cheat: fill every capped resource up to its current storage cap.
   *
   * Loops the derived `CAPPED_RESOURCES` list rather than a fixed set, so a
   * newly added capped resource is filled automatically. Uncapped resources
   * (gold, geo-knowledge, cultural influence) are left untouched.
   */
  debugAddResources(): void {
    for (const key of CAPPED_RESOURCES) {
      const cap = getMaxStorageState(this.state, key);
      if (cap > 0) {
        this.state.resources[key] = cap;
      }
    }
    this.state.resources.gold += 2000;
    this.notify();
  }

  /**
   * The catalog of all technologies.
   */
  getTechnologyCatalog(): TechnologyEntry[] {
    return (Object.values(TECHNOLOGIES) as TechnologyEntry[]).filter((t) => !t.grantedOnly);
  }

  /**
   * Whether a technology has been researched.
   */
  isTechnologyResearched(techId: string): boolean {
    return isTechnologyResearchedFn(this.state, techId);
  }

  /** A tech's purchase level: 0 unresearched, 1 once researched, more for an `infinite` tech bought again. */
  getTechLevel(techId: string): number {
    return getTechLevelState(this.state, techId);
  }

  /** The research cost of a tech's next purchase. */
  getTechResearchCost(techId: string): number {
    return getTechResearchCostState(this.state, techId);
  }

  /**
   * Whether a technology's prereqs are all met.
   */
  canResearch(techId: string): boolean {
    return canResearchFn(this.state, techId);
  }

  /**
   * Whether the player can afford the research cost.
   */
  canAffordResearch(techId: string): boolean {
    return canAffordResearchFn(this.state, techId);
  }

  /**
   * Research a technology.
   *
   * Deducts the research cost, marks the technology as researched, and
   * unlocks any buildings it grants.
   */
  researchTechnology(techId: string): boolean {
    const tech = getTechnology(techId);
    if (!tech) {return false;}
    if (!this.canResearch(techId)) {return false;}
    if (!this.canAffordResearch(techId)) {return false;}

    this.state.resources.research -= getTechResearchCostState(this.state, techId);

    // A tech may carry an optional materialCost — physical resources
    // charged on top of the research points. See canAffordResearchState.
    for (const [key, amount] of Object.entries(getTechMaterialCostState(this.state, techId))) {
      this.state.resources[key as keyof typeof this.state.resources] -= amount ?? 0;
    }

    // A tech may carry an optional grant — resources credited the instant
    // it is researched (the inverse of materialCost). Capped resources are
    // clamped to storage; uncapped ones (e.g. geo-knowledge) land whole.
    if (tech.grant) {
      for (const [key, amount] of Object.entries(tech.grant)) {
        this.state.resources[key as keyof typeof this.state.resources] += amount ?? 0;
      }
      this.clampResources();
    }

    // An `infinite` tech bought again gains a level instead of a second entry.
    if (tech.infinite) {
      this.state.techLevels = { ...this.state.techLevels, [techId]: getTechLevelState(this.state, techId) + 1 };
    }
    if (!this.state.researchedTechnologies.includes(techId)) {
      this.state.researchedTechnologies.push(techId);
    }
    this.recordDiscovered(techId);
    this.state.researchQueue = this.state.researchQueue.filter((id) => id !== techId);

    // A configurable booster's target seen for the first time records its
    // default as a preference, so the choice carries into later loops: on in
    // the first loop, off afterwards.
    for (const jobId of Object.keys(JOBS)) {
      const config = JOBS[jobId];
      if (!config?.targetConfig || !config.boosts?.byTech || !(techId in config.boosts.byTech)) {continue;}
      if (this.state.prestige.boostPreferences[jobId]?.[techId] !== undefined) {continue;}
      this.state.prestige.boostPreferences = {
        ...this.state.prestige.boostPreferences,
        [jobId]: {
          ...this.state.prestige.boostPreferences[jobId],
          [techId]: isBoostTargetOnState(this.state, jobId, techId),
        },
      };
    }

    // Unlock any building whose tech requirements are now met.
    for (const building of BUILDING_TYPES) {
      if (!building.requiresTechs) {continue;}
      if (this.state.unlockedBuildings.includes(building.id)) {continue;}
      if (meetsTechReqs(building.requiresTechs, this.state.researchedTechnologies)) {
        this.state.unlockedBuildings.push(building.id);
      }
    }

    // A tech may unlock a building's jobBonusUpgrades (e.g. farm_houses
    // gives each farm a second farmer), so capacities are recomputed.
    this.recalculateJobCapacities();

    // The first time astronomy is ever researched is a one-time story
    // beat (it gates the second village and the first rebirth). It fires
    // once across all rebirths, deduped against the surviving story log,
    // and lands before any village-2 story since village-2 needs the
    // Observatory this tech unlocks.
    if (techId === 'astronomy' && !this.hasStoryEntry(STORIES.astronomy.id)) {
      this.addStoryEntry({
        id: STORIES.astronomy.id,
        type: 'story',
        text: STORIES.astronomy.text,
        gameTime: this.state.gameTime,
        autoShow: true,
      });
    }

    // A tech's own story beat (once ever) and skill grant.
    const researched = getTechnology(techId);
    this.fireStoryOnce(researched?.triggersStory);
    if (researched?.grantsSkill) {this.grantSkill(researched.grantsSkill);}

    this.notify();

    return true;
  }

  /** Add a tech to the discovered ledger the first time it is researched in any loop. */
  private recordDiscovered(techId: string): void {
    if (this.state.prestige.discoveredTechnologies.includes(techId)) {return;}
    this.state.prestige.discoveredTechnologies = [...this.state.prestige.discoveredTechnologies, techId];
  }

  /**
   * Fill the research-memory fields a loaded or hand-built world may lack,
   * fold this world's researched techs into the discovered ledger, and drop
   * queue entries that are unknown or already researched.
   */
  private normalizeResearchMemory(): void {
    const prestige = this.state.prestige;
    prestige.discoveredTechnologies ??= [];
    this.state.researchQueue ??= [];
    this.state.buildingQueue ??= [];

    for (const techId of this.state.researchedTechnologies) {
      this.recordDiscovered(techId);
    }
    this.state.researchQueue = this.state.researchQueue
      .filter((id, index, queue) => getTechnology(id) && !this.isTechnologyResearched(id) && queue.indexOf(id) === index);
  }

  /** Every technology researched in any loop, first researched first. */
  getDiscoveredTechnologies(): readonly string[] {
    return this.state.prestige.discoveredTechnologies;
  }

  /** The research queue, front first. */
  getResearchQueue(): readonly string[] {
    return this.state.researchQueue;
  }

  /** Whether a tech can be put on the research queue (see `canQueueTechState`). */
  canQueueTechnology(techId: string): boolean {
    return canQueueTechState(this.state, techId);
  }

  /**
   * Put a technology and its missing prerequisites on the queue, shallowest
   * first. A tech already queued keeps its place. Returns false when the
   * tech cannot be queued.
   */
  queueTechnology(techId: string): boolean {
    if (!this.canQueueTechnology(techId)) {return false;}
    const plan = getTechQueuePlanState(this.state, techId) ?? [];
    const queue = [...this.state.researchQueue];

    for (const id of plan) {
      if (!queue.includes(id)) {queue.push(id);}
    }
    this.state.researchQueue = queue;
    this.notify();

    return true;
  }

  /**
   * Take a technology off the queue, along with every queued tech that
   * depends on it. Returns false when it was not queued.
   */
  dequeueTechnology(techId: string): boolean {
    if (!this.state.researchQueue.includes(techId)) {return false;}
    const removed = new Set([techId]);

    // The queue lists prerequisites before the techs that need them, so one
    // pass in order finds every dependent.
    for (const id of this.state.researchQueue) {
      if (getTechnology(id)?.prereqs.some((prereq) => removed.has(prereq))) {removed.add(id);}
    }
    this.state.researchQueue = this.state.researchQueue.filter((id) => !removed.has(id));
    this.notify();

    return true;
  }

  /** Empty the research queue. */
  clearResearchQueue(): void {
    if (this.state.researchQueue.length === 0) {return;}
    this.state.researchQueue = [];
    this.notify();
  }

  /** Whether queued research is bought in any order rather than front first. */
  getResearchQueueAnyOrder(): boolean {
    return this.state.settings.researchQueueAnyOrder;
  }

  /** Choose any-order or front-first queue buying. Ignored without Instinctive Memory. */
  setResearchQueueAnyOrder(anyOrder: boolean): void {
    if (!hasResearchQueueState(this.state)) {return;}
    this.state.settings.researchQueueAnyOrder = anyOrder;
    this.notify();
  }

  /**
   * Buy queued research this tick. Front-first buys the head of the queue
   * when its costs are met and stops at the first head it cannot buy; any
   * order buys every queued tech that is ready. Costs are the tech's own
   * research and material costs.
   */
  private processResearchQueue(): void {
    if (this.state.researchQueue.length === 0) {return;}
    const anyOrder = this.state.settings.researchQueueAnyOrder;

    for (let bought = true; bought && this.state.researchQueue.length > 0;) {
      bought = false;
      for (const techId of this.state.researchQueue) {
        const ready = this.canResearch(techId) && this.canAffordResearch(techId);
        if (ready && this.researchTechnology(techId)) {
          bought = true;
          break;
        }
        if (!anyOrder) {break;}
      }
    }
  }

  /** The building queue, front first. */
  getBuildingQueue(): readonly string[] {
    return this.state.buildingQueue;
  }

  /**
   * Whether a building copy can be put on the building queue: see
   * `canQueueBuildingState`, and the building must still have a copy left to
   * build (a copy cap, a village gate).
   */
  canQueueBuilding(buildingId: string): boolean {
    return canQueueBuildingState(this.state, buildingId) && !this.isBuildingCopyBlocked(buildingId);
  }

  /** Whether no further copy of a building can be built, whatever the stock: a copy cap or a village gate. */
  private isBuildingCopyBlocked(buildingId: string): boolean {
    if (this.isVillageGatedBuilding(buildingId) && this.getVillageGatedBuildRemaining(buildingId) <= 0) {return true;}

    return (this.state.buildingCounts[buildingId] ?? 0) >= this.getBuildingCap(buildingId);
  }

  /** Append a building to the queue. A building may be queued again and again. Returns false when it cannot be queued. */
  queueBuilding(buildingId: string): boolean {
    if (!this.canQueueBuilding(buildingId)) {return false;}
    this.state.buildingQueue = [...this.state.buildingQueue, buildingId];
    this.notify();

    return true;
  }

  /** Take the queue entry at `index` off the queue. Returns false when there is none. */
  dequeueBuilding(index: number): boolean {
    if (index < 0 || index >= this.state.buildingQueue.length) {return false;}
    this.state.buildingQueue = this.state.buildingQueue.filter((_, i) => i !== index);
    this.notify();

    return true;
  }

  /** Empty the building queue. */
  clearBuildingQueue(): void {
    if (this.state.buildingQueue.length === 0) {return;}
    this.state.buildingQueue = [];
    this.notify();
  }

  /** Choose whether the tab labels read short ("Build", "CC", "J B"). */
  setShortTabLabels(shortLabels: boolean): void {
    this.state.settings.shortTabLabels = shortLabels;
    this.notify();
  }

  /** Choose whether the resource tab shows the resource's icon instead of its name. */
  setResourceTabIcons(icons: boolean): void {
    this.state.settings.resourceTabIcons = icons;
    this.notify();
  }

  /** Whether queued buildings are built in any order rather than front first. */
  getBuildingQueueAnyOrder(): boolean {
    return this.state.settings.buildingQueueAnyOrder;
  }

  /** Choose any-order or front-first queue building. Ignored without Building Queue. */
  setBuildingQueueAnyOrder(anyOrder: boolean): void {
    if (!hasBuildingQueueState(this.state)) {return;}
    this.state.settings.buildingQueueAnyOrder = anyOrder;
    this.notify();
  }

  /**
   * Build queued buildings this tick. Front-first builds the head of the queue
   * when its costs are met and stops at the first head it cannot afford; any
   * order builds every queued building that is affordable. An entry that can
   * no longer be built at all (a copy cap or village gate) is dropped, so it
   * never holds up the queue.
   */
  private processBuildingQueue(): void {
    if (this.state.buildingQueue.length === 0) {return;}
    const anyOrder = this.state.settings.buildingQueueAnyOrder;

    this.state.buildingQueue = this.state.buildingQueue.filter((id) => !this.isBuildingCopyBlocked(id));
    for (let built = true; built && this.state.buildingQueue.length > 0;) {
      built = false;
      for (const [index, id] of this.state.buildingQueue.entries()) {
        if (this.addBuilding(id)) {
          this.state.buildingQueue = this.state.buildingQueue.filter((_, i) => i !== index);
          built = true;
          break;
        }
        if (!anyOrder) {break;}
      }
      // A built copy can take the next copy of its kind to its cap.
      this.state.buildingQueue = this.state.buildingQueue.filter((id) => !this.isBuildingCopyBlocked(id));
    }
  }

  /**
   * Apply a village's `unlocks` the moment it turns friendly.
   *
   * Per `game_design/rebirth.md`, the grant is per-world: it is
   * re-earned each birth and revoked on rebirth, because villages reset to
   * `undiscovered` and the fresh `createInitialState` does not carry the
   * granted techs or buildings. Permanent unlocks belong to Faith
   * Power buys, never here.
   *
   * - `techs` are pushed into `researchedTechnologies` (skipping ones already
   *   there) and their building unlocks applied, exactly as
   *   `researchTechnology` does — minus the research-point spend, since a
   *   granted tech costs nothing.
   * - `buildings` are pushed into `unlockedBuildings`.
   *
   * Idempotent: a no-op when the village has no `unlocks` or when the grant
   * has already fired (e.g. re-applied after a load).
   */
  applyVillageUnlocks(village: Village): void {
    const unlocks = village.unlocks;
    if (!unlocks) {return;}

    let changed = false;

    for (const techId of unlocks.techs ?? []) {
      if (this.state.researchedTechnologies.includes(techId)) {continue;}
      this.state.researchedTechnologies.push(techId);
      this.recordDiscovered(techId);

      // Mirror researchTechnology's building-unlock loop: a granted tech may
      // carry building requirements that should now be satisfied.
      for (const building of BUILDING_TYPES) {
        if (!building.requiresTechs) {continue;}
        if (this.state.unlockedBuildings.includes(building.id)) {continue;}
        if (meetsTechReqs(building.requiresTechs, this.state.researchedTechnologies)) {
          this.state.unlockedBuildings.push(building.id);
        }
      }
      changed = true;
    }

    for (const buildingId of unlocks.buildings ?? []) {
      if (!this.state.unlockedBuildings.includes(buildingId)) {
        this.state.unlockedBuildings.push(buildingId);
        changed = true;
      }
    }

    if (changed) {
      this.recalculateJobCapacities();
    }
  }
}

export default GameEngine;
