import { DEFAULT_RESOURCE_VIEWS, DEFAULT_GRID_SCHEME, DEFAULT_COLOR_PALETTE, DEFAULT_FONT_CHOICE, DEFAULT_NEW_LOOP_DEFAULT_JOB } from '../data/settings.js';
import { createInitialState } from '../types/worldState.js';
import { createRandomSeed, isValidSeed } from './seededRandom.js';
import type { WorldState, Settings } from '../types/worldState.js';
import {
  SAVE_FORMAT,
  SAVE_VERSION,
  SaveEnvelopeSchema,
} from '../types/saveFile.js';
import type { SaveEnvelope, SavePayload } from '../types/saveFile.js';
import { JOBS, normalizeJobOrder } from '../data/jobs.js';
import { fillResource, EMPTY_RESOURCE_BASE } from '../data/resources.js';
import { getBuildingType } from '../data/buildings.js';
import { ensureMonumentEntries, getMonumentType } from '../data/monuments.js';
import { copyRocket, createInitialRocket, ensureRocketEntries } from '../data/rocket.js';
import { getSpecies } from '../data/species.js';
import { withStartingSkills } from '../data/skills.js';
import { MANA_PULSE_INTERVAL, parseBoostableDistrict } from '../data/mana.js';
import type { Stats } from '../data/species.js';
import { getEquipment } from '../data/equipment.js';
import { GAME_VERSION, isVersionCompatible } from './gameVersion.js';
import {
  compressToBase64,
  compressText,
  decompressFromBase64,
  decompressText,
  isCompressionSupported,
} from './compression.js';
import { DEBUG } from '../utils/debug.js';

/**
 * The localStorage key that holds the autosave.
 */
export const SAVE_STORAGE_KEY = 'build-grow:save';

/**
 * Marks a stored value as a gzipped save.
 *
 * It tells the loader that the value belongs to this game, and it gives the
 * encoding a name that can change if the format does.
 */
const STORAGE_PREFIX = 'BG1:';

/** Why a save could not be read. */
export type SaveErrorCode =
  | 'corrupt'
  | 'unsupported-format'
  | 'newer-format'
  | 'older-format'
  | 'incompatible-version'
  | 'storage-unavailable'
  | 'no-compression'
  | 'no-save';

/** The outcome of reading a save. */
export type LoadResult =
  | {
    ok: true;
    envelope: SaveEnvelope;
    /** Set when the save came from a different build of the game. */
    warning?: string | undefined;
  }
  | {
    ok: false;
    code: SaveErrorCode;
    error: string;
  };

/** The outcome of writing a save. */
export type SaveResult =
  | { ok: true; savedAt: string }
  | { ok: false; code: SaveErrorCode; error: string };

/**
 * A change to the save format.
 *
 * Migrations run in order, each one turning a payload of its own version
 * into the next one. The chain is empty today because the format has only
 * ever had one version.
 */
interface Migration {
  /** The version this migration reads. */
  from: number;
  /** The version this migration produces. */
  to: number;
  migrate: (payload: SavePayload) => SavePayload;
}

/** Copy the settings bundle so a save and the world share no objects or arrays. */
const copySettings = (settings: Settings): Settings => ({
  ...settings,
  resourceViews: { ...DEFAULT_RESOURCE_VIEWS, ...settings.resourceViews },
  offlineBank: settings.offlineBank ?? 0,
  buildingQueueAnyOrder: settings.buildingQueueAnyOrder ?? false,
  shortTabLabels: settings.shortTabLabels ?? false,
  resourceTabIcons: settings.resourceTabIcons ?? true,
  resourceGridScheme: settings.resourceGridScheme ?? DEFAULT_GRID_SCHEME,
  colorPalette: settings.colorPalette ?? DEFAULT_COLOR_PALETTE,
  font: settings.font ?? DEFAULT_FONT_CHOICE,
  newLoopDefaultJob: settings.newLoopDefaultJob ?? DEFAULT_NEW_LOOP_DEFAULT_JOB,
  shamanAttunement: { ...settings.shamanAttunement },
  story: { ...settings.story, dismissedHints: settings.story.dismissedHints ? [...settings.story.dismissedHints] : undefined },
});

