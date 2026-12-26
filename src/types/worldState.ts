import { z } from 'zod';
import { createRandomSeed } from '../systems/seededRandom.js';
import { DEFAULT_JOB_ORDER, JOBS } from '../data/jobs.js';
import { MARKET_RESOURCES } from '../data/market.js';
import { DEFAULT_SPECIES_ID, NEUTRAL_STAT, SPECIES, STARTING_SPECIES_IDS } from '../data/species.js';
import { GAME_VERSION } from '../systems/gameVersion.js';
import { RESOURCES, fillResource } from '../data/resources.js';
import { STARTING_WORLD } from '../data/startingWorldCity.js';
import { createInitialVillages } from '../data/villages.js';
import { STORIES } from '../data/story.js';
import { MONUMENTS } from '../data/monuments.js';
import { createInitialRocket } from '../data/rocket.js';
import { STARTING_SKILL_IDS } from '../data/skills.js';
import { DEFAULT_NEW_LOOP_DEFAULT_JOB, DEFAULT_TOOLTIP_DELAY, DEFAULT_RESOURCE_VIEWS, DEFAULT_GRID_SCHEME, RESOURCE_VIEW_MODES, GRID_SCHEMES, COLOR_PALETTES, DEFAULT_COLOR_PALETTE, FONT_CHOICES, DEFAULT_FONT_CHOICE } from '../data/settings.js';
import {
  defaultShamanAttunement,
  DEFAULT_FALLBACK_DISTRICT,
  isAttunementMode,
  isBoostableDistrict,
} from '../data/mana.js';
import type { BoostableDistrict, ShamanAttunementModeId } from '../data/mana.js';
import type { ResourceEnum } from '../data/resources.js';

/**
 * Build a Zod schema from the RESOURCES catalog.
 *
 * Every key in RESOURCES becomes a required number field, so adding a new
 * resource to the catalog automatically makes it part of the save format.
 */
type ResourceShape = { [K in ResourceEnum]: z.ZodNumber };

function buildResourceSchema(): z.ZodObject<ResourceShape> {
  const shape = {} as ResourceShape;
  for (const key of Object.keys(RESOURCES) as ResourceEnum[]) {
    shape[key] = z.number();
  }

  return z.object(shape);
}

export const ResourceSchema = buildResourceSchema();

// Re-export Resource from the catalog so callers use a single type.
export type { Resource, ResourceOptional } from '../data/resources.js';

/**
 * The stats a creature has.
 *
 * Every stat runs on the same scale, where 100 is the universal average: a
 * stat of 100 gives neither a bonus nor a malus, and every point away from
 * 100 is a percent away from the average in either direction.
 */
export const StatsSchema = z.object({
  strength: z.number(),
  dexterity: z.number(),
  constitution: z.number(),
  intelligence: z.number(),
  wisdom: z.number(),
  charisma: z.number(),
  manaSensitivity: z.number(),
  /** A save or pending rebirth written before this stat existed reads it as the average. */
  faithEfficiency: z.number().default(NEUTRAL_STAT),
});

export type Stats = z.infer<typeof StatsSchema>;

// Define the job schema
export const JobSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  workers: z.number(),
  capacity: z.number(), // 0 = uncapped
  canDefault: z.boolean(),
  production: ResourceSchema, // per tick
  consumption: ResourceSchema, // per tick (e.g. food per worker)
  /**
   * Who works this job, by species id.
   *
   * A job can be staffed by more than one species, so the counts add up to
   * the job's worker count.
   */
  species: z.record(z.string(), z.number()),
});

export type Job = z.infer<typeof JobSchema>;

// Define the building schema
export const BuildingSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  cost: ResourceSchema,
});

export type Building = z.infer<typeof BuildingSchema>;

/**
 * A species living in the world.
 *
 * The roster holds the stats of the creatures that are here, which is what
 * decides how well they work, and how many of them there are.
 */
export const SpeciesSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  stats: StatsSchema,
  /**
   * How many of this species are in the world.
   *
   * The people working a job are counted in the job, so this counts the
   * whole species, employed or not.
   */
  count: z.number(),
  /**
   * How many of this species the world began with.
   *
   * These are the lives the village started with, not people the village
   * bred, so they do not count toward the rebirth stat rolls.
   */
  startingCount: z.number(),
});

export type Species = z.infer<typeof SpeciesSchema>;

/**
 * A rebirth the player has started but not confirmed.
 *
 * The rebirth throws the world away and starts a new one, so the player is
 * shown what changes before they commit to it: the stats each species has
 * now, and the stats it will have after.
 *
 * The player also chooses the composition of the next village: which races
 * make up the 5 lives, picked from the rebirth pool.
 */
