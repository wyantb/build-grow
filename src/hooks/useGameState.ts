import { createSignal, createMemo } from 'solid-js';
import type { JobWarning } from '../systems/jobWarnings.js';
import { createStore } from 'solid-js';
import type { WorldState, Resource, Stats, Village, Settings } from '../types/worldState.js';
import type { Breakpoint, ColorPalette, FontChoice, GridScheme, ResourceViewMode } from '../data/settings.js';
import { createInitialState } from '../types/worldState.js';
import type { CappedResource, ResourceEnum } from '../data/resources.js';
import { RESOURCES, EMPTY_RESOURCE_BASE, CAPPED_RESOURCES } from '../data/resources.js';
import type { FaithPurchase, FaithTabId, SimpleFaithBuyId } from '../data/faithBuys.js';
import type { StatName } from '../data/species.js';
import { BUILDING_TYPES, getBuildingType } from '../data/buildings.js';
import { EQUIPMENT } from '../data/equipment.js';
import type { BuildingType } from '../data/buildings.js';
import type { TechnologyEntry } from '../data/technologies.js';
import type { MarketResource } from '../data/market.js';
import type { MarketAction, MarketFlow } from '../systems/marketSystem.js';
import type { ResourceBreakdown, BreakdownEntry, ProductionStall } from '../systems/gameEngine.js';
import GameEngine from '../systems/gameEngine.js';
import { DEBUG } from '../utils/debug.js';
import { COMPACTION_SOURCE_INFLUENCES } from '../data/compaction.js';
import { copyRocket, ROCKET } from '../data/rocket.js';
import type { RocketStageStatus } from '../systems/rocket.js';
import { INFLUENCE_KEYS, MONUMENTS } from '../data/monuments.js';
import type { InfluenceKey } from '../data/monuments.js';
import type { CompactionStatus } from '../systems/compaction.js';
import { isSkillHidden } from '../data/skills.js';
import type { WiSlotEffect, WiPanelRow, ResearchQueueWarning, TempleBoostSlot } from '../systems/engineLogic.js';
import { getShamanBoostState } from '../systems/manaSystem.js';
import { buildDebugState, consumeDebugTakeover } from '../utils/debugState.js';
import { CHALLENGES, getChallenge } from '../data/challenges.js';
import { canStartChallengeLoopState, canStartChallengeState, getChallengeResearchTargetState } from '../systems/challenges.js';
import { canRebirthState, isRebirthUnlockedState, isTechnologyResearchedState, getTechLevelState, getTechMaterialCostState, getTechResearchCostState, isResourceRevealedByVillageState, getWiPanelRows as getWiPanelRowsState, canResearchState, canAffordResearchState, canQueueTechState, isTechRememberedState, hasResearchQueueState, hasBuildingQueueState, canQueueBuildingState, isQueuedBuildingOverCapState, getResearchQueueWarningsState, getPopulationCapacityState, getHousingBreakdownState, getMaxStorageState, getStorageBreakdownState, type StorageBreakdownEntry, isMarketBuiltState, getMerchantCountState, getCaravanseraiCountState, getMarketTradeCapacityState, getFreeTradesState } from '../systems/engineLogic.js';

/** Write the settings into the store leaf by leaf, so every reader reacts. */
const mirrorSettingsLeaves = (target: Settings, source: Settings): void => {
  target.tooltipDelay = source.tooltipDelay;
  target.paused = source.paused;
  target.saveOnExit = source.saveOnExit;
  target.offlineBank = source.offlineBank;
  target.researchQueueAnyOrder = source.researchQueueAnyOrder;
  target.buildingQueueAnyOrder = source.buildingQueueAnyOrder;
  target.shortTabLabels = source.shortTabLabels;
  target.resourceTabIcons = source.resourceTabIcons;
  target.resourceViews.mobile = source.resourceViews.mobile;
  target.resourceViews.tablet = source.resourceViews.tablet;
  target.resourceViews.desktop = source.resourceViews.desktop;
  target.resourceGridScheme = source.resourceGridScheme;
  target.colorPalette = source.colorPalette;
  target.font = source.font;
  target.newLoopDefaultJob = source.newLoopDefaultJob;
  target.shamanAttunement.mode = source.shamanAttunement.mode;
  target.shamanAttunement.fallbackDistrict = source.shamanAttunement.fallbackDistrict;
  target.shamanAttunement.nextLoopFallbackDistrict = source.shamanAttunement.nextLoopFallbackDistrict;
  target.story.maxRebirthEntries = source.story.maxRebirthEntries;
  syncArray(target.story.dismissedHints ??= [], source.story.dismissedHints ?? []);
};

/**
 * Bring a store array in line with a plain array, in place.
 *
 * The store tracks the items of an array, so replacing the array with a fresh
 * copy makes every reader of it re-run, even when the items did not change.
 * Writing the items onto the array the store already holds notifies only the
 * indices that actually moved.
 */
const syncArray = <T, >(target: T[], source: T[]): void => {
  source.forEach((item, index) => {
    if (target[index] !== item) {
      target[index] = item;
    }
  });

  if (target.length > source.length) {
    target.splice(source.length, target.length - source.length);
  }
};

/**
 * Mirror the challenge standing: the active challenge and every challenge's
 * completions. Each challenge's key is written even at zero, because a store
 * reader of a key that did not exist yet is never notified.
 */
const syncChallenges = (state: WorldState, engineState: WorldState): void => {
  state.prestige.activeChallenge = engineState.prestige.activeChallenge ?? null;
  for (const challenge of CHALLENGES) {
    const completions = engineState.prestige.challengeCompletions?.[challenge.id] ?? 0;
    if (state.prestige.challengeCompletions[challenge.id] !== completions) {
      state.prestige.challengeCompletions[challenge.id] = completions;
    }
  }
};

/**
 * Mirror the per-type influence rings. Every type's key is created up front,
 * because a store reader of a key that did not exist yet is never notified.
 */
const syncInfluenceHistory = (state: WorldState, engineState: WorldState): void => {
  for (const key of INFLUENCE_KEYS) {
    state.prestige.influenceHistory[key] ??= [];
    syncArray(state.prestige.influenceHistory[key], engineState.prestige.influenceHistory[key] ?? []);
  }
};

/**
 * Bring a store record in line with a plain one, in place.
 *
 * The same rule as `syncArray` applies: the keys that did not change stay
 * untouched, so only the counts that really moved notify.
 */
const syncRecord = (target: Record<string, number>, source: Record<string, number>): void => {
  for (const [key, value] of Object.entries(source)) {
    if (target[key] !== value) {
      target[key] = value;
    }
  }

  for (const key of Object.keys(target)) {
    if (!(key in source)) {
      delete target[key];
    }
  }
};

/**
 * Bring the pending rebirth in the store in line with the engine's.
 *
 * The rebirth holds the stats of every species, so it is written field by
 * field. A world with no pending rebirth clears the store's, because a
 * rebirth that was confirmed leaves nothing behind.
 */
const syncPendingRebirth = (
  state: WorldState,
  pending: WorldState['pendingRebirth'],
): void => {
  if (!pending) {
    delete state.pendingRebirth;

    return;
  }

  if (!state.pendingRebirth) {
    state.pendingRebirth = {
      before: {},
      after: {},
      composition: {},
      faithPowerGained: 0,
      influenceSnapshot: {},
    };
  }

  for (const [speciesId, stats] of Object.entries(pending.before)) {
    const existing = state.pendingRebirth.before[speciesId];

    if (existing) {
      for (const name of Object.keys(stats) as (keyof Stats)[]) {
        existing[name] = stats[name];
      }
    } else {
      state.pendingRebirth.before[speciesId] = { ...stats };
    }
  }

  for (const [speciesId, stats] of Object.entries(pending.after)) {
    const existing = state.pendingRebirth.after[speciesId];

    if (existing) {
      for (const name of Object.keys(stats) as (keyof Stats)[]) {
        existing[name] = stats[name];
      }
    } else {
      state.pendingRebirth.after[speciesId] = { ...stats };
    }
  }

  // Mirror the composition.
  for (const [speciesId, count] of Object.entries(pending.composition)) {
    state.pendingRebirth.composition[speciesId] = count;
  }

  for (const key of Object.keys(state.pendingRebirth.composition)) {
    if (!(key in pending.composition)) {
      delete state.pendingRebirth.composition[key];
    }
  }

  state.pendingRebirth.faithPowerGained = pending.faithPowerGained ?? 0;
  const snapshot = state.pendingRebirth.influenceSnapshot ?? {};
  for (const [key, value] of Object.entries(pending.influenceSnapshot ?? {})) {
    snapshot[key] = value;
  }
  state.pendingRebirth.influenceSnapshot = snapshot;
  state.pendingRebirth.compactedInfluence = pending.compactedInfluence ?? 0;
  state.pendingRebirth.equipment = { ...(pending.equipment ?? {}) };
  state.pendingRebirth.aetherFloor = pending.aetherFloor ?? 0;
};

/**
 * Bring the store's story log in line with the engine's, in place.
 *
 * The log changes rarely, so it is only rewritten when its head id (the
 * most recent entry) changes. This keeps a `<For>` over the log from
 * rebuilding on every tick.
 */
const syncStoryLog = (state: WorldState, source: WorldState['storyLog']): void => {
  if (state.storyLog[0]?.id === source[0]?.id && state.storyLog.length === source.length) {
    return;
  }

  state.storyLog = source.map((e) => ({ ...e }));
};

/**
 * Mirror the booster-job preferences. The record is replaced as a whole, and
 * only when it changed, so a reader of `state.prestige.boostPreferences`
 * re-runs for a change and not for every tick.
 */
const syncBoostPreferences = (state: WorldState, engineState: WorldState): void => {
  const next = engineState.prestige.boostPreferences ?? {};
  if (JSON.stringify(state.prestige.boostPreferences ?? {}) === JSON.stringify(next)) {return;}
  state.prestige.boostPreferences = Object.fromEntries(Object.entries(next).map(([jobId, techs]) => [jobId, { ...techs }]));
};