/** Copy the per-type influence rings so a save and the world share no arrays. */
const copyBoostPreferences = (prefs: Record<string, Record<string, boolean>> | undefined): Record<string, Record<string, boolean>> =>
  Object.fromEntries(Object.entries(prefs ?? {}).map(([jobId, techs]) => [jobId, { ...techs }]));

const copyTempleBoostTargets = (targets: Record<string, (string | null)[]> | undefined): Record<string, (string | null)[]> =>
  Object.fromEntries(Object.entries(targets ?? {}).map(([id, slots]) => [id, [...slots]]));

const copyInfluenceHistory = (history: Record<string, number[]>): Record<string, number[]> =>
  Object.fromEntries(Object.entries(history).map(([key, ring]) => [key, [...ring]]));

/**
 * The Faith Power earned so far, for a save written before the counter
 * existed: the sum of the gains its rebirth entries recorded, and never
 * less than the Faith Power still banked (which was certainly earned).
 */
const estimateFaithPowerEarned = (
  storyLog: readonly { stats?: { faithPowerGained?: number | undefined } | undefined }[] | undefined,
  banked: number,
): number => {
  const recorded = (storyLog ?? []).reduce((sum, entry) => sum + (entry.stats?.faithPowerGained ?? 0), 0);

  return Math.max(recorded, banked);
};

const MIGRATIONS: Migration[] = [
  // v2 → v3: add the prestige ledger. Old saves have no prestige, so the
  // migration adds a zeroed one; `deserializePayload`'s default handles the
  // rest. The field is optional on the schema, but the migration makes the
  // payload explicit so a re-save is clean.
  {
    from: 2,
    to: 3,
    migrate: (payload) => ({
      ...payload,
      prestige: payload.prestige ?? {
        faithPower: 0,
        purchases: {},
        influenceHistory: {},
        rebirthCount: 0,
        faithPowerEarned: 0,
        skills: [],
        boostPreferences: {},
        templeBoostTargets: {},
        faithSeenOptions: [],
        compactionDone: false,
        discoveredTechnologies: [],
        activeChallenge: null,
        challengeCompletions: {},
        lastComposition: {},
      },
    }),
  },
];

/**
 * Reduce a payload to the current save format.
 *
 * Returns an error when no chain of migrations reaches the current version.
 */
const migratePayload = (
  payload: SavePayload,
  fromVersion: number,
): { payload: SavePayload } | { error: string } => {
  let current = payload;
  let version = fromVersion;

  while (version < SAVE_VERSION) {
    const step = MIGRATIONS.find((migration) => migration.from === version);

    if (!step) {
      return {
        error: `This save uses save format v${version}, which this version of the game cannot read.`,
      };
    }

    current = step.migrate(current);
    version = step.to;
  }

  return { payload: current };
};

/**
 * Reduce a world state to the part of it that changes while the game runs.
 *
 * Job rates, building costs and every other value that comes from the game
 * data is left out, so a balance change applies to an old save instead of
 * being frozen inside it.
 */