export const PendingRebirthSchema = z.object({
  /** The stats each species has now, by species id. */
  before: z.record(z.string(), StatsSchema),
  /** The stats each species will have after the rebirth, by species id. */
  after: z.record(z.string(), StatsSchema),
  /**
   * The composition of the next village: how many lives are of each race.
   *
   * The player picks this from the rebirth pool before confirming.
   */
  composition: z.record(z.string(), z.number()),
  /**
   * Faith Power earned by this rebirth: the friendly-village count, gated
   * on the Spring-day-14 rebirth entry. Computed when the rebirth begins so
   * it can be shown on the rebirth screen; banked onto `prestige.faithPower`
   * when the rebirth is confirmed. See `game_design/rebirth.md` (Faith Power).
   */
  faithPowerGained: z.number(),
  /**
   * Each influence at the moment the rebirth began, snapshotted so it
   * survives a reload (the rolls are frozen the same way). Pushed onto each
   * type's `prestige.influenceHistory` ring (most-recent first) at
   * `confirmRebirth`, where it becomes the latest entry for the next world.
   * See `game_design/rebirth.md` (World Influence).
   *
   * Optional so a save written before this field existed loads; the
   * deserializer defaults a missing value to none (an older single-number
   * snapshot is dropped, as it cannot be split by type).
   */
  influenceSnapshot: z.preprocess(
    (value) => (typeof value === 'object' && value !== null ? value : undefined),
    z.record(z.string(), z.number()).optional(),
  ),
  /**
   * The compacted influence the rebirth made when it began (see
   * `data/equipment.ts`). Every one must be allocated to equipment before
   * the rebirth can be confirmed. Absent when nothing was compacted.
   */
  compactedInfluence: z.number().optional(),
  /**
   * The compacted influence allocated to each equipment, by equipment id. It
   * becomes the next world's `equipment`. It starts with everything on the
   * Diviner's Staff and the player moves it on the confirm screen.
   */
  equipment: z.record(z.string(), z.number()).optional(),
  /**
   * The aether floor bought with aether crystals for the next world (see
   * `data/mana.ts`, `getAetherFloorCost`). 0 when none is bought.
   */
  aetherFloor: z.number().optional(),
});

export type PendingRebirth = z.infer<typeof PendingRebirthSchema>;

/**
 * The rebirth pool: how many lives of each species, by species id, the
 * player may use in the next village.
 *
 * The default species always holds REBIRTH_LIVES at the start of a rebirth;
 * every other species accumulates the lives its friendly village grants (a
 * village's `friendlyBoost.rebirthSpecies`). A species absent from the pool
 * has no lives.
 */
export const RebirthPoolSchema = z.record(z.string(), z.number());

export type RebirthPool = z.infer<typeof RebirthPoolSchema>;

/**
 * Per-tick market orders.
 *
 * Gold is the medium of exchange and is never traded, so the allocation maps
 * only hold tradable resources.
 */
export const MarketSchema = z.object({
  /** Units bought per tick, by resource. */
  buys: z.partialRecord(z.enum(MARKET_RESOURCES), z.number()),
  /** Units sold per tick, by resource. */
  sells: z.partialRecord(z.enum(MARKET_RESOURCES), z.number()),
});

export type MarketState = z.infer<typeof MarketSchema>;

/**
 * The diplomatic state of an outsider village.
 *
 * - `undiscovered`: the village exists on the map but is not yet revealed
 *   to the player. Geo-knowledge thresholds flip it to `discovered`.
 * - `discovered`: the player knows the village is there, but has no formal
 *   relations. Cultural Influence thresholds can promote it to `friendly`.
 * - `friendly`: the village trades with the player. Each friendly village
 *   allows one more Market and one more Caravanserai to be built.
 */
export const VillageStatusSchema = z.enum(['undiscovered', 'discovered', 'friendly']);
export type VillageStatus = z.infer<typeof VillageStatusSchema>;

/**
 * An outsider village on the world map.
 *
 * Villages are discovered by accumulating geo-knowledge and made friendly by
 * spending cultural influence. They are created in the `undiscovered` state
 * and only ever move forward in the chain.
 */