/**
 * Mirror the temple boost assignments, like the booster-job preferences:
 * replaced as a whole, and only when they changed.
 */
const syncTempleBoostTargets = (state: WorldState, engineState: WorldState): void => {
  const next = engineState.prestige.templeBoostTargets ?? {};
  if (JSON.stringify(state.prestige.templeBoostTargets ?? {}) === JSON.stringify(next)) {return;}
  state.prestige.templeBoostTargets = Object.fromEntries(Object.entries(next).map(([id, targets]) => [id, [...targets]]));
};

/**
 * Rewrite the store's story log from the engine's, unconditionally.
 *
 * `syncStoryLog` short-circuits when the head id and length are unchanged,
 * which is the right thing on a normal tick. But `markAllStoryRead` only
 * flips the `read` flag on existing entries — same head id, same length —
 * so the short-circuit would skip the update and the reactive `read` leaves
 * would never change. This bypasses that check so the unread signal clears.
 */
const forceStoryLogSync = (state: WorldState, source: WorldState['storyLog']): void => {
  state.storyLog = source.map((e) => ({ ...e }));
};

// Create a game state store with proper typing
export const useGameState = () => {
  // The engine owns the authoritative game state; the store mirrors it
  // reactively so the UI can bind to plain reactive reads.
  //
  // A debug preset (?debugState=X, dev-only) takes over here: it builds the
  // preset world into the engine, clears any saved game so the boot-time
  // restore cannot load the old world back over it, and strips the param
  // from the URL so a plain refresh starts from the preset instead of
  // reloading it.
  const debugPreset = DEBUG ? consumeDebugTakeover() : null;
  const debugState = debugPreset ? buildDebugState(debugPreset) : undefined;
  const gameEngine = new GameEngine(debugState);

  // Create the main game state store. A debug world is cloned: the engine
  // mutates its own copy, and a store wrapping the very same object would
  // see those writes without a notification (the mirror's identity check then
  // skips them), freezing the UI.
  const [state, setState] = createStore<WorldState>(debugState ? structuredClone(debugState) : createInitialState());

  // Resource rates - to be updated by the game loop
  const [resourceRates, setResourceRates] = createSignal<Resource>(EMPTY_RESOURCE_BASE);

  // Set resource rates from external source (game engine)
  const setResourceRatesExternal = (rates: Resource) => {
    setResourceRates(rates);
  };

  // The engine's transient production stalls, mirrored per notify. A
  // signal rather than store state: the stalls are not part of the world,
  // and the UI only needs to know which rows to flag.
  const [productionStalls, setProductionStalls] = createSignal<ProductionStall[]>([]);

  // Get resource production rates
  const getResourceRates = createMemo((): Resource => {
    return resourceRates();
  });

  // Mirror the engine state into the reactive store.
  // Solid 2's store setter takes a single draft callback. The draft is
  // mutated in place, which preserves the identity of existing nested objects
  // so <For> does not rebuild its rows on every tick.
  const mirrorEngineState = () => {
    const engineState = gameEngine.getState();

    setState((state) => {
      state.tick = engineState.tick;
      state.gameTime = engineState.gameTime;
      state.population = gameEngine.getPopulation();
      state.defaultJob = engineState.defaultJob;
      syncArray(state.jobOrder, engineState.jobOrder);

      for (const key of Object.keys(RESOURCES) as ResourceEnum[]) {
        state.resources[key] = engineState.resources[key];
      }

      for (const [jobId, job] of Object.entries(engineState.jobs)) {
        if (state.jobs[jobId]) {
          state.jobs[jobId].workers = job.workers;
          state.jobs[jobId].capacity = job.capacity;
          syncRecord(state.jobs[jobId].species, job.species);
        } else {
          state.jobs[jobId] = { ...job, species: { ...job.species } };
        }
      }

      // A building instance never changes once it exists, so only new ones
      // have to be copied over.
      for (const [buildingId, building] of Object.entries(engineState.buildings)) {
        if (!state.buildings[buildingId]) {
          state.buildings[buildingId] = { ...building };
        }
      }

      // The roster of species is written in one field at a time, because
      // handing the store the engine's own object would be skipped by
      // Solid's identity check.
      for (const [speciesId, species] of Object.entries(engineState.species)) {
        if (state.species[speciesId]) {
          state.species[speciesId].count = species.count;
          state.species[speciesId].name = species.name;
          state.species[speciesId].description = species.description;
          state.species[speciesId].stats.strength = species.stats.strength;
          state.species[speciesId].stats.dexterity = species.stats.dexterity;
          state.species[speciesId].stats.constitution = species.stats.constitution;
          state.species[speciesId].stats.intelligence = species.stats.intelligence;
          state.species[speciesId].stats.wisdom = species.stats.wisdom;
          state.species[speciesId].stats.charisma = species.stats.charisma;
          state.species[speciesId].stats.manaSensitivity = species.stats.manaSensitivity;
          state.species[speciesId].stats.faithEfficiency = species.stats.faithEfficiency;
        } else {
          state.species[speciesId] = { ...species, stats: { ...species.stats } };
        }
      }

      // Mirror building counts
      for (const [id, count] of Object.entries(engineState.buildingCounts)) {
        state.buildingCounts[id] = count;
      }

      // Mirror market orders
      state.market.buys = { ...engineState.market.buys };
      state.market.sells = { ...engineState.market.sells };

      // Mirror the rebirth pool, every species in it.
      state.rebirthPool = { ...engineState.rebirthPool };
      state.equipment = { ...engineState.equipment };

      syncArray(state.unlockedBuildings, engineState.unlockedBuildings);
      syncArray(state.researchedTechnologies, engineState.researchedTechnologies);
      syncRecord(state.techLevels, engineState.techLevels);

      syncPendingRebirth(state, engineState.pendingRebirth);

      // The story log changes rarely (rebirths, event chapters), so it is
      // mirrored by replacing the array when its head id changes. This
      // avoids rebuilding the list on every tick.
      syncStoryLog(state, engineState.storyLog);

      // Monument progress and the avatar's skills, written leaf by leaf so
      // only the fields that moved notify their readers.
      for (const [id, monument] of Object.entries(engineState.monuments)) {
        const mirrored = state.monuments[id];
        if (mirrored) {
          mirrored.completed = monument.completed;
          mirrored.progress = monument.progress;
          mirrored.building = monument.building;
          mirrored.target = monument.target;
          mirrored.lastStepTime = monument.lastStepTime;
        } else {
          state.monuments[id] = { ...monument };
        }
      }
      state.compaction.completed = engineState.compaction.completed;
      state.compaction.progress = engineState.compaction.progress;
      state.compaction.building = engineState.compaction.building;
      state.compaction.target = engineState.compaction.target;
      for (const [id, stage] of Object.entries(engineState.rocket.stages)) {
        const mirrored = state.rocket.stages[id];
        if (mirrored) {
          mirrored.progress = stage.progress;
        } else {
          state.rocket.stages[id] = { ...stage };
        }
      }
      state.rocket.building = engineState.rocket.building;
      state.rocket.launched = engineState.rocket.launched;
      state.prestige.faithPower = engineState.prestige.faithPower;
      syncRecord(state.prestige.purchases, engineState.prestige.purchases);
      syncArray(state.prestige.skills, engineState.prestige.skills);
      syncArray(state.prestige.discoveredTechnologies, engineState.prestige.discoveredTechnologies);
      syncArray(state.researchQueue, engineState.researchQueue);
      syncArray(state.buildingQueue, engineState.buildingQueue);
      syncInfluenceHistory(state, engineState);
      syncChallenges(state, engineState);

      // Village status, leaf by leaf so Diplomacy reacts to a discovery.
      for (const village of engineState.exploration.villages) {
        const mirrored = state.exploration.villages.find((v) => v.id === village.id);
        if (mirrored) {
          mirrored.status = village.status;
        } else {
          state.exploration.villages.push({ ...village });
        }
      }

      mirrorSettingsLeaves(state.settings, engineState.settings);
      state.peakPopulation = engineState.peakPopulation;
      state.cumulativeGameDays = engineState.cumulativeGameDays;
      state.worldMana = engineState.worldMana;
      state.aetherFloor = engineState.aetherFloor;
      state.shamanDistrict = engineState.shamanDistrict;
      syncBoostPreferences(state, engineState);
      syncTempleBoostTargets(state, engineState);
      syncArray(state.prestige.faithSeenOptions, engineState.prestige.faithSeenOptions);
    });

    // The market rates come from the engine's plan for the next tick, so
    // they are mirrored alongside the state they were planned against.
    setMarketTickRates(gameEngine.getMarketTickRates());
    setMarketRates(gameEngine.getMarketRates());
    setMarketFlow(gameEngine.getMarketFlow());

    setProductionStalls(gameEngine.getProductionStalls());
  };

  /**
   * Mirror the engine state into the reactive store, replacing whole
   * subtrees instead of updating them in place.
   *
   * The normal mirror only adds and updates, so a building that a loaded save
   * no longer has would stay in the store forever. A load replaces the
   * subtrees outright, which drops the stale entries.
   */
  const replaceEngineState = () => {
    const engineState = gameEngine.getState();

    setState((state) => {
      state.tick = engineState.tick;
      state.gameTime = engineState.gameTime;
      state.population = gameEngine.getPopulation();
      state.defaultJob = engineState.defaultJob;

      for (const key of Object.keys(RESOURCES) as ResourceEnum[]) {
        state.resources[key] = engineState.resources[key];
      }

      // The order is written onto the array the store already holds, so
      // only the places that really moved notify their readers.
      syncArray(state.jobOrder, engineState.jobOrder);

      state.jobs = {};
      for (const [jobId, job] of Object.entries(engineState.jobs)) {
        state.jobs[jobId] = {
          ...job,
          production: { ...job.production },
          consumption: { ...job.consumption },
          species: { ...job.species },
        };
      }

      state.species = {};
      for (const [speciesId, species] of Object.entries(engineState.species)) {
        state.species[speciesId] = { ...species, stats: { ...species.stats } };
      }

      state.buildings = {};
      for (const [instanceKey, building] of Object.entries(engineState.buildings)) {
        state.buildings[instanceKey] = {
          ...building,
          cost: { ...building.cost },
        };
      }

      state.buildingCounts = { ...engineState.buildingCounts };
      syncArray(state.unlockedBuildings, engineState.unlockedBuildings);

      state.market.buys = { ...engineState.market.buys };
      state.market.sells = { ...engineState.market.sells };

      state.rebirthPool = { ...engineState.rebirthPool };
      state.equipment = { ...engineState.equipment };

      syncPendingRebirth(state, engineState.pendingRebirth);

      state.monuments = {};
      for (const [id, monument] of Object.entries(engineState.monuments)) {
        state.monuments[id] = { ...monument };
      }
      state.compaction = { ...engineState.compaction };
      state.rocket = copyRocket(engineState.rocket);
      state.prestige.faithPower = engineState.prestige.faithPower;
      syncRecord(state.prestige.purchases, engineState.prestige.purchases);
      syncArray(state.prestige.skills, engineState.prestige.skills);
      state.prestige.discoveredTechnologies = [...engineState.prestige.discoveredTechnologies];
      state.researchQueue = [...engineState.researchQueue];
      state.buildingQueue = [...engineState.buildingQueue];
      syncInfluenceHistory(state, engineState);
      syncChallenges(state, engineState);

      state.exploration.villages = engineState.exploration.villages.map((v) => ({ ...v }));

      // A load replaces the whole world, so the story log is replaced too.
      state.storyLog = engineState.storyLog.map((e) => ({ ...e }));
      state.settings = {
        ...engineState.settings,
        shamanAttunement: { ...engineState.settings.shamanAttunement },
        story: {
          ...engineState.settings.story,
          ...(engineState.settings.story.dismissedHints
            ? { dismissedHints: [...engineState.settings.story.dismissedHints] }
            : {}),
        },
      };
      state.peakPopulation = engineState.peakPopulation;
      state.cumulativeGameDays = engineState.cumulativeGameDays;
      state.worldMana = engineState.worldMana;
      state.aetherFloor = engineState.aetherFloor;
      state.shamanDistrict = engineState.shamanDistrict;
      syncBoostPreferences(state, engineState);
      syncTempleBoostTargets(state, engineState);
      syncArray(state.prestige.faithSeenOptions, engineState.prestige.faithSeenOptions);
    });

    setMarketTickRates(gameEngine.getMarketTickRates());
    setMarketRates(gameEngine.getMarketRates());
    setMarketFlow(gameEngine.getMarketFlow());

    setProductionStalls(gameEngine.getProductionStalls());
  };

  /**
   * Load a world into the game.
   *
   * The engine takes the state as the authoritative one, and the store is
   * replaced to match, so no part of the previous world survives.
   */
  const loadState = (newState: WorldState) => {
    gameEngine.loadState(newState);
    replaceEngineState();
  };

  /**
   * Throw the world away and start a new one.
   *
   * The store is replaced to match, so no part of the old world survives.
   */
  const resetState = () => {
    gameEngine.resetState();
    replaceEngineState();
  };

  // Building management
  const buildBuilding = (buildingId: string) => {
    const buildingType = getBuildingType(buildingId);
    if (!buildingType) {
      console.error(`Building ${buildingId} not found`);

      return false;
    }

    // The engine owns the state, so the cost check and the build must both
    // happen there.
    const built = gameEngine.addBuilding(buildingId);
    if (!built) {
      console.error(`Not enough resources to build ${buildingId}`);

      return false;
    }

    mirrorEngineState();

    return true;
  };

  // Job management
  const assignWorkers = (jobId: string, count: number): boolean => {
    const job = state.jobs[jobId];
    if (!job) {
      console.error(`Job ${jobId} not found`);

      return false;
    }

    const assigned = gameEngine.assignWorkers(jobId, count);
    if (!assigned) {
      console.error(`Could not assign ${count} workers to ${jobId}`);

      return false;
    }

    mirrorEngineState();

    return true;
  };

  /**
   * Move a job up or down in the priority order.
   *
   * @param direction -1 to move the job up, 1 to move it down.
   */
  const moveJob = (jobId: string, direction: -1 | 1): boolean => {
    const moved = gameEngine.moveJob(jobId, direction);

    if (!moved) {
      return false;
    }

    mirrorEngineState();

    return true;
  };

  /**
   * Move a job to a given place in the priority order.
   *
   * @param targetIndex - The place to move it to, counted among the visible jobs.
   */
  const reorderJob = (jobId: string, targetIndex: number): boolean => {
    const moved = gameEngine.reorderJob(jobId, targetIndex);

    if (!moved) {
      return false;
    }

    mirrorEngineState();

    return true;
  };

  /**
   * True when the player has enough gold to rebirth.
   *
   * Reads from the reactive store so the memo re-runs when gold changes.
   */
  const isRebirthUnlocked = (): boolean => isRebirthUnlockedState(state);

  const canRebirth = (): boolean => {
    void state.resources.food;

    return canRebirthState(state);
  };

  /**
   * The rebirth the player is in the middle of, if any.
   *
   * Read from the mirrored store, so the view comes and goes with the
   * rebirth.
   */
  const getPendingRebirth = () => state.pendingRebirth ?? null;

  /**
   * Start a rebirth.
   *
   * The player is taken out of the village and shown what the rebirth
   * brings. The world is left alone until they confirm it.
   */
  const beginRebirth = (): boolean => {
    const begun = gameEngine.beginRebirth();

    if (!begun) {
      return false;
    }

    mirrorEngineState();

    return true;
  };

  /**
   * Carry out the pending rebirth.
   *
   * The world is replaced by a new one, so the store is replaced to match.
   */
  const confirmRebirth = (challengeId?: string): boolean => {
    const confirmed = gameEngine.confirmRebirth(challengeId);

    if (!confirmed) {
      return false;
    }

    replaceEngineState();

    return true;
  };

  /** The id of the challenge the player is in, or null. */
  const getActiveChallengeId = (): string | null => state.prestige.activeChallenge ?? null;

  /** How many times a challenge has been completed. */
  const getChallengeCompletions = (challengeId: string): number =>
    state.prestige.challengeCompletions[challengeId] ?? 0;

  /** Whether the Challenge Loop button shows: the avatar has the skill and is in no challenge. */
  const canStartChallengeLoop = (): boolean => canStartChallengeLoopState(state);

  /** Whether a challenge can be started now. */
  const canStartChallenge = (challengeId: string): boolean => canStartChallengeState(state, challengeId);

  /** The research a challenge's goal asks for this time round, or undefined for another kind of goal. */
  const getChallengeResearchTarget = (challengeId: string): number | undefined => {
    const challenge = getChallenge(challengeId);

    return challenge ? getChallengeResearchTargetState(state, challenge) : undefined;
  };

  /** Give up the active challenge; no reward is granted and the world is left as it is. */
  const cancelChallenge = (): boolean => {
    const cancelled = gameEngine.cancelChallenge();
    mirrorEngineState();

    return cancelled;
  };

  /** The equipment the next world will wear while a rebirth is pending, else this world's. */
  const getOwnedEquipment = (): Record<string, number> =>
    state.pendingRebirth?.equipment ?? state.equipment;

  /** Compacted influence made at time travel and not yet put into equipment. */
  const getUnallocatedCompactedInfluence = (): number => {
    void state.pendingRebirth?.compactedInfluence;
    for (const id of Object.keys(EQUIPMENT)) {void state.pendingRebirth?.equipment?.[id];}

    return gameEngine.getUnallocatedCompactedInfluence();
  };

  /** Set how much compacted influence one equipment holds. */
  const setEquipmentAllocation = (equipmentId: string, count: number): boolean => {
    const done = gameEngine.setEquipmentAllocation(equipmentId, count);

    if (done) {
      mirrorEngineState();
    }

    return done;
  };

  /** The aether the pullers can draw on: the pool plus what is left of the floor. */
  const getAetherAvailable = (): number => {
    void state.worldMana;
    void state.aetherFloor;
    void state.gameTime;

    return gameEngine.getAetherAvailable();
  };

  /** The aether floor this loop: purchased, what is left, and when it next steps. */
  const getAetherFloorSchedule = () => {
    void state.aetherFloor;
    void state.gameTime;

    return gameEngine.getAetherFloorSchedule();
  };

  /** The aether crystals held, which carry through time travel. */
  const getAetherCrystals = (): number => state.resources.aether_crystals;

  /** The aether floor the pending time travel leaves in the next world. */
  const getPendingAetherFloor = (): number => state.pendingRebirth?.aetherFloor ?? 0;

  /** Set the aether floor the pending time travel buys with crystals. */
  const setAetherFloor = (floor: number): boolean => {
    const done = gameEngine.setAetherFloor(floor);

    if (done) {
      mirrorEngineState();
    }

    return done;
  };

  /**
   * The pool of races available for the next village.
   */
  const getRebirthPool = (): WorldState['rebirthPool'] =>
    gameEngine.getRebirthPool();

  /**
   * Update the composition of the next village.
   */
  const setComposition = (composition: Record<string, number>): boolean => {
    const done = gameEngine.setComposition(composition);

    if (!done) {
      return false;
    }

    mirrorEngineState();

    return true;
  };

  // ---------------------------------------------------------------------------
  // Faith Power — the rebirth-type prestige currency. Earned at rebirth,
  // spent in the rebirth view on permanent upgrades that apply to every
  // future world. Delegates to the engine, the single source of truth.
  // ---------------------------------------------------------------------------

  /** Banked, unspent Faith Power. */
  const getFaithPower = (): number => state.prestige.faithPower;

  /** Faith Power a rebirth from this world would earn. */
  const getFaithPowerGained = (): number => gameEngine.getFaithPowerGained();

  /** Current World Influence (per-world; resets each rebirth). */
  const getWorldInfluence = (): number => gameEngine.getWorldInfluence();

  /** Reads every leaf the temple boost slots depend on, so callers track them. */
  const trackTempleBoosts = (): void => {
    for (const monument of MONUMENTS) {
      void state.monuments[monument.id]?.completed;
    }
    void state.prestige.faithPower;
    void state.prestige.templeBoostTargets;
  };

  /** Every temple boost slot, with the job it is assigned to. */
  const getTempleBoostSlots = createMemo((): TempleBoostSlot[] => {
    trackTempleBoosts();

    return gameEngine.getTempleBoostSlots();
  });

  /** Whether any Devotion that unlocks temple boosts is owned (the Temple Boost column shows). */
  const hasAnyTempleBoostDevotion = createMemo((): boolean => {
    void state.prestige.faithPower;
    for (const key of Object.keys(state.prestige.purchases)) {
      void state.prestige.purchases[key];
    }

    return gameEngine.hasAnyTempleBoostDevotion();
  });

  /** The temple boost on one job's production (1 with no slot assigned). */
  const getJobTempleBoost = (jobId: string): number => {
    trackTempleBoosts();

    return gameEngine.getJobTempleBoost(jobId);
  };

  /** Whether the job holds a temple boost slot that is in effect. */
  const isJobTempleBoosted = (jobId: string): boolean => {
    trackTempleBoosts();

    return gameEngine.isJobTempleBoosted(jobId);
  };

  /** Temple boost slots that are available but assigned to no job. */
  const getUnassignedTempleBoostCount = (): number =>
    getTempleBoostSlots().filter((slot) => slot.jobId === null || slot.locked).length;

  /** Assign a temple boost slot to a job, or unassign it with null. */
  const setTempleBoost = (monumentId: string, slot: number, jobId: string | null): boolean => {
    const ok = gameEngine.setTempleBoost(monumentId, slot, jobId);
    mirrorEngineState();

    return ok;
  };

  /** Accrual multiplier scaling overflow → one influence type (>= 1). */
  const getInfluenceAccrualMultiplier = (): number => gameEngine.getInfluenceAccrualMultiplier();

  /** Rings of prior births' influence snapshots per type, most-recent first. */
  const getInfluenceHistory = (): Record<string, number[]> => gameEngine.getInfluenceHistory();

  /**
   * The resources panel's WI(N) rows: each loop's per-type snapshots and the
   * monuments reading it. Tracks the mirrored rings, finished copies, the
   * building toggles, and researched techs.
   */
  const getWiPanelRows = (): WiPanelRow[] => {
    void state.researchedTechnologies.length;
    for (const monument of MONUMENTS) {
      void state.monuments[monument.id]?.completed;
      void state.monuments[monument.id]?.building;
    }

    return getWiPanelRowsState(state);
  };

  /** Each monument slot's WI effect; tracks the finished-copy counts. */
  const getWiSlotEffects = (): WiSlotEffect[] => {
    for (const monument of MONUMENTS) {
      void state.monuments[monument.id]?.completed;
    }

    return gameEngine.getWiSlotEffects();
  };

  // The Faith ledger's counts and costs come from the engine, which the
  // store cannot observe. Every buy spends Faith Power, which is mirrored, so
  // reading it here makes each getter re-run after a purchase.
  const trackFaithOfferings = (): void => {
    void state.prestige.skills.length;
    void state.prestige.faithSeenOptions.length;
    for (const key of Object.keys(state.prestige.purchases)) {
      void state.prestige.purchases[key];
    }
  };

  const trackFaithLedger = (): void => {
    void state.prestige.faithPower;
    void state.prestige.templeBoostTargets;
    void state.prestige.faithSeenOptions.length;
  };

  /**
   * Every Faith purchase owned, for the dialog's purchases tab. Reads each
   * ledger key and its count so the list re-runs on a buy.
   */
  const getFaithPurchases = (): FaithPurchase[] => {
    for (const key of Object.keys(state.prestige.purchases)) {
      void state.prestige.purchases[key];
    }
    trackFaithLedger();

    return gameEngine.getFaithPurchases();
  };

  /**
   * The option ids each Faith screen tab offers. The offering depends on the
   * skills and purchases, so those leaves are read to subscribe.
   */
  const getFaithTabOptions = (): Record<FaithTabId, string[]> => {
    trackFaithOfferings();

    return gameEngine.getFaithTabOptions();
  };

  /** The Faith screen tabs holding an option the player has never seen. */
  const getFaithTabsWithNewOptions = (): FaithTabId[] => {
    trackFaithOfferings();

    return gameEngine.getFaithTabsWithNewOptions();
  };

  /** Whether a simple Faith buy is offered at all. */
  const isFaithBuyOffered = (id: SimpleFaithBuyId): boolean => {
    trackFaithOfferings();

    return gameEngine.isFaithBuyOffered(id);
  };

  /** Whether a smith perk line is offered. */
  const isSmithPerkOffered = (smithJobId: string): boolean => {
    trackFaithOfferings();

    return gameEngine.isSmithPerkOffered(smithJobId);
  };

  /** The Lineage stats the Faith screen offers. */
  const getOfferedLineageStats = (): readonly StatName[] => {
    trackFaithOfferings();

    return gameEngine.getOfferedLineageStats();
  };

  /** Record that a Faith screen tab was viewed. */
  const markFaithTabSeen = (tab: FaithTabId): void => gameEngine.markFaithTabSeen(tab);

  /** How many of a simple Faith buy the player owns. */
  const getFaithBuyCount = (id: SimpleFaithBuyId): number => {
    trackFaithLedger();

    return gameEngine.getFaithBuyCount(id);
  };

  /** Whether a simple Faith buy is affordable (and not a maxed one-time). */
  const canAffordFaithBuy = (id: SimpleFaithBuyId): boolean => {
    trackFaithLedger();

    return gameEngine.canAffordFaithBuy(id);
  };

  /** Buy a simple Faith upgrade. Mirrors the ledger after. */
  const purchaseFaithBuy = (id: SimpleFaithBuyId): boolean => {
    if (!gameEngine.purchaseFaithBuy(id)) {
      return false;
    }
    mirrorEngineState();

    return true;
  };

  /** How many City Vault buys the player owns for one resource. */
  const getCityVaultCount = (resource: CappedResource): number => {
    trackFaithLedger();

    return gameEngine.getCityVaultCount(resource);
  };

  /** The Faith Power cost of the next City Vault buy for one resource. */
  const getCityVaultCost = (resource: CappedResource): number => {
    trackFaithLedger();

    return gameEngine.getCityVaultCost(resource);
  };

  /** Whether the next City Vault buy for a resource is affordable. */
  const canAffordCityVault = (resource: CappedResource): boolean => {
    trackFaithLedger();

    return gameEngine.canAffordCityVault(resource);
  };

  /** Buy a City Vault for one resource. Mirrors the ledger after. */
  const purchaseCityVault = (resource: CappedResource): boolean => {
    if (!gameEngine.purchaseCityVault(resource)) {
      return false;
    }
    mirrorEngineState();

    return true;
  };

  /** The capped resources a City Vault buy may target. */
  const getCityVaultEligibleResources = (): readonly CappedResource[] =>
    gameEngine.getCityVaultEligibleResources();

  // Trade partners come from village status and Faith purchases, which the
  // engine reads from its own state. Read the mirrored leaves so a befriended
  // village or a new Faith buy re-runs the getters.
  const trackTradePartners = (): void => {
    for (const village of state.exploration.villages) {
      void village.status;
    }
    for (const key of Object.keys(state.prestige.purchases)) {
      void state.prestige.purchases[key];
    }
  };

  /** Whether a resource has a trade partner (friendly village or Faith buy). */
  const hasTradePartner = (resource: ResourceEnum): boolean => {
    trackTradePartners();

    return gameEngine.hasTradePartner(resource);
  };

  /** The resources tradable at market right now (catalog-tradable + partner). */
  const getTradableResources = (): readonly ResourceEnum[] => {
    trackTradePartners();

    return gameEngine.getTradableResources();
  };

  /** How many Trade Partner buys the player owns for one resource (0 or 1). */
  const getTradePartnerCount = (resource: ResourceEnum): number => {
    trackFaithLedger();

    return gameEngine.getTradePartnerCount(resource);
  };

  /** The Faith Power cost to guarantee a trade partner for one resource. */
  const getTradePartnerCost = (resource: ResourceEnum): number => {
    trackFaithLedger();

    return gameEngine.getTradePartnerCost(resource);
  };

  /** Whether the Trade Partner buy for one resource is affordable. */
  const canAffordTradePartner = (resource: ResourceEnum): boolean => {
    trackFaithLedger();

    return gameEngine.canAffordTradePartner(resource);
  };

  /** Buy a trade partner for one resource. Mirrors the ledger after. */
  const purchaseTradePartner = (resource: ResourceEnum): boolean => {
    if (!gameEngine.purchaseTradePartner(resource)) {
      return false;
    }
    mirrorEngineState();

    return true;
  };

  /** The tradable resources a Trade Partner buy may target. */
  const getTradePartnerEligibleResources = (): readonly ResourceEnum[] =>
    gameEngine.getTradePartnerEligibleResources();

  /** How many Extra Trade Routes Faith buys the player owns. */
  const getExtraTradeRoutesCount = (): number => {
    trackFaithLedger();

    return gameEngine.getExtraTradeRoutesCount();
  };

  /** The Faith Power cost of the next Extra Trade Routes buy. */
  const getExtraTradeRoutesCost = (): number => {
    trackFaithLedger();

    return gameEngine.getExtraTradeRoutesCost();
  };

  /** Whether the next Extra Trade Routes buy is affordable. */
  const canAffordExtraTradeRoutes = (): boolean => {
    trackFaithLedger();

    return gameEngine.canAffordExtraTradeRoutes();
  };

  /** Buy an Extra Trade Route. Mirrors the ledger after. */
  const purchaseExtraTradeRoutes = (): boolean => {
    if (!gameEngine.purchaseExtraTradeRoutes()) {
      return false;
    }
    mirrorEngineState();

    return true;
  };

  /** A monument's Devotion level owned. */
  const getDevotionLevel = (monumentId: string): number => {
    trackFaithLedger();

    return gameEngine.getDevotionLevel(monumentId);
  };

  /** The Faith Power cost of a monument's next Devotion level (0 when maxed out). */
  const getDevotionCost = (monumentId: string): number => {
    trackFaithLedger();

    return gameEngine.getDevotionCost(monumentId);
  };

  /** Whether a monument's next Devotion level can be bought. */
  const canAffordDevotion = (monumentId: string): boolean => {
    trackFaithLedger();

    return gameEngine.canAffordDevotion(monumentId);
  };

  /** Buy a monument's next Devotion level. Mirrors the ledger after. */
  const purchaseDevotion = (monumentId: string): boolean => {
    if (!gameEngine.purchaseDevotion(monumentId)) {
      return false;
    }
    mirrorEngineState();

    return true;
  };

  /** A smith perk's level owned (0 to its top level). */
  const getSmithPerkLevel = (smithJobId: string): number => {
    trackFaithLedger();

    return gameEngine.getSmithPerkLevel(smithJobId);
  };

  /** The Faith Power cost of a smith perk's next level (0 when maxed out). */
  const getSmithPerkCost = (smithJobId: string): number => {
    trackFaithLedger();

    return gameEngine.getSmithPerkCost(smithJobId);
  };

  /** Whether a smith perk's next level can be bought. */
  const canAffordSmithPerk = (smithJobId: string): boolean => {
    trackFaithLedger();

    return gameEngine.canAffordSmithPerk(smithJobId);
  };

  /** Buy a smith perk's next level. Mirrors the ledger after. */
  const purchaseSmithPerk = (smithJobId: string): boolean => {
    if (!gameEngine.purchaseSmithPerk(smithJobId)) {
      return false;
    }
    mirrorEngineState();

    return true;
  };

  /** A raw resource's Single Yield level owned (0 to its top level). */
  const getSingleYieldLevel = (resource: ResourceEnum): number => {
    trackFaithLedger();

    return gameEngine.getSingleYieldLevel(resource);
  };

  /** The Faith Power cost of a resource's next Single Yield level (0 when maxed out). */
  const getSingleYieldCost = (resource: ResourceEnum): number => {
    trackFaithLedger();

    return gameEngine.getSingleYieldCost(resource);
  };

  /** Whether a resource's next Single Yield level can be bought. */
  const canAffordSingleYield = (resource: ResourceEnum): boolean => {
    trackFaithLedger();

    return gameEngine.canAffordSingleYield(resource);
  };

  /** Buy a resource's next Single Yield level. Mirrors the ledger after. */
  const purchaseSingleYield = (resource: ResourceEnum): boolean => {
    if (!gameEngine.purchaseSingleYield(resource)) {
      return false;
    }
    mirrorEngineState();

    return true;
  };

  /** The raw resources ever discovered in any loop. Reads the reactive discovered-tech ledger. */
  const getSingleYieldDiscoveredResources = (): readonly ResourceEnum[] => {
    void state.prestige.discoveredTechnologies.length;

    return gameEngine.getSingleYieldDiscoveredResources();
  };

  /** How many Lineage buys the player owns for one species+stat. */
  const getLineageCount = (speciesId: string, stat: StatName): number => {
    trackFaithLedger();

    return gameEngine.getLineageCount(speciesId, stat);
  };

  /** The Faith Power cost of the next Lineage buy for a species+stat. */
  const getLineageCost = (speciesId: string, stat: StatName): number => {
    trackFaithLedger();

    return gameEngine.getLineageCost(speciesId, stat);
  };

  /** Whether the next Lineage buy for a species+stat is affordable. */
  const canAffordLineage = (speciesId: string, stat: StatName): boolean => {
    trackFaithLedger();

    return gameEngine.canAffordLineage(speciesId, stat);
  };

  /** Buy a Lineage upgrade for a species+stat. Mirrors the ledger after. */
  const purchaseLineage = (speciesId: string, stat: StatName): boolean => {
    if (!gameEngine.purchaseLineage(speciesId, stat)) {
      return false;
    }
    mirrorEngineState();

    return true;
  };

  // ---------------------------------------------------------------------------
  // Story history
  // ---------------------------------------------------------------------------

  /** The story log, most recent entry first. Reads the reactive store. */
  const getStoryLog = () => state.storyLog;

  /** The story log settings. */
  const getStorySettings = () => state.settings.story;

  /** The id of the most recent story entry, or null when empty. */
  const getLatestStoryEntryId = (): string | null =>
    gameEngine.getLatestStoryEntryId();

  /**
   * Add a story entry. Delegates to the engine (the single writer) and
   * mirrors the result. Returns the entry the engine recorded.
   */
  const addStoryEntry = (entry: Parameters<typeof gameEngine.addStoryEntry>[0]) => {
    const recorded = gameEngine.addStoryEntry(entry);
    mirrorEngineState();

    return recorded;
  };

  /**
   * Mark every story entry read. Delegates to the engine (single writer)
   * and mirrors the result so the reactive unread signal updates.
   */
  const markAllStoryRead = () => {
    gameEngine.markAllStoryRead();
    // The engine only flipped `read` flags, so the normal mirror's
    // syncStoryLog short-circuits (same head id + length) and the reactive
    // `read` leaves never update. Force a full log rewrite instead.
    setState((state) => {
      forceStoryLogSync(state, gameEngine.getState().storyLog);
    });
  };

  /**
   * Whether any story entry is still unread. Reads the reactive store
   * leaves (each entry's `read` flag) so the header indicator updates the
   * moment entries are marked read.
   */
  const hasUnreadStory = (): boolean => {
    for (const entry of state.storyLog) {
      if (!entry.read) {return true;}
    }

    return false;
  };

  /** The latent mana in the world pool. Reads the reactive store. */
  const getWorldMana = (): number => state.worldMana;

  /**
   * The district the shamans boost and the multiplier it gets. The rules read
   * the mirrored store, so the pool, the staffing and the species stats are
   * all tracked.
   */
  const getShamanBoost = (): { district: WorldState['shamanDistrict']; boost: number } => ({
    district: state.shamanDistrict,
    boost: getShamanBoostState(state),
  });

  /**
   * What a configurable booster job can power, and what the choice costs.
   * Reads the mirrored settings and the researched techs, then delegates.
   */
  const getBoostTargets = (jobId: string) => {
    void state.prestige.boostPreferences;
    void state.researchedTechnologies.length;

    return gameEngine.getBoostTargets(jobId);
  };

  /** Whether the steam engineers are powering the job right now. */
  const isJobSteamPowered = (jobId: string): boolean => {
    void state.prestige.boostPreferences;
    void state.researchedTechnologies.length;
    void state.jobs['steam_engineer']?.workers;

    return gameEngine.isJobSteamPowered(jobId);
  };

  /** Turn one target of a configurable booster job on or off. Mirrors after. */
  const setBoostTarget = (jobId: string, techId: string, enabled: boolean) => {
    gameEngine.setBoostTarget(jobId, techId, enabled);
    mirrorEngineState();
  };

  /** The player's shaman settings. Reads the reactive store. */
  const getShamanAttunement = () => state.settings.shamanAttunement;

  /** Change the shaman settings. Mirrors the chosen district after. */
  const setShamanAttunement = (partial: Parameters<typeof gameEngine.setShamanAttunement>[0]) => {
    gameEngine.setShamanAttunement(partial);
    mirrorEngineState();
  };

  /** Update the story log settings (e.g. the rebirth-entry cap). */
  const setStorySettings = (partial: Parameters<typeof gameEngine.setStorySettings>[0]) => {
    gameEngine.setStorySettings(partial);
    mirrorEngineState();
  };

  /** Whether a story hint is dismissed. Reads the reactive store. */
  const isStoryHintDismissed = (storyId: string): boolean =>
    (state.settings.story.dismissedHints ?? []).includes(storyId);

  const dismissStoryHint = (storyId: string) => {
    gameEngine.dismissStoryHint(storyId);
    mirrorEngineState();
  };

  const restoreStoryHints = () => {
    gameEngine.restoreStoryHints();
    mirrorEngineState();
  };

  /** Trim the rebirth entries to the last `keepCount`, keeping all others. */
  const trimRebirthLog = (keepCount: number) => {
    gameEngine.trimRebirthLog(keepCount);
    mirrorEngineState();
  };

  const setDefaultJob = (jobId: string): boolean => {
    const success = gameEngine.setDefaultJob(jobId);
    if (!success) {
      console.error(`Cannot set ${jobId} as default job`);

      return false;
    }

    mirrorEngineState();

    return true;
  };

  const getAvailableWorkers = (): number => {
    const defaultJobId = state.defaultJob;
    const totalAssigned = Object.values(state.jobs)
      .filter((j) => j.id !== defaultJobId)
      .reduce((sum, j) => sum + j.workers, 0);

    return Math.max(0, state.population - totalAssigned);
  };

  // Market management
  const setMarketAllocation = (
    action: MarketAction,
    resource: MarketResource,
    count: number,
  ): boolean => {
    const allocated = gameEngine.setMarketAllocation(action, resource, count);
    if (!allocated) {
      console.error(`Could not allocate ${count} ${resource} ${action} slots`);

      return false;
    }

    mirrorEngineState();

    return true;
  };

  const getMarketOrders = () => state.market;

  /**
   * Release the buy and the sell order for `resource`.
   *
   * The resource stops being traded and the trades both orders held are
   * freed.
   */
  const clearMarketAllocation = (resource: MarketResource): boolean => {
    const cleared = gameEngine.clearMarketAllocation(resource);
    if (!cleared) {
      console.error(`Could not clear the market orders for ${resource}`);

      return false;
    }

    mirrorEngineState();

    return true;
  };

  const isMarketBuilt = () => isMarketBuiltState(state);

  /**
   * Merchants available to trade.
   *
   * Reads from the reactive store so the count stays reactive.
   */
  const getMerchantCount = (): number => getMerchantCountState(state);

  /**
   * Caravanserai that are completed.
   *
   * Reads from the reactive store so the count stays reactive.
   */
  const getCaravanseraiCount = (): number => getCaravanseraiCountState(state);

  /**
   * Whether a building type is gated by the friendly-village count, so the
   * UI can disable its build button until a village turns friendly.
   */
  const isVillageGatedBuilding = (buildingId: string): boolean =>
    gameEngine.isVillageGatedBuilding(buildingId);

  /**
   * How many more of a village-gated building the player may build. Zero
   * means the button stays disabled; a non-gated building returns Infinity.
   */
  const getVillageGatedBuildRemaining = (buildingId: string): number =>
    gameEngine.getVillageGatedBuildRemaining(buildingId);

  /** The friendly-village count, used to gate market/caravanserai builds. */
  const getFriendlyVillageCount = (): number => gameEngine.getFriendlyVillageCount();

  /**
   * The Diplomacy tab badge counts. Reads each village's status leaf so the
   * memo re-runs when a village is discovered or turns friendly.
   */
  const getVillageCounts = createMemo((): { friendly: number; discovered: number } => {
    for (const village of state.exploration.villages) {
      void village.status;
    }

    return {
      friendly: gameEngine.getFriendlyVillageCount(),
      discovered: gameEngine.getDiscoveredVillageCount(),
    };
  });

  /** Every village on the map, in discovery order. Reads the reactive store. */
  const getVillages = (): Village[] => state.exploration.villages;

  /**
   * The maximum number of copies of a building that may exist, given the
   * techs researched. Infinity means no cap. Used to gate builds and to
   * surface the limit in the building tooltip.
   */
  const getBuildingCap = (buildingId: string): number => {
    // The engine reads its own state, so subscribe to what the cap follows.
    void state.researchedTechnologies.length;
    const levelTech = getBuildingType(buildingId)?.maxBuildingsFromTechLevel;
    if (levelTech) {void state.techLevels[levelTech];}
    const source = getBuildingType(buildingId)?.maxBuildingsFromBuilding;
    if (source) {void state.buildingCounts[source];}

    return gameEngine.getBuildingCap(buildingId);
  };

  /**
   * How many more of a capped building the player may build. Zero means
   * the button stays disabled; a non-capped building returns Infinity.
   */
  const getBuildingBuildRemaining = (buildingId: string): number => {
    void getBuildingCap(buildingId);
    void state.buildingCounts[buildingId];

    return gameEngine.getBuildingBuildRemaining(buildingId);
  };

  /**
   * Total trade positions the merchants can carry per tick.
   *
   * Each caravanserai gives every merchant one more position.
   */
  const getMarketTradeCapacity = (): number =>
    getMarketTradeCapacityState(state);

  /**
   * Trades still free, across buys and sells.
   *
   * Every unit of an order occupies one of the merchants' trades, so the
   * quantity in use is what counts against the merchant capacity.
   */
  const getFreeMarketTrades = (): number => {
    return getFreeTradesState(state);
  };

  /**
   * Net resource change per tick that the market orders will settle.
   *
   * The engine plans the tick's trades from the current state, so this
   * matches what actually settles: a buy that cannot be paid for does not
   * show up here.
   */
  const [marketTickRates, setMarketTickRates] = createSignal<Resource>(EMPTY_RESOURCE_BASE);

  // The market's own per-second rates, with no job production mixed in.
  const [marketRates, setMarketRates] = createSignal<Resource>(EMPTY_RESOURCE_BASE);

  // The units bought and sold per second, split by direction.
  const [marketFlow, setMarketFlow] = createSignal<MarketFlow>({ bought: {}, sold: {} });

  const getMarketTickRates = (): Resource => marketTickRates();

  const getMarketRates = (): Resource => marketRates();

  const getMarketFlow = (): MarketFlow => marketFlow();

  // Simple state accessors
  const getTick = () => state.tick;
  const getResources = () => state.resources;
  const getPopulation = () => state.population;

  /**
   * The people the huts, the city center, and any tech-gated housing can hold.
   *
   * Reads from the reactive store so the figure stays reactive.
   */
  const getPopulationCapacity = (): number => getPopulationCapacityState(state);

  const getHousingBreakdown = (): Array<{ label: string; value: number }> =>
    getHousingBreakdownState(state);

  const getMaxStorage = (resource: CappedResource): number =>
    getMaxStorageState(state, resource);

  const getStorageBreakdown = (
    resource: CappedResource,
  ): StorageBreakdownEntry[] =>
    getStorageBreakdownState(state, resource);

  /**
   * The per-source breakdown of a resource's rate.
   *
   * Delegates to the engine, the single source for rates, so the breakdown
   * always agrees with the rate shown in the resources panel.
   */
  const getResourceBreakdown = (resource: ResourceEnum): ResourceBreakdown =>
    gameEngine.getResourceBreakdown(resource);

  /**
   * The per-source breakdown of an accrued influence resource's rate, in
   * units per second. Delegates to the engine so the tooltip agrees with the
   * realized accrual. Returns [] for world_influence (derived) and any
   * non-influence resource.
   */
  const getInfluenceBreakdown = (resource: ResourceEnum): BreakdownEntry[] =>
    gameEngine.getInfluenceBreakdown(resource);

  /**
   * The resources whose producers are waiting on inputs, mirrored from the
   * engine. Delegates to the engine, the single source for rates.
   */
  const getProductionStalls = createMemo((): ProductionStall[] => productionStalls());

  const getJobs = () => state.jobs;
  const getBuildings = () => state.buildings;
  const getGameTime = () => state.gameTime;
  const getBuildingCounts = () => state.buildingCounts;

  // Building catalog for the unlocked building types
  const getBuildingCatalog = (): BuildingType[] =>
    BUILDING_TYPES.filter((type) => state.unlockedBuildings.includes(type.id));

  // Technology catalog for the UI
  const getTechnologyCatalog = (): TechnologyEntry[] => gameEngine.getTechnologyCatalog();

  // Read technology state from the Solid store so the UI reacts when
  // research points change or a technology is completed.
  const isTechnologyResearched = (techId: string): boolean =>
    isTechnologyResearchedState(state, techId);

  /** A tech's purchase level (0 unresearched); reads the store for tracking. */
  const getTechLevel = (techId: string): number => {
    void state.researchedTechnologies.length;
    void state.techLevels[techId];

    return getTechLevelState(state, techId);
  };

  /** The research cost of a tech's next purchase. */
  const getTechResearchCost = (techId: string): number => getTechResearchCostState(
    state,
    techId,
  );

  /** The material bill of a tech's next purchase; reads the store for tracking. */
  const getTechMaterialCost = (techId: string) => {
    void state.researchedTechnologies.length;
    void state.techLevels[techId];

    return getTechMaterialCostState(state, techId);
  };

  /** Whether this world wears a piece of equipment; reads the store for tracking. */
  const hasEquipment = (equipmentId: string): boolean => (state.equipment[equipmentId] ?? 0) > 0;

  const canResearch = (techId: string): boolean => {
    return canResearchState(state, techId);
  };

  const canAffordResearch = (techId: string): boolean => {
    return canAffordResearchState(state, techId);
  };

  /** Whether the avatar owns Instinctive Memory, which opens the research queue. */
  const hasResearchQueue = (): boolean => hasResearchQueueState(state);

  /** Whether a tech from an earlier loop shows on the research tab. Reads the reactive store. */
  const isTechRemembered = (techId: string): boolean => {
    void state.researchedTechnologies.length;
    void state.prestige.discoveredTechnologies.length;

    return isTechRememberedState(state, techId);
  };

  const canQueueTechnology = (techId: string): boolean => {
    void state.researchedTechnologies.length;
    void state.prestige.discoveredTechnologies.length;

    return canQueueTechState(state, techId);
  };

  /** The research queue, front first. */
  const getResearchQueue = (): readonly string[] => state.researchQueue;

  /** A tech's 1-based place in the research queue, or 0 when it is not queued. */
  const getResearchQueuePosition = (techId: string): number => state.researchQueue.indexOf(techId) + 1;

  const queueTechnology = (techId: string): boolean => {
    const queued = gameEngine.queueTechnology(techId);
    if (queued) {mirrorEngineState();}

    return queued;
  };

  const dequeueTechnology = (techId: string): boolean => {
    const removed = gameEngine.dequeueTechnology(techId);
    if (removed) {mirrorEngineState();}

    return removed;
  };

  const clearResearchQueue = (): void => {
    gameEngine.clearResearchQueue();
    mirrorEngineState();
  };

  const getResearchQueueAnyOrder = (): boolean => state.settings.researchQueueAnyOrder;

  /**
   * The research queue's warnings. The engine's pure rule runs over the
   * store, so it reads the storage leaves (buildings, ceramists, researched
   * techs, monuments, Faith buys), the queue and the order setting itself.
   */
  const getResearchQueueWarnings = (): ResearchQueueWarning[] =>
    getResearchQueueWarningsState(state);

  /** Whether the avatar owns Building Queue, which opens the building queue. */
  const hasBuildingQueue = (): boolean => hasBuildingQueueState(state);

  /** The building queue, front first. */
  const getBuildingQueue = (): readonly string[] => state.buildingQueue;

  /** Whether a building can go on the queue now: the skill, an unlocked building, room in the queue, a copy left to build. */
  const canQueueBuilding = (buildingId: string): boolean => {
    void state.buildingQueue.length;
    void state.unlockedBuildings.length;
    void state.prestige.skills.length;

    return canQueueBuildingState(state, buildingId)
      && getBuildingBuildRemaining(buildingId) > 0
      && getVillageGatedBuildRemaining(buildingId) > 0;
  };

  /** Whether the queue entry at `index` costs more of a resource than its storage cap holds. */
  const isQueuedBuildingOverCap = (index: number): boolean => {
    for (const id of state.buildingQueue) {void state.buildingCounts[id];}
    void state.researchedTechnologies.length;
    void state.prestige.skills.length;
    for (const key of CAPPED_RESOURCES) {
      void state.resources[key];
      void getMaxStorage(key);
    }

    return isQueuedBuildingOverCapState(state, index);
  };

  const queueBuilding = (buildingId: string): boolean => {
    const queued = gameEngine.queueBuilding(buildingId);
    if (queued) {mirrorEngineState();}

    return queued;
  };

  const dequeueBuilding = (index: number): boolean => {
    const removed = gameEngine.dequeueBuilding(index);
    if (removed) {mirrorEngineState();}

    return removed;
  };

  const clearBuildingQueue = (): void => {
    gameEngine.clearBuildingQueue();
    mirrorEngineState();
  };

  const getBuildingQueueAnyOrder = (): boolean => state.settings.buildingQueueAnyOrder;

  const setBuildingQueueAnyOrder = (anyOrder: boolean): void => {
    gameEngine.setBuildingQueueAnyOrder(anyOrder);
    mirrorEngineState();
  };

  const getSettings = () => state.settings;

  const setTooltipDelay = (milliseconds: number): void => {
    gameEngine.setTooltipDelay(milliseconds);
    mirrorEngineState();
  };

  const setPaused = (paused: boolean): void => {
    gameEngine.setPaused(paused);
    mirrorEngineState();
  };

  const setResourceView = (breakpoint: Breakpoint, mode: ResourceViewMode): void => {
    gameEngine.setResourceView(breakpoint, mode);
    mirrorEngineState();
  };

  const setNewLoopDefaultJob = (jobId: string): void => {
    gameEngine.setNewLoopDefaultJob(jobId);
    mirrorEngineState();
  };

  const setResourceGridScheme = (scheme: GridScheme): void => {
    gameEngine.setResourceGridScheme(scheme);
    mirrorEngineState();
  };

  const setColorPalette = (palette: ColorPalette): void => {
    gameEngine.setColorPalette(palette);
    mirrorEngineState();
  };

  const setFont = (font: FontChoice): void => {
    gameEngine.setFont(font);
    mirrorEngineState();
  };

  const setSaveOnExit = (saveOnExit: boolean): void => {
    gameEngine.setSaveOnExit(saveOnExit);
    mirrorEngineState();
  };

  const setShortTabLabels = (shortLabels: boolean): void => {
    gameEngine.setShortTabLabels(shortLabels);
    mirrorEngineState();
  };

  const setResourceTabIcons = (icons: boolean): void => {
    gameEngine.setResourceTabIcons(icons);
    mirrorEngineState();
  };

  const setResearchQueueAnyOrder = (anyOrder: boolean): void => {
    gameEngine.setResearchQueueAnyOrder(anyOrder);
    mirrorEngineState();
  };

  /** Whether the avatar knows a skill. Reads the reactive store. */
  const hasSkill = (skillId: string): boolean => state.prestige.skills.includes(skillId);

  const isResourceRevealedByVillage = (resource: ResourceEnum): boolean =>
    isResourceRevealedByVillageState(state, resource);

  /**
   * Skill ids the avatar knows that the player sees, for the Avatar tabs.
   * Hidden skills (see `data/skills.ts`) are left out.
   */
  const getVisibleSkills = (): string[] => state.prestige.skills.filter((id) => !isSkillHidden(id));

  // Monuments. The engine owns every rule; these read the mirrored progress
  // (so the UI reacts per tick) and delegate the rest.
  const getMonumentCompleted = (id: string): number => state.monuments[id]?.completed ?? 0;
  const getMonumentProgress = (id: string): number => state.monuments[id]?.progress ?? 0;
  const isMonumentBuilding = (id: string): boolean => state.monuments[id]?.building ?? false;

  /** Whether the monument's techs are researched (reads the store for tracking). */
  const isMonumentAvailable = (id: string): boolean => {
    void state.researchedTechnologies.length;

    return gameEngine.isMonumentAvailable(id);
  };

  /** The bill of the next copy; recomputed when the completed count moves. */
  const getMonumentCopyCost = (id: string): Partial<Record<ResourceEnum, number>> => {
    void getMonumentCompleted(id);

    return gameEngine.getMonumentCopyCost(id);
  };

  /** Whether storage can hold a 1% step; tracks the cap's inputs. */
  const hasStorageForMonumentStep = (id: string): boolean => {
    void getMonumentCompleted(id);
    for (const buildingId of Object.keys(state.buildingCounts)) {
      void state.buildingCounts[buildingId];
    }
    void state.researchedTechnologies.length;

    return gameEngine.hasStorageForMonumentStep(id);
  };

  const setMonumentBuilding = (id: string, on: boolean): boolean => {
    const result = gameEngine.setMonumentBuilding(id, on);
    mirrorEngineState();

    return result;
  };

  const getMonumentTarget = (id: string): number | null => state.monuments[id]?.target ?? null;

  /** The highest settable target; tracks the storage inputs and the completed count. */
  const getMonumentMaxTarget = (id: string): number => {
    void getMonumentCompleted(id);
    for (const buildingId of Object.keys(state.buildingCounts)) {
      void state.buildingCounts[buildingId];
    }
    void state.researchedTechnologies.length;

    return gameEngine.getMonumentMaxTarget(id);
  };

  const setMonumentTarget = (id: string, target: number | null): number | null => {
    const result = gameEngine.setMonumentTarget(id, target);
    mirrorEngineState();

    return result;
  };

  // Influence compaction. The engine owns every rule; these read the
  // mirrored progress and delegate the rest.
  const isCompactionAvailable = (): boolean => {
    void state.researchedTechnologies.length;

    return gameEngine.isCompactionAvailable();
  };
  const getCompactionCompleted = (): number => state.compaction.completed;
  const getCompactionProgress = (): number => state.compaction.progress;
  const isCompactionBuilding = (): boolean => state.compaction.building;

  /** The build rate, per second; tracks the staffing and the stats it reads. */
  const getCompactionRatePerSecond = (): number => {
    const job = state.jobs['compactor'];
    void job?.workers;
    for (const speciesId of Object.keys(job?.species ?? {})) {
      void job?.species[speciesId];
      void state.species[speciesId]?.stats.faithEfficiency;
    }

    return gameEngine.getCompactionRatePerSecond();
  };

  /** The bill of the next copy; recomputed when the completed count moves. */
  const getCompactionCopyCost = (): number => {
    void state.compaction.completed;

    return gameEngine.getCompactionCopyCost();
  };

  /** The influence the bill is drawn from; tracks the three stocks it compares. */
  const getCompactionSource = (): InfluenceKey => {
    for (const key of COMPACTION_SOURCE_INFLUENCES) {
      void state.resources[key];
    }

    return gameEngine.getCompactionSource();
  };

  /** The project's status; tracks the toggle, the staffing and the stocks it compares. */
  const getCompactionStatus = (): CompactionStatus => {
    void state.compaction.building;
    void state.compaction.progress;
    void getCompactionRatePerSecond();
    for (const key of COMPACTION_SOURCE_INFLUENCES) {
      void state.resources[key];
    }

    return gameEngine.getCompactionStatus();
  };

  const getCompactionTarget = (): number | null => state.compaction.target ?? null;

  const setCompactionTarget = (target: number | null): number | null => {
    const result = gameEngine.setCompactionTarget(target);
    mirrorEngineState();

    return result;
  };

  const setCompactionBuilding = (on: boolean): boolean => {
    const result = gameEngine.setCompactionBuilding(on);
    mirrorEngineState();

    return result;
  };

  // The rocket. The engine owns every rule; these read the mirrored progress
  // and delegate the rest.
  const isRocketAvailable = (): boolean => {
    void state.researchedTechnologies.length;

    return gameEngine.isRocketAvailable();
  };
  const getRocketStageProgress = (id: string): number => state.rocket.stages[id]?.progress ?? 0;
  const isRocketBuilding = (): boolean => state.rocket.building;
  const isRocketLaunched = (): boolean => state.rocket.launched;

  /** Reads the leaves a rocket answer depends on, so a memo around the engine call tracks them. */
  const trackRocket = (): void => {
    for (const stage of ROCKET.stages) {
      void state.rocket.stages[stage.id]?.progress;
      for (const key of Object.keys(stage.cost)) {
        void state.resources[key as keyof typeof state.resources];
      }
    }
    void state.rocket.launched;
    void state.rocket.building;
    for (const key of Object.keys(ROCKET.launchCost)) {
      void state.resources[key as keyof typeof state.resources];
    }
  };
  const isRocketStageUnlocked = (id: string): boolean => {
    trackRocket();

    return gameEngine.isRocketStageUnlocked(id);
  };
  const hasStorageForRocketStep = (id: string): boolean => {
    trackRocket();

    return gameEngine.hasStorageForRocketStep(id);
  };
  const getRocketStageStatus = (id: string): RocketStageStatus => {
    trackRocket();

    return gameEngine.getRocketStageStatus(id);
  };
  const getRocketStepCost = (id: string) => gameEngine.getRocketStepCost(id);
  const getRocketStageNumber = (): number => {
    trackRocket();

    return gameEngine.getRocketStageNumber();
  };
  const isRocketBuilt = (): boolean => {
    trackRocket();

    return gameEngine.isRocketBuilt();
  };
  const canLaunchRocket = (): boolean => {
    trackRocket();

    return gameEngine.canLaunchRocket();
  };

  const setRocketBuilding = (on: boolean): boolean => {
    const result = gameEngine.setRocketBuilding(on);
    mirrorEngineState();

    return result;
  };

  const launchRocket = (): boolean => {
    const result = gameEngine.launchRocket();
    mirrorEngineState();

    return result;
  };

  const doResearch = (techId: string): boolean => {
    const researched = gameEngine.researchTechnology(techId);
    if (researched) {
      mirrorEngineState();
    }

    return researched;
  };

  // Tab-badge counts. Each is a memo over the reactive store mirror, so a
  // badge recomputes when the inputs it summarizes change. The engine
  // method does the actual computation (the single source for the rule);
  // the reads of `state` here only establish Solid tracking, since the
  // engine's own state is a plain object the store cannot observe. Solid
  // stores track at the leaf, so each input field is read by name.
  const getBuildableBuildingCount = createMemo((): number => {
    // Resources, building counts, the unlocked set, and researched techs
    // are the inputs to the affordability + gate check.
    for (const key of Object.keys(state.resources)) {
      void state.resources[key as keyof Resource];
    }
    for (const id of Object.keys(state.buildingCounts)) {
      void state.buildingCounts[id];
    }
    void state.unlockedBuildings.length;
    void state.researchedTechnologies.length;

    return gameEngine.getBuildableBuildingCount();
  });

  const getUnlimitedJobWorkerCount = createMemo((): number => {
    for (const jobId of Object.keys(state.jobs)) {
      void state.jobs[jobId]?.workers;
    }

    return gameEngine.getUnlimitedJobWorkerCount();
  });

  const getJobWarnings = createMemo((): JobWarning[] => {
    for (const jobId of Object.keys(state.jobs)) {
      const job = state.jobs[jobId];
      void job?.workers;
      for (const speciesId of Object.keys(job?.species ?? {})) {
        void job?.species[speciesId];
        void state.species[speciesId]?.stats.manaSensitivity;
      }
    }
    // The no-food warning reads the food stock.
    void state.resources.food;
    // The idle-compactor warning reads the project toggle.
    void state.compaction.building;
    // The starved-diviner warning reads the pool and the pullers' order.
    void state.worldMana;
    void state.jobOrder.join(',');
    // The idle-booster warning reads the booster settings and the researched techs.
    void state.prestige.boostPreferences;
    void state.researchedTechnologies.length;

    return gameEngine.getJobWarnings();
  });

  /** Seconds of game time since the last 1% was bought, or null if never. */
  const getMonumentLastStepAgo = (id: string): number | null => {
    const last = state.monuments[id]?.lastStepTime;

    return last === undefined ? null : Math.max(0, state.gameTime - last);
  };

  /** Monuments toggled on, and monuments with the storage to start. */
  const getMonumentCounts = createMemo(() => {
    for (const id of Object.keys(state.buildingCounts)) {
      void state.buildingCounts[id];
    }
    for (const id of Object.keys(state.monuments)) {
      void state.monuments[id]?.building;
      void state.monuments[id]?.completed;
    }
    void state.researchedTechnologies.length;

    return gameEngine.getMonumentCounts();
  });

  const getResearchableTechCount = createMemo(
    (): { researchable: number; visible: number } => {
      // Research points, the researched set, and any material-cost
      // resources drive the affordability check.
      void state.resources.research;
      for (const key of Object.keys(state.resources)) {
        void state.resources[key as keyof Resource];
      }
      void state.researchedTechnologies.length;

      return gameEngine.getResearchableTechCount();
    },
  );

  return {
    state,
    setState,
    getTick,
    getResources,
    getPopulation,
    getPopulationCapacity,
    getHousingBreakdown,
    getMaxStorage,
    getStorageBreakdown,
    getResourceBreakdown,
    getInfluenceBreakdown,
    getProductionStalls,
    getJobs,
    getBuildings,
    getGameTime,
    getBuildingCounts,
    getResourceRates,
    setResourceRates: setResourceRatesExternal,
    getBuildingCatalog,
    getTechnologyCatalog,
    isTechnologyResearched,
    getTechLevel,
    getTechMaterialCost,
    hasEquipment,
    getTechResearchCost,
    canResearch,
    canAffordResearch,
    doResearch,
    hasResearchQueue,
    hasBuildingQueue,
    getBuildingQueue,
    canQueueBuilding,
    isQueuedBuildingOverCap,
    queueBuilding,
    dequeueBuilding,
    clearBuildingQueue,
    getBuildingQueueAnyOrder,
    setBuildingQueueAnyOrder,
    isTechRemembered,
    canQueueTechnology,
    getResearchQueue,
    getResearchQueuePosition,
    queueTechnology,
    dequeueTechnology,
    clearResearchQueue,
    getResearchQueueAnyOrder,
    getResearchQueueWarnings,
    getSettings,
    setTooltipDelay,
    setPaused,
    setSaveOnExit,
    setResourceView,
    setResourceGridScheme,
    setColorPalette,
    setFont,
    setNewLoopDefaultJob,
    setResearchQueueAnyOrder,
    setShortTabLabels,
    setResourceTabIcons,
    hasSkill,
    getVisibleSkills,
    getMonumentCompleted,
    getMonumentProgress,
    isMonumentBuilding,
    isMonumentAvailable,
    getMonumentCopyCost,
    hasStorageForMonumentStep,
    setMonumentBuilding,
    getMonumentTarget,
    getMonumentMaxTarget,
    setMonumentTarget,
    isRocketAvailable,
    getRocketStageProgress,
    isRocketBuilding,
    isRocketLaunched,
    isRocketStageUnlocked,
    hasStorageForRocketStep,
    getRocketStageStatus,
    isRocketBuilt,
    getRocketStageNumber,
    getRocketStepCost,
    canLaunchRocket,
    setRocketBuilding,
    launchRocket,
    getCompactionTarget,
    setCompactionTarget,
    isCompactionAvailable,
    getCompactionCompleted,
    getCompactionProgress,
    isCompactionBuilding,
    getCompactionRatePerSecond,
    getCompactionCopyCost,
    getCompactionSource,
    getCompactionStatus,
    setCompactionBuilding,
    getBuildableBuildingCount,
    getMonumentCounts,
    getMonumentLastStepAgo,
    getUnlimitedJobWorkerCount,
    getJobWarnings,
    getResearchableTechCount,
    buildBuilding,
    assignWorkers,
    moveJob,
    reorderJob,
    canRebirth,
    isRebirthUnlocked,
    getPendingRebirth,
    beginRebirth,
    confirmRebirth,
    getActiveChallengeId,
    getChallengeCompletions,
    canStartChallengeLoop,
    canStartChallenge,
    getChallengeResearchTarget,
    cancelChallenge,
    getRebirthPool,
    getOwnedEquipment,
    getUnallocatedCompactedInfluence,
    setEquipmentAllocation,
    getAetherCrystals,
    getAetherFloorSchedule,
    getAetherAvailable,
    getPendingAetherFloor,
    setAetherFloor,
    setComposition,
    getFaithPower,
    getFaithPowerGained,
    getWorldInfluence,
    getTempleBoostSlots,
    hasAnyTempleBoostDevotion,
    getJobTempleBoost,
    isJobTempleBoosted,
    getUnassignedTempleBoostCount,
    setTempleBoost,
    getInfluenceAccrualMultiplier,
    getInfluenceHistory,
    getWiSlotEffects,
    getWiPanelRows,
    getFaithTabOptions,
    getFaithTabsWithNewOptions,
    isFaithBuyOffered,
    isSmithPerkOffered,
    getOfferedLineageStats,
    markFaithTabSeen,
    getFaithBuyCount,
    getFaithPurchases,
    canAffordFaithBuy,
    purchaseFaithBuy,
    getCityVaultCount,
    getCityVaultCost,
    canAffordCityVault,
    purchaseCityVault,
    getCityVaultEligibleResources,
    hasTradePartner,
    isResourceRevealedByVillage,
    getTradableResources,
    getTradePartnerCount,
    getTradePartnerCost,
    canAffordTradePartner,
    purchaseTradePartner,
    getTradePartnerEligibleResources,
    getExtraTradeRoutesCount,
    getExtraTradeRoutesCost,
    canAffordExtraTradeRoutes,
    purchaseExtraTradeRoutes,
    getDevotionLevel,
    getDevotionCost,
    canAffordDevotion,
    purchaseDevotion,
    getSmithPerkLevel,
    getSmithPerkCost,
    canAffordSmithPerk,
    purchaseSmithPerk,
    getSingleYieldLevel,
    getSingleYieldCost,
    canAffordSingleYield,
    purchaseSingleYield,
    getSingleYieldDiscoveredResources,
    getLineageCount,
    getLineageCost,
    canAffordLineage,
    purchaseLineage,
    getStoryLog,
    getStorySettings,
    getLatestStoryEntryId,
    addStoryEntry,
    markAllStoryRead,
    hasUnreadStory,
    setStorySettings,
    getWorldMana,
    getShamanBoost,
    getShamanAttunement,
    setShamanAttunement,
    getBoostTargets,
    isJobSteamPowered,
    setBoostTarget,
    isStoryHintDismissed,
    dismissStoryHint,
    restoreStoryHints,
    trimRebirthLog,
    setDefaultJob,
    getAvailableWorkers,
    getMarketOrders,
    isMarketBuilt,
    setMarketAllocation,
    clearMarketAllocation,
    getMerchantCount,
    getCaravanseraiCount,
    isVillageGatedBuilding,
    getVillageGatedBuildRemaining,
    getFriendlyVillageCount,
    getVillageCounts,
    getVillages,
    getBuildingCap,
    getBuildingBuildRemaining,
    getMarketTradeCapacity,
    getFreeMarketTrades,
    getMarketTickRates,
    getMarketRates,
    getMarketFlow,
    gameEngine,
    mirrorEngineState,
    replaceEngineState,
    loadState,
    resetState,
    // Expose the raw state for debugging
    rawState: state,
  };
};

// Export a singleton instance for the entire app
export type GameStateReturnType = ReturnType<typeof useGameState>
let gameStateInstance: GameStateReturnType | null = null;

export const getGameState = () => {
  if (!gameStateInstance) {
    gameStateInstance = useGameState();
  }

  return gameStateInstance;
};

/**
 * Throw away the shared game state, so the next `getGameState` builds a new
 * one.
 *
 * Tests use this to start from a clean world. The game itself never calls it.
 */
export const resetGameState = (): void => {
  gameStateInstance = null;
};