export const serializeState = (state: WorldState): SavePayload => {
  const jobs: SavePayload['jobs'] = {};

  for (const [jobId, job] of Object.entries(state.jobs)) {
    jobs[jobId] = { workers: job.workers, species: { ...job.species } };
  }

  // The stats of the species in the world are saved, because they decide
  // what the population produces. The names come from the catalog.
  const species: SavePayload['species'] = {};

  for (const [speciesId, entry] of Object.entries(state.species)) {
    species[speciesId] = {
      stats: { ...entry.stats },
      count: entry.count,
      startingCount: entry.startingCount,
    };
  }

  const buildings: SavePayload['buildings'] = {};

  for (const [instanceKey, building] of Object.entries(state.buildings)) {
    buildings[instanceKey] = { id: building.id };
  }

  return {
    version: state.version,
    tick: state.tick,
    gameTime: state.gameTime,
    population: state.population,
    resources: { ...state.resources },
    defaultJob: state.defaultJob,
    jobs,
    jobOrder: [...state.jobOrder],
    species,
    buildings,
    buildingCounts: { ...state.buildingCounts },
    unlockedBuildings: [...state.unlockedBuildings],
    researchedTechnologies: [...state.researchedTechnologies],
    techLevels: { ...state.techLevels },
    researchQueue: [...state.researchQueue],
    buildingQueue: [...state.buildingQueue],
    market: {
      buys: { ...state.market.buys },
      sells: { ...state.market.sells },
    },
    // A pending rebirth is saved, because the player is out of the village
    // while it is there. A save made outside a rebirth has none.
    pendingRebirth: state.pendingRebirth
      ? {
        before: { ...state.pendingRebirth.before },
        after: { ...state.pendingRebirth.after },
        composition: { ...state.pendingRebirth.composition },
        faithPowerGained: state.pendingRebirth.faithPowerGained ?? 0,
        influenceSnapshot: { ...(state.pendingRebirth.influenceSnapshot ?? {}) },
        compactedInfluence: state.pendingRebirth.compactedInfluence ?? 0,
        equipment: { ...(state.pendingRebirth.equipment ?? {}) },
      }
      : undefined,
    // The rebirth pool survives a save so the player can reload mid-game
    // and still see the right races.
    rebirthPool: { ...state.rebirthPool },
    equipment: { ...state.equipment },
    rebirthSpeciesSeed: state.rebirthSpeciesSeed,
    discoverySeed: state.discoverySeed,
    storyLog: state.storyLog.map((entry) => ({ ...entry })),
    settings: copySettings(state.settings),
    peakPopulation: state.peakPopulation,
    researchAcquired: state.researchAcquired,
    challengesCompleted: [...state.challengesCompleted],
    cumulativeGameDays: state.cumulativeGameDays,
    prestige: {
      faithPower: state.prestige.faithPower,
      purchases: { ...state.prestige.purchases },
      influenceHistory: copyInfluenceHistory(state.prestige.influenceHistory),
      rebirthCount: state.prestige.rebirthCount,
      faithPowerEarned: state.prestige.faithPowerEarned ?? 0,
      skills: [...state.prestige.skills],
      boostPreferences: copyBoostPreferences(state.prestige.boostPreferences),
      templeBoostTargets: copyTempleBoostTargets(state.prestige.templeBoostTargets),
      faithSeenOptions: [...(state.prestige.faithSeenOptions ?? [])],
      compactionDone: state.prestige.compactionDone ?? false,
      discoveredTechnologies: [...state.prestige.discoveredTechnologies],
      activeChallenge: state.prestige.activeChallenge ?? null,
      challengeCompletions: { ...(state.prestige.challengeCompletions ?? {}) },
      lastComposition: { ...(state.prestige.lastComposition ?? {}) },
    },
    monuments: Object.fromEntries(
      Object.entries(state.monuments).map(([id, m]) => [id, { ...m }]),
    ),
    compaction: { ...state.compaction },
    rocket: copyRocket(state.rocket),
    worldMana: state.worldMana,
    worldManaSeed: state.worldManaSeed,
    lastPulseTime: state.lastPulseTime,
    firstManaPulseDone: state.firstManaPulseDone,
    aetherFloor: state.aetherFloor,
    shamanDistrict: state.shamanDistrict,
    // Only each village's status is saved; the rest comes from the village
    // catalog on load. A village the catalog no longer knows about is
    // skipped on load, the same way an unknown job or building is.
    exploration: {
      villages: state.exploration.villages.map((v) => ({ id: v.id, status: v.status })),
    },
  };
};

/**
 * Rebuild a world state from a saved payload.
 *
 * The catalog supplies everything that does not change; the payload supplies
 * everything that does. A job or building the catalog no longer knows about
 * is dropped, because there is no way to reconstruct it.
 */