export const VillageSchema = z.object({
  /** Stable id, e.g. `village-1`. */
  id: z.string(),
  /** Display name. */
  name: z.string(),
  /** The geo-knowledge threshold at which this village is discovered. */
  discoveryThreshold: z.number(),
  /** The cultural-influence threshold at which this village becomes friendly. */
  friendlyThreshold: z.number(),
  /**
   * A building that must exist before this village can be discovered,
   * even once its geo-knowledge threshold is crossed. The Observatory
   * gates the second village. Optional; village-1 has none.
   */
  /** The faint Diplomacy tab line hinting at what finds this village while it is the next one hidden. */
  discoveryHint: z.string(),
  requiresBuilding: z.string().optional(),
  /**
   * Resources that must be present (held, not spent) before this village can
   * be discovered, even once its geo-knowledge threshold is crossed.
   */
  requiresResources: z.record(z.string(), z.number()).optional(),
  /**
   * Resources that must be present (held, not spent) before this village can
   * turn friendly, even once its influence threshold is crossed.
   */
  friendlyRequiresResources: z.record(z.string(), z.number()).optional(),
  /**
   * Content this village unlocks when it turns friendly. Per-world: it is
   * re-granted each birth and revoked on rebirth, because villages reset
   * to `undiscovered` (see `createInitialVillages`). Permanent unlocks
   * belong to Faith Power buys, not here.
   *
   * - `techs` are added to `researchedTechnologies` (and their building
   *   unlocks applied) the moment the village turns friendly.
   * - `buildings` are added to `unlockedBuildings`.
   */
  unlocks: z.object({
    techs: z.array(z.string()).optional(),
    buildings: z.array(z.string()).optional(),
  }).optional(),
  /**
   * A skill granted to the avatar the first time this village is
   * *discovered* (not befriended). Skills are permanent: they live on
   * `prestige.skills` and survive rebirth. See `data/skills.ts`.
   */
  grantsSkill: z.string().optional(),
  /**
   * A skill granted to the avatar the first time this village turns
   * *friendly* (not when it is discovered). Permanent, like `grantsSkill`.
   */
  friendlyGrantsSkill: z.string().optional(),
  /**
   * The story beat (a `STORIES` id) fired once ever when this village is
   * first discovered.
   */
  discoveryStoryId: z.string().optional(),
  /**
   * The story beat (a `STORIES` id) fired once ever when this village turns
   * friendly.
   */
  friendlyStoryId: z.string().optional(),
  secondLifeFriendlyStoryId: z.string().optional(),
  /**
   * Permanent bonuses earned while this village is friendly. They are read
   * when a rebirth begins, so a village that was friendly when the world
   * ended pays out.
   *
   * - `rebirthSpecies` adds that many lives of each species to the rebirth
   *   pool, making the species available on the rebirth screen.
   */
  friendlyBoost: z.object({
    rebirthSpecies: z.record(z.string(), z.number()).optional(),
  }).optional(),
  /** Whether the village is known to the player yet. */
  status: VillageStatusSchema,
});

export type Village = z.infer<typeof VillageSchema>;

/**
 * The world state for exploration, diplomacy, and culture.
 *
 * Villages are generated when a new world is created (or loaded from a save
 * that predates them, via migration). The player never sees villages that
 * are still `undiscovered`; they are revealed as geo-knowledge crosses each
 * one's `discoveryThreshold`.
 */
export const ExplorationSchema = z.object({
  /** Every village on the map, in discovery order. */
  villages: z.array(VillageSchema),
});

export type ExplorationState = z.infer<typeof ExplorationSchema>;

/**
 * The city center — a virtual building that is always present.
 *
 * It grants housing and storage from the start, and can be upgraded through
 * rebirth and other mechanics. The values here are the current capacities,
 * not the base values; mechanics that improve the city center bump these
 * numbers directly.
 */
export const CityCenterSchema = z.object({
  /** How many people the city center can house. */
  housing: z.number(),
  /** Base storage capacity for every capped resource. */
  storage: ResourceSchema,
});

export type CityCenterState = z.infer<typeof CityCenterSchema>;

/**
 * The stats snapshot recorded with a rebirth story entry.
 *
 * Both the rebirth-specific figures (how this run ended) and the cumulative
 * ones (across every run) are kept, so the player can see how a village
 * compared to the whole arc.
 */
export const StoryRebirthStatsSchema = z.object({
  /** Population at the moment of the rebirth. */
  finalPopulation: z.number(),
  /** The highest population reached during this run. */
  peakPopulation: z.number(),
  /** How many game-days this run lasted. */
  gameDays: z.number(),
  /** Total game-days across every run, including this one. */
  cumulativeGameDays: z.number(),
  /**
   * Faith Power earned across every rebirth up to and including this one.
   * Optional: entries written before the counter existed do not carry it.
   */
  cumulativeFaithPower: z.number().optional(),
  /** The Faith Power this rebirth earned. Optional, like the cumulative figure. */
  faithPowerGained: z.number().optional(),
  /**
   * The species life-weighted average of the total of all stats.
   *
   * For each species, sum its seven stats; weight that sum by how many
   * lives of the species the village held; divide by the total
   * population. A village of one species reads its own stat total.
   *
   * Optional: rebirth entries written before this field existed do not
   * carry it, so the UI hides it when absent.
   */
  weightedAvgStatTotal: z.number().optional(),
  /** The species present in the village, by display name. Optional. */
  speciesInVillage: z.array(z.string()).optional(),
  /** The challenge (a `data/challenges.ts` id) the player was in when the loop ended. */
  challenge: z.string().optional(),
  /** The challenges (ids) completed during the run, in order. */
  challengesCompleted: z.array(z.string()).optional(),
});

export type StoryRebirthStats = z.infer<typeof StoryRebirthStatsSchema>;

/**
 * One line in the story history.
 *
 * Text-only entries (`type: 'story'`) narrate the arc; rebirth entries
 * (`type: 'rebirth'`) carry a stats snapshot the player can open. The `type`
 * field is open-ended so future chapters (discoveries, milestones) can add
 * their own without changing the shape.
 */
export const StoryLogEntrySchema = z.object({
  /** Stable unique id, so a reactive list can key on it. */
  id: z.string(),
  /** What kind of entry this is. */
  type: z.enum(['story', 'rebirth', 'skill']),
  /** The line shown in the history. */
  text: z.string(),
  /** Game time (seconds) when the entry was recorded. */
  gameTime: z.number(),
  /**
   * The rebirth the entry belongs to, shown in its footer: the prestige
   * rebirth count when it was recorded (0 in the first world). A rebirth
   * entry carries the number of the rebirth it records. Missing = not shown.
   */
  rebirthNumber: z.number().optional(),
  /** For rebirth entries: the kind of rebirth. */
  rebirthType: z.string().optional(),
  /** For rebirth entries: the stats snapshot. */
  stats: StoryRebirthStatsSchema.optional(),
  /**
   * When true, the UI opens the story dialog automatically when this entry
   * is added. Used by event-triggered story chapters the player should see.
   */
  autoShow: z.boolean().optional(),
  /**
   * Whether the player has seen this entry. Missing/undefined = unread;
   * the UI marks every entry read when the story dialog or the rebirth
   * Avatar tab is opened.
   */
  read: z.boolean().optional(),
});

export type StoryLogEntry = z.infer<typeof StoryLogEntrySchema>;

/**
 * Player-tunable settings for the story log.
 *
 * The log grows with every rebirth, so the rebirth entries are capped. The
 * player can lower the cap or trim by hand from Settings.
 */
export const StorySettingsSchema = z.object({
  /** How many rebirth entries to keep at most. Default 100. */
  maxRebirthEntries: z.number(),
  /**
   * Story ids whose hint the player dismissed. A soft delete: the hint stays
   * in the catalog and "restore all" empties this list. Missing = none.
   */
  dismissedHints: z.array(z.string()).optional(),
});

export type StorySettings = z.infer<typeof StorySettingsSchema>;

/**
 * Prestige state — the ledger that survives every rebirth.
 *
 * Unlike world state (resources, buildings, tech), the prestige subtree is
 * copied wholesale onto the fresh world in `confirmRebirth`, the same way
 * `rebirthPool` is. It never participates in the tick; it is a ledger.
 *
 * Resources split by lifetime (see `game_design/rebirth.md`):
 * influence-type resources (cultural_influence, production_influence, aetheric_influence,
 * scientific_influence, and the derived world_influence, plus geo_knowledge
 * and gold) reset each rebirth; rebirth-type resources (faithPower) never
 * reset and live here, not on `resources`.
 */