export const deserializePayload = (payload: SavePayload): WorldState => {
  const state = createInitialState();

  // The initial state puts the starting population in the default job. A
  // save carries the real numbers, so the defaults are cleared first.
  for (const job of Object.values(state.jobs)) {
    job.workers = 0;
  }

  state.tick = payload.tick;
  state.gameTime = payload.gameTime;
  state.population = payload.population;
  // Resources are saved as a lenient record, so a save written before a
  // resource existed (e.g. world_influence) is missing keys. Merge the saved
  // amounts over a fresh zero-filled base so every catalog key is present.
  state.resources = { ...EMPTY_RESOURCE_BASE, ...payload.resources };
  state.defaultJob = payload.defaultJob;
  state.jobOrder = normalizeJobOrder(payload.jobOrder);

  state.buildings = {};
  state.buildingCounts = { ...payload.buildingCounts };

  // A save written before a building existed does not list it, so the saved
  // unlocks are merged with the ones a new game starts with. A building that
  // has to be unlocked during play is not in the starting set, so the merge
  // never hands one out early.
  state.unlockedBuildings = [...new Set([
    ...payload.unlockedBuildings,
    ...state.unlockedBuildings,
  ])];
  state.researchedTechnologies = payload.researchedTechnologies
    ? [...payload.researchedTechnologies]
    : [];
  // Levels of techs the world holds; a researched tech with no entry is level 1.
  state.techLevels = Object.fromEntries(
    Object.entries(payload.techLevels ?? {})
      .filter(([id, level]) => state.researchedTechnologies.includes(id) && level >= 1),
  );
  state.researchQueue = [...(payload.researchQueue ?? [])];
  state.buildingQueue = [...(payload.buildingQueue ?? [])];
  state.market = {
    buys: { ...payload.market.buys },
    sells: { ...payload.market.sells },
  };

  // A save made outside a rebirth has no pending rebirth, so the player is
  // in the village as usual. A species the catalog does not know about is
  // dropped, the same way an unknown job or building is dropped.
  if (payload.pendingRebirth) {
    const before: Record<string, Stats> = {};
    const after: Record<string, Stats> = {};
    const composition: Record<string, number> = {};

    for (const [speciesId, savedAfter] of Object.entries(payload.pendingRebirth.after)) {
      if (!getSpecies(speciesId)) {
        console.warn(`Save contains unknown species "${speciesId}" in the pending rebirth; it was skipped.`);

        continue;
      }

      const savedBefore = payload.pendingRebirth.before[speciesId];

      after[speciesId] = { ...savedAfter };
      before[speciesId] = savedBefore ? { ...savedBefore } : { ...savedAfter };

      if (payload.pendingRebirth.composition) {
        composition[speciesId] = payload.pendingRebirth.composition[speciesId] ?? 0;
      }
    }

    state.pendingRebirth = {
      before,
      after,
      composition,
      faithPowerGained: payload.pendingRebirth.faithPowerGained ?? 0,
      influenceSnapshot: { ...(payload.pendingRebirth.influenceSnapshot ?? {}) },
      compactedInfluence: payload.pendingRebirth.compactedInfluence ?? 0,
      equipment: { ...(payload.pendingRebirth.equipment ?? {}) },
    };
  }

  // The rebirth pool survives a reload, every species in it. A save written
  // before the pool existed gets the pool a new game starts with. A species
  // the catalog no longer knows about is skipped.
  state.rebirthPool = { ...createInitialState().rebirthPool };
  for (const [speciesId, lives] of Object.entries(payload.rebirthPool ?? {})) {
    if (!getSpecies(speciesId)) {
      console.warn(`Save contains unknown species "${speciesId}" in the rebirth pool; it was skipped.`);
      continue;
    }
    state.rebirthPool[speciesId] = lives;
  }

  // Equipment the catalog no longer knows about is dropped.
  state.equipment = {};
  for (const [id, count] of Object.entries(payload.equipment ?? {})) {
    if (!getEquipment(id)) {
      console.warn(`Save contains unknown equipment "${id}"; it was skipped.`);
      continue;
    }
    state.equipment[id] = count;
  }

  state.rebirthSpeciesSeed = isValidSeed(payload.rebirthSpeciesSeed)
    ? payload.rebirthSpeciesSeed
    : createRandomSeed();

  state.discoverySeed = isValidSeed(payload.discoverySeed)
    ? payload.discoverySeed
    : createRandomSeed();

  // A save written before mana existed has no pool: it starts empty with a
  // fresh seed, and its pulse clock sits on the last whole interval so the
  // load does not owe a backlog of pulses.
  state.worldMana = Math.max(0, payload.worldMana ?? 0);
  state.worldManaSeed = isValidSeed(payload.worldManaSeed)
    ? payload.worldManaSeed
    : createRandomSeed();
  state.lastPulseTime = payload.lastPulseTime
    ?? Math.floor(payload.gameTime / MANA_PULSE_INTERVAL) * MANA_PULSE_INTERVAL;
  state.firstManaPulseDone = payload.firstManaPulseDone ?? true;
  state.aetherFloor = payload.aetherFloor ?? 0;
  state.settings = copySettings(payload.settings);
  state.shamanDistrict = parseBoostableDistrict(payload.shamanDistrict)
    ?? state.settings.shamanAttunement.fallbackDistrict;

  for (const [jobId, saved] of Object.entries(payload.jobs)) {
    const catalogJob = JOBS[jobId];

    if (!catalogJob) {
      console.warn(`Save contains unknown job "${jobId}"; it was skipped.`);

      continue;
    }

    state.jobs[jobId] = {
      ...catalogJob,
      workers: saved.workers,
      production: fillResource(catalogJob.production),
      consumption: fillResource(catalogJob.consumption),
      species: { ...saved.species },
    };
  }

  // The species roster comes from the save, because the stats decide what
  // the population produces. A save written before the roster existed keeps
  // the stats a new game starts with.
  const startingLives = Object.fromEntries(
    Object.values(state.species).map((entry) => [entry.id, entry.startingCount]),
  );

  for (const [speciesId, savedSpecies] of Object.entries(payload.species ?? {})) {
    const catalogSpecies = getSpecies(speciesId);

    if (!catalogSpecies) {
      console.warn(`Save contains unknown species "${speciesId}"; it was skipped.`);

      continue;
    }

    const count = savedSpecies.count ?? 0;

    state.species[speciesId] = {
      id: catalogSpecies.id,
      name: catalogSpecies.name,
      description: catalogSpecies.description,
      stats: {
        ...savedSpecies.stats,
        faithEfficiency: savedSpecies.stats.faithEfficiency ?? catalogSpecies.baseStats.faithEfficiency,
      },
      count,
      // A save without the record: humans began with the starting lives,
      // and any other species arrived by later choice.
      startingCount: Math.min(
        count,
        savedSpecies.startingCount ?? (startingLives[speciesId] ?? 0),
      ),
    };
  }

  for (const [instanceKey, saved] of Object.entries(payload.buildings)) {
    const catalogBuilding = getBuildingType(saved.id);

    if (!catalogBuilding) {
      console.warn(`Save contains unknown building "${saved.id}"; it was skipped.`);

      continue;
    }

    state.buildings[instanceKey] = {
      id: catalogBuilding.id,
      name: catalogBuilding.name,
      description: catalogBuilding.description,
      cost: fillResource(catalogBuilding.cost),
    };
  }

  // Population is derived from the species roster, not from the save, so a
  // stale number cannot drift away from the real counts.
  let totalPopulation = 0;
  for (const entry of Object.values(state.species)) {
    totalPopulation += entry.count;
  }
  state.population = totalPopulation;

  // The story log survives a reload. A save written before the log existed
  // keeps the introductory entry a new game starts with.
  if (payload.storyLog) {
    state.storyLog = payload.storyLog.map((entry) => ({ ...entry }));
  }

  // Peak population defaults to the current population when the save
  // predates the tracker, so the high-water mark is never below the load.
  state.peakPopulation = payload.peakPopulation ?? totalPopulation;
  state.researchAcquired = payload.researchAcquired ?? 0;
  state.challengesCompleted = [...(payload.challengesCompleted ?? [])];

  // Cumulative game-days default to zero when the save predates the tracker.
  state.cumulativeGameDays = payload.cumulativeGameDays ?? 0;

  // Prestige defaults to a zeroed ledger when the save predates the
  // prestige system, so an old save loads with no Faith Power and an
  // empty influence history.
  const freshPrestige = createInitialState().prestige;
  state.prestige = payload.prestige
    ? {
      faithPower: payload.prestige.faithPower,
      purchases: { ...payload.prestige.purchases },
      influenceHistory: copyInfluenceHistory(payload.prestige.influenceHistory),
      rebirthCount: payload.prestige.rebirthCount,
      faithPowerEarned: payload.prestige.faithPowerEarned
        ?? estimateFaithPowerEarned(payload.storyLog, payload.prestige.faithPower),
      // A save written before a starting skill existed gains it here, so
      // every world knows the starting skills.
      skills: withStartingSkills(payload.prestige.skills ?? []),
      boostPreferences: copyBoostPreferences(payload.prestige.boostPreferences),
      templeBoostTargets: copyTempleBoostTargets(payload.prestige.templeBoostTargets),
      faithSeenOptions: [...(payload.prestige.faithSeenOptions ?? [])],
      compactionDone: payload.prestige.compactionDone ?? false,
      // A save written before the ledger existed knows only this world's
      // researched techs; the engine folds those in on load.
      discoveredTechnologies: [...(payload.prestige.discoveredTechnologies ?? [])],
      activeChallenge: payload.prestige.activeChallenge ?? null,
      challengeCompletions: { ...(payload.prestige.challengeCompletions ?? {}) },
      lastComposition: { ...(payload.prestige.lastComposition ?? {}) },
    }
    : freshPrestige;

  // Monument progress is per-world gameplay state. A monument the catalog no
  // longer knows about is skipped, like an unknown job or building.
  state.monuments = {};
  for (const [id, saved] of Object.entries(payload.monuments ?? {})) {
    if (getMonumentType(id)) {
      state.monuments[id] = { ...saved };
    }
  }
  ensureMonumentEntries(state.monuments);

  // A save written before the compaction project existed loads it unbuilt.
  state.compaction = payload.compaction
    ? { ...payload.compaction }
    : { completed: 0, progress: 0, building: false };

  // A save written before the rocket existed loads it unbuilt.
  state.rocket = payload.rocket ? copyRocket(payload.rocket) : createInitialRocket();
  ensureRocketEntries(state.rocket);

  // Village status is restored from the save, matched by id against the
  // fresh villages a new game creates. A save written before villages were
  // persisted has no `exploration`, so every village stays `undiscovered`.
  // A village id the catalog no longer knows
  // about is skipped.
  if (payload.exploration) {
    const savedStatus = new Map(payload.exploration.villages.map((v) => [v.id, v.status]));
    for (const village of state.exploration.villages) {
      const status = savedStatus.get(village.id);
      if (status) {
        village.status = status;
      }
    }
  }

  if (DEBUG) {
    console.info('[debug] load — pool from save:', payload.rebirthPool,
      '→ deserialized pool:', state.rebirthPool);
  }

  return state;
};