export const PrestigeSchema = z.object({
  /** Banked, unspent Faith Power. A rebirth-type resource: never resets. */
  faithPower: z.number(),
  /** Faith buy id → count/tier owned. */
  purchases: z.record(z.string(), z.number()),
  /**
   * Prior births' snapshots of each influence (cultural_influence,
   * production_influence, scientific_influence), most-recent first, up to
   * `INFLUENCE_HISTORY_DEPTH` deep. An older save held one array of World
   * Influence totals; those cannot be split by type, so they load empty.
   */
  influenceHistory: z.preprocess(
    (value) => (Array.isArray(value) ? {} : value),
    z.record(z.string(), z.array(z.number())),
  ),
  /** Total rebirths ever. Display only; not a gate. */
  rebirthCount: z.number(),
  /**
   * Faith Power earned across every rebirth (rebirth gains and monument
   * grants), gross of spending. A counter for display; it never resets.
   * A save written before it existed has it rebuilt on load.
   */
  faithPowerEarned: z.number().optional(),
  /**
   * Skill ids the avatar knows (see `data/skills.ts`). Permanent: it never
   * resets. A save written before skills existed defaults to none, and the
   * load adds the starting skills (`STARTING_SKILL_IDS`).
   */
  skills: z.array(z.string()).default([]),
  /**
   * The player's wrench choices for configurable booster jobs (the steam
   * engineer): job id, then target tech id, then whether the target is on.
   * A preference outlives the world: it survives every rebirth. A target
   * with no entry has never been seen; see `getEnabledBoostTechsState`.
   */
  boostPreferences: z.record(z.string(), z.record(z.string(), z.boolean())).default({}),
  /**
   * The job each temple boost slot is assigned to: monument id, then one
   * entry per slot (slot n is the monument's copy n+1); null or missing is
   * unassigned. It outlives the world, so a rebuilt copy's slot goes back to
   * its job in the next loop.
   */
  templeBoostTargets: z.record(z.string(), z.array(z.string().nullable())).default({}),
  /**
   * The Faith screen options the player has seen in any loop: an option is
   * seen once its tab was opened while the option was offered. It never
   * resets. A tab holding an unseen option is marked new.
   */
  faithSeenOptions: z.array(z.string()).default([]),
  /**
   * Whether the one-time compaction (see `data/equipment.ts`) has happened.
   * It is a story beat and a lesson, not an enduring mechanic, so it fires at
   * the first time travel with the Faith Production Knowledge skill and never
   * again. It never resets.
   */
  compactionDone: z.boolean().default(false),
  /**
   * Every technology the avatar has researched in any loop, in the order it
   * was first researched. It never resets. With Instinctive Memory these
   * techs show on the research tab in later loops and can be queued. A save
   * written before it existed has it rebuilt from the loaded world's
   * researched techs.
   */
  discoveredTechnologies: z.array(z.string()).default([]),
  /**
   * The challenge the player is in (a `data/challenges.ts` id), or null. It
   * outlives the world: a normal loop keeps it until its goal is met or the
   * player cancels it.
   */
  activeChallenge: z.string().nullable().default(null),
  /** Completions per challenge id. It never resets. */
  challengeCompletions: z.record(z.string(), z.number()).default({}),
  /**
   * The composition the last loop started with (lives per species, normal or
   * challenge). The next time travel pre-fills its allocation from it. It
   * never resets; empty before the first loop.
   */
  lastComposition: z.record(z.string(), z.number()).default({}),
});

export type Prestige = z.infer<typeof PrestigeSchema>;

/**
 * Build progress on one monument type in this world. Per-world: it resets on
 * rebirth with the rest of the world. See `game_design/monuments.md`.
 */
export const MonumentProgressSchema = z.object({
  /** Finished copies. */
  completed: z.number(),
  /** Whole-percent progress (0-99) on the copy being built. */
  progress: z.number(),
  /** Whether the build is toggled on. */
  building: z.boolean(),
  /**
   * Finished copies the build runs up to, then stops. Unset when the player
   * has set none; turning the build on then sets it to `completed + 1`.
   */
  target: z.number().optional(),
  /** Game time (seconds) of the last 1% bought, for the status line. */
  lastStepTime: z.number().optional(),
});

export type MonumentProgress = z.infer<typeof MonumentProgressSchema>;

/**
 * Progress on the influence compaction project in this world. Per-world: it
 * resets on rebirth with the rest of the world. See `game_design/compaction.md`.
 */
export const CompactionProgressSchema = z.object({
  /** Copies finished this loop. Each is compacted influence to spend at time travel. */
  completed: z.number(),
  /** Continuous progress (0 to under 1) on the copy being built. */
  progress: z.number(),
  /** Whether the build is toggled on. */
  building: z.boolean(),
  /**
   * Copies this loop the project runs up to, then stops. Unset when the
   * player has set none; turning the build on then sets it to `completed + 1`.
   */
  target: z.number().optional(),
});

export type CompactionProgress = z.infer<typeof CompactionProgressSchema>;

/**
 * Build progress on the rocket in this world: each stage's whole-percent
 * progress, the project's one toggle, and whether the rocket has launched. Per-world: it
 * resets on rebirth with the rest of the world. See `game_design/rocket.md`.
 */
export const RocketProgressSchema = z.object({
  stages: z.record(z.string(), z.object({
    /** Whole-percent progress (0-100; 100 is a finished stage). */
    progress: z.number(),
  })),
  /** Whether the project is switched on: it carries on through every stage in order. */
  building: z.boolean(),
  /** Whether the launch has happened. */
  launched: z.boolean(),
});

export type RocketProgress = z.infer<typeof RocketProgressSchema>;

/**
 * The player's shaman settings: how the district to boost is chosen, and
 * which district to boost while no monument is being built.
 */
export const ShamanAttunementSchema = z.object({
  mode: z.custom<ShamanAttunementModeId>(isAttunementMode),
  fallbackDistrict: z.custom<BoostableDistrict>(isBoostableDistrict),
  /**
   * The fallback district to start the next loop with. Optional: an old save
   * has none, which keeps the prior behavior (carry the live fallback).
   */
  nextLoopFallbackDistrict: z.custom<BoostableDistrict>(isBoostableDistrict).optional(),
});

/**
 * The player's world-bound settings: choices that change how the game plays
 * but are not progress. They are copied across rebirth, never reset.
 * They are saved with the world and the engine is their single writer.
 */
export const SettingsSchema = z.object({
  /** Milliseconds a tooltip waits before it shows; 0 shows at once. */
  tooltipDelay: z.number(),
  /**
   * True when the game clock is held still. Pausing does not change the
   * world, it only stops the clock.
   */
  paused: z.boolean(),
  /** True when the game saves just before the tab closes or refreshes. */
  saveOnExit: z.boolean(),
  /**
   * Whether the research queue buys any queued tech that is ready (true) or
   * only the tech at the front of the queue (false).
   */
  researchQueueAnyOrder: z.boolean(),
  /**
   * Whether the building queue builds any queued building whose costs are met
   * (true) or only the building at the front of the queue (false).
   */
  buildingQueueAnyOrder: z.boolean().default(false),
  /**
   * Whether the Buildings tab reads "Build", the City Center tab "CC" and the
   * jump buttons "J B" / "J F". Turned on by the Building Queue Faith buy.
   */
  shortTabLabels: z.boolean().default(false),
  /**
   * Banked offline time boost, in milliseconds. It is real time, not world
   * progress, so it carries across rebirth like the other settings.
   */
  offlineBank: z.number().default(0),
  /** Whether the resource tab shows the resource's icon in place of its name. */
  resourceTabIcons: z.boolean().default(true),
  /**
   * The resource view each viewport breakpoint uses: the list or the grid,
   * beside the tabs or above them. The breakpoint is picked by viewport width.
   */
  resourceViews: z.object({
    mobile: z.enum(RESOURCE_VIEW_MODES),
    tablet: z.enum(RESOURCE_VIEW_MODES),
    desktop: z.enum(RESOURCE_VIEW_MODES),
  }).default(() => ({ ...DEFAULT_RESOURCE_VIEWS })),
  /**
   * The job (a `canDefault` job id) that is the default job, where new people
   * go, when a new loop or a hard reset starts.
   */
  newLoopDefaultJob: z.string().default(DEFAULT_NEW_LOOP_DEFAULT_JOB),
  /** How the resource grid colors its cells. */
  resourceGridScheme: z.enum(GRID_SCHEMES).default(DEFAULT_GRID_SCHEME),
  /** The colors that mean positive and negative. */
  colorPalette: z.enum(COLOR_PALETTES).default(DEFAULT_COLOR_PALETTE),
  /** The typeface of the interface. */
  font: z.enum(FONT_CHOICES).default(DEFAULT_FONT_CHOICE),
  /** How the shamans pick the district to boost. */
  shamanAttunement: ShamanAttunementSchema,
  /** Story log settings. */
  story: StorySettingsSchema,
});

export type Settings = z.infer<typeof SettingsSchema>;