/**
 * Wrap a payload in a save envelope.
 */
export const createEnvelope = (payload: SavePayload): SaveEnvelope => ({
  format: SAVE_FORMAT,
  saveVersion: SAVE_VERSION,
  gameVersion: GAME_VERSION,
  savedAt: new Date().toISOString(),
  state: payload,
});

/**
 * Encode an envelope as a base64 gzipped string.
 *
 * This is the form stored in localStorage, which holds strings only.
 */
export const encodeEnvelope = async (envelope: SaveEnvelope): Promise<string> =>
  compressToBase64(JSON.stringify(envelope));

/**
 * Decode a base64 gzipped string into an envelope.
 */
export const decodeEnvelope = async (text: string): Promise<LoadResult> => {
  if (!isCompressionSupported()) {
    return {
      ok: false,
      code: 'no-compression',
      error: 'This browser cannot unzip saves. Try a current version of Chrome, Edge or Firefox.',
    };
  }

  let json: string;

  try {
    json = await decompressFromBase64(text);
  } catch {
    return {
      ok: false,
      code: 'corrupt',
      error: 'This save is damaged and cannot be read.',
    };
  }

  return decodeEnvelopeText(json);
};

/**
 * Validate and version-check a decoded envelope.
 *
 * Every failure comes back as a result rather than an exception, so a
 * damaged save shows a message instead of breaking the game.
 */