// Define the main world state schema
export const WorldStateSchema = z.object({
  version: z.string(),
  tick: z.number(),
  resources: ResourceSchema,
  population: z.number(),
  jobs: z.record(z.string(), JobSchema),
  /**
   * The jobs in priority order, top to bottom.
   *
   * The player sets this order in the Jobs panel. It is a list of every job
   * id, so the order stays complete even when a job is not on screen.
   */
  jobOrder: z.array(z.string()),
  buildings: z.record(z.string(), BuildingSchema),
  buildingCounts: z.record(z.string(), z.number()), // built count per building type
  /** The species living in the world, by species id. */
  species: z.record(z.string(), SpeciesSchema),
  unlockedBuildings: z.array(z.string()),
  /** Technologies the player has researched. */
  researchedTechnologies: z.array(z.string()),
  /**
   * Purchase levels of `infinite` techs, by tech id. Per-world: it resets with
   * the world. A researched tech with no entry is level 1.
   */
  techLevels: z.record(z.string(), z.number()).default({}),
  /**
   * The research queue, front first: technologies bought automatically as
   * their costs are met. Every queued tech's unresearched prerequisites sit
   * earlier in the queue. Per-world: it empties on time travel.
   */
  researchQueue: z.array(z.string()).default([]),
  /**
   * The building queue, front first: building type ids built automatically as
   * their costs are met. The same building may be queued many times. Per-world:
   * it empties on time travel.
   */
  buildingQueue: z.array(z.string()).default([]),
  gameTime: z.number(), // in seconds
  defaultJob: z.string(), // id of the job new workers go to
  market: MarketSchema,
  /**
   * The city center — a virtual building that is always present.
   *
   * It grants housing and storage from the start, and can be upgraded
   * through rebirth and other mechanics.
   */
  cityCenter: CityCenterSchema,
  /**
   * A rebirth the player has started but not confirmed.
   *
   * It is absent while no rebirth is pending. The player is taken out of the
   * village while it is there, so it has to be saved with the world.
   */
  pendingRebirth: PendingRebirthSchema.optional(),
  /**
   * The rebirth pool.
   *
   * Tracks what races are available for the next village. Starts at zero
   * elves and grows by one each time the player confirms a rebirth.
   */
  rebirthPool: RebirthPoolSchema,
  /**
   * The equipment this world wears, by equipment id (see `data/equipment.ts`).
   * It lasts one loop: a rebirth replaces it with what that rebirth compacted.
   */
  equipment: z.record(z.string(), z.number()),
  /**
   * The seed the births draw from: 12 lowercase alphanumerics. Each birth
   * roll and species pick reads it and writes the next seed back. It carries
   * across rebirth.
   */
  rebirthSpeciesSeed: z.string(),
  /**
   * The seed the discoveries draw from, in the same shape as
   * `rebirthSpeciesSeed`. Explorer cache finds are its first draws: the
   * explorer is the first entity that makes discoveries. It carries across
   * rebirth.
   */
  discoverySeed: z.string(),
  /**
   * Exploration, diplomacy, and culture state.
   *
   * Holds the outsider villages on the world map. A new world starts with a
   * fixed set, all undiscovered; geo-knowledge and cultural influence move
   * them through the discovery → friendly chain. Resets with the world on
   * rebirth.
   */
  exploration: ExplorationSchema,
  /**
   * The story history log.
   *
   * Most recent entries first. Text-only entries narrate the arc; rebirth
   * entries carry a stats snapshot. The log grows with play, so rebirth
   * entries are capped by `settings.story.maxRebirthEntries`.
   */
  storyLog: z.array(StoryLogEntrySchema),
  /** The player's world-bound settings. They carry across rebirth. */
  settings: SettingsSchema,
  /**
   * The highest population reached during this run.
   *
   * A running high-water mark, updated whenever population rises, so a
   * rebirth can record how big the village got, not just how it ended.
   */
  peakPopulation: z.number(),
  /**
   * The research produced during this run, overflow past the storage cap
   * included. The research challenge's goal reads it.
   */
  researchAcquired: z.number().default(0),
  /**
   * The challenges completed during this run (challenge ids, in order). The
   * loop's story entry lists them.
   */
  challengesCompleted: z.array(z.string()).default([]),
  /**
   * Total game-days across every run, including the current one.
   *
   * Persists across rebirths so the story can show the player's whole arc.
   */
  cumulativeGameDays: z.number(),
  /**
   * Prestige state — the ledger that survives every rebirth.
   *
   * Copied wholesale onto the fresh world in `confirmRebirth`. Holds
   * Faith Power (a rebirth-type resource), Faith purchases, and the
   * World Influence history ring. See `PrestigeSchema`.
   */
  prestige: PrestigeSchema,
  /**
   * Monument build progress by monument id. Entries appear lazily, the first
   * time a monument is toggled on. Resets each rebirth.
   */
  monuments: z.record(z.string(), MonumentProgressSchema),
  /** The influence compaction project. Resets each rebirth. */
  compaction: CompactionProgressSchema,
  /** The rocket project. Resets each rebirth. */
  rocket: RocketProgressSchema,
  /**
   * The latent mana in the aether around the village: the world mana pool.
   * Pulses fill it, decay drains it, and staffed shamans pull from it. A
   * per-world value: it resets each rebirth. See `game_design/mana.md`.
   */
  worldMana: z.number(),
  /**
   * The seed the mana pulses draw from, in the same shape as
   * `rebirthSpeciesSeed`. A new world gets a fresh one.
   */
  worldManaSeed: z.string(),
  /** Game time (seconds) of the last mana pulse. */
  lastPulseTime: z.number(),
  /**
   * Whether the new world's early first pulse has come due (fired, or passed
   * with the avatar not yet knowing `mana_instinct`).
   */
  firstManaPulseDone: z.boolean(),
  /**
   * Aether that is always in the world: the pullers draw on the pool plus
   * this floor, and it is never drawn down or decayed. Bought with aether
   * crystals on the time travel screen; fixed for the loop.
   */
  aetherFloor: z.number(),
  /**
   * The district the shamans boost right now. Kept on the world so the
   * boost only moves when a new top district clears the switch margin.
   */
  shamanDistrict: z.custom<BoostableDistrict>(isBoostableDistrict),
});

export type WorldState = z.infer<typeof WorldStateSchema>;

// Create initial state
export const createInitialState = (): WorldState => {
  // The starting population, as the number of humans in the roster.
  const startingPopulation = STARTING_WORLD.population;

  const initialState: WorldState = {
    version: GAME_VERSION,
    tick: 0,
    resources: {
      ...STARTING_WORLD.resources,
    },
    population: startingPopulation,
    jobs: Object.fromEntries(
      Object.entries(JOBS).map(([id, job]) => [
        id,
        {
          ...job,
          workers: 0,
          species: {},
          production: fillResource(job.production),
          consumption: fillResource(job.consumption),
        },
      ]),
    ),
    jobOrder: [...DEFAULT_JOB_ORDER],
    buildings: {},
    buildingCounts: {},
    /**
     * The species in the world.
     *
     * A new world starts with humans, who are competent at most things and
     * hopeless with magic. The roster holds the stats of the creatures that
     * are here, so a species that arrives later brings its own stats.
     */
    species: Object.fromEntries(
      SPECIES.filter((species) => STARTING_SPECIES_IDS.includes(species.id)).map((species) => [species.id, {
        id: species.id,
        name: species.name,
        description: species.description,
        stats: { ...species.baseStats },
        count: 0,
        startingCount: 0,
      }]),
    ),
    unlockedBuildings: [...STARTING_WORLD.unlockedBuildings],
    researchedTechnologies: [],
    techLevels: {},
    researchQueue: [],
    buildingQueue: [],
    gameTime: 0,
    defaultJob: 'unemployed',
    market: {
      buys: {},
      sells: {},
    },
    /**
     * The city center — a virtual building that is always present.
     *
     * Initial values can be upgraded through rebirth and other mechanics.
     */
    cityCenter: {
      housing: STARTING_WORLD.cityCenter.housing,
      storage: { ...STARTING_WORLD.cityCenter.storage },
    },
    rebirthPool: {
      [DEFAULT_SPECIES_ID]: startingPopulation,
    },
    equipment: {},
    rebirthSpeciesSeed: createRandomSeed(),
    discoverySeed: createRandomSeed(),
    exploration: {
      villages: createInitialVillages(),
    },
    storyLog: [
      {
        id: STORIES.intro.id,
        type: 'story',
        text: STORIES.intro.text,
        gameTime: 0,
        rebirthNumber: 0,
      },
    ],
    settings: {
      tooltipDelay: DEFAULT_TOOLTIP_DELAY,
      paused: false,
      saveOnExit: true,
      offlineBank: 0,
      researchQueueAnyOrder: false,
      buildingQueueAnyOrder: false,
      shortTabLabels: false,
      resourceTabIcons: true,
      resourceViews: { ...DEFAULT_RESOURCE_VIEWS },
      resourceGridScheme: DEFAULT_GRID_SCHEME,
      colorPalette: DEFAULT_COLOR_PALETTE,
      font: DEFAULT_FONT_CHOICE,
      newLoopDefaultJob: DEFAULT_NEW_LOOP_DEFAULT_JOB,
      shamanAttunement: defaultShamanAttunement(),
      story: { maxRebirthEntries: 100 },
    },
    peakPopulation: startingPopulation,
    researchAcquired: 0,
    challengesCompleted: [],
    cumulativeGameDays: 0,
    prestige: {
      faithPower: 0,
      purchases: {},
      influenceHistory: {},
      rebirthCount: 0,
      faithPowerEarned: 0,
      skills: [...STARTING_SKILL_IDS],
      boostPreferences: {},
      templeBoostTargets: {},
      faithSeenOptions: [],
      compactionDone: false,
      discoveredTechnologies: [],
      activeChallenge: null,
      challengeCompletions: {},
      lastComposition: {},
    },
    monuments: Object.fromEntries(MONUMENTS.map((m) => [m.id, { completed: 0, progress: 0, building: false }])),
    compaction: { completed: 0, progress: 0, building: false },
    rocket: createInitialRocket(),
    worldMana: 0,
    worldManaSeed: createRandomSeed(),
    lastPulseTime: 0,
    firstManaPulseDone: false,
    aetherFloor: 0,
    shamanDistrict: DEFAULT_FALLBACK_DISTRICT,
  };

  // The roster counts the whole population, which is all of one species
  // when a world starts.
  const startingSpecies = initialState.species[DEFAULT_SPECIES_ID];
  if (startingSpecies) {
    startingSpecies.count = startingPopulation;
    startingSpecies.startingCount = startingPopulation;
  }

  // Population is derived from the species roster, so set it last.
  initialState.population = startingPopulation;

  // Put initial population in the default job
  const defaultJobRef = initialState.jobs[initialState.defaultJob];
  if (defaultJobRef) {
    defaultJobRef.workers = startingPopulation;
    defaultJobRef.species = { [DEFAULT_SPECIES_ID]: startingPopulation };
  }

  return initialState;
};