export const decodeEnvelopeText = (json: string): LoadResult => {
  let envelope: unknown;

  try {
    envelope = JSON.parse(json);
  } catch {
    return {
      ok: false,
      code: 'corrupt',
      error: 'This save is damaged and cannot be read.',
    };
  }

  const parsed = SaveEnvelopeSchema.safeParse(envelope);

  if (!parsed.success) {
    return {
      ok: false,
      code: 'corrupt',
      error: 'This save is damaged and cannot be read.',
    };
  }

  const envelopeData = parsed.data;

  if (envelopeData.saveVersion > SAVE_VERSION) {
    return {
      ok: false,
      code: 'newer-format',
      error: `This save uses save format v${envelopeData.saveVersion}, but this version of the game reads v${SAVE_VERSION}. Update the game to load it.`,
    };
  }

  if (envelopeData.saveVersion < SAVE_VERSION) {
    const migrated = migratePayload(envelopeData.state, envelopeData.saveVersion);

    if ('error' in migrated) {
      return {
        ok: false,
        code: 'older-format',
        error: migrated.error,
      };
    }

    envelopeData.state = migrated.payload;
    envelopeData.saveVersion = SAVE_VERSION;
  }

  if (!isVersionCompatible(envelopeData.gameVersion)) {
    return {
      ok: false,
      code: 'incompatible-version',
      error: `This save was made with version ${envelopeData.gameVersion}, and this game is version ${GAME_VERSION}. The rules changed too much to load it safely.`,
    };
  }

  const warning = envelopeData.gameVersion === GAME_VERSION
    ? undefined
    : `This save was made with version ${envelopeData.gameVersion}; this game is version ${GAME_VERSION}. Balance may differ.`;

  return { ok: true, envelope: envelopeData, warning };
};

/**
 * Write a save to localStorage.
 */
export const writeLocalSave = async (envelope: SaveEnvelope): Promise<SaveResult> => {
  if (!isCompressionSupported()) {
    return {
      ok: false,
      code: 'no-compression',
      error: 'This browser cannot compress saves. Try a current version of Chrome, Edge or Firefox.',
    };
  }

  try {
    const encoded = await encodeEnvelope(envelope);

    if (DEBUG) {
      console.info('[debug] save payload:', envelope.state);
    }

    localStorage.setItem(SAVE_STORAGE_KEY, STORAGE_PREFIX + encoded);

    return { ok: true, savedAt: envelope.savedAt };
  } catch {
    return {
      ok: false,
      code: 'storage-unavailable',
      error: 'The browser would not let the game write to local storage. It may be full or disabled.',
    };
  }
};

/**
 * Read the autosave from localStorage.
 */
export const readLocalSave = async (): Promise<LoadResult> => {
  let stored: string | null;

  try {
    stored = localStorage.getItem(SAVE_STORAGE_KEY);
  } catch {
    return {
      ok: false,
      code: 'storage-unavailable',
      error: 'The browser would not let the game read from local storage.',
    };
  }

  if (!stored) {
    return {
      ok: false,
      code: 'no-save',
      error: 'There is no saved game in this browser yet.',
    };
  }

  if (!stored.startsWith(STORAGE_PREFIX)) {
    return {
      ok: false,
      code: 'unsupported-format',
      error: 'The stored save is in a format this version of the game cannot read.',
    };
  }

  return decodeEnvelope(stored.slice(STORAGE_PREFIX.length));
};

/**
 * Remove the autosave from localStorage.
 */
export const clearLocalSave = (): void => {
  try {
    localStorage.removeItem(SAVE_STORAGE_KEY);
  } catch {
    // Storage being unavailable is not worth reporting: there is nothing to
    // delete either way.
  }
};

/**
 * The name of the file an exported save is written to.
 */
export const getSaveFileName = (savedAt: string): string => {
  const stamp = savedAt.replace(/[:.]/g, '-');

  return `build-grow-save_${stamp}.json.gz`;
};

/**
 * Write an envelope to a file the player downloads.
 *
 * The file holds the raw gzip bytes, so any tool can open it.
 */
export const exportEnvelopeToFile = async (envelope: SaveEnvelope): Promise<string> => {
  const bytes = await compressText(JSON.stringify(envelope));
  const blob = new Blob([bytes], { type: 'application/gzip' });
  const url = URL.createObjectURL(blob);
  const fileName = getSaveFileName(envelope.savedAt);
  const link = document.createElement('a');

  link.href = url;
  link.download = fileName;
  link.click();

  URL.revokeObjectURL(url);

  return fileName;
};

/**
 * Read an envelope from a file the player picked.
 *
 * The file is normally gzip bytes. Plain JSON is accepted too, so a save
 * that was uncompressed by hand still loads.
 */
export const readEnvelopeFromFile = async (file: File): Promise<LoadResult> => {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // The gzip magic number. A file that starts with it is compressed.
  const isGzip = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

  if (isGzip && !isCompressionSupported()) {
    return {
      ok: false,
      code: 'no-compression',
      error: 'This browser cannot unzip saves. Try a current version of Chrome, Edge or Firefox.',
    };
  }

  try {
    if (isGzip) {
      return decodeEnvelopeText(await decompressText(bytes));
    }

    return decodeEnvelopeText(new TextDecoder().decode(bytes));
  } catch {
    return {
      ok: false,
      code: 'corrupt',
      error: 'This file is not a readable Aether Rising Idle save.',
    };
  }
};
