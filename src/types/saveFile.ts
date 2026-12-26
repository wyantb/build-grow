import { z } from 'zod';
import {
  MarketSchema,
  CompactionProgressSchema,
  RocketProgressSchema,
  MonumentProgressSchema,
  PendingRebirthSchema,
  StoryLogEntrySchema,
  SettingsSchema,
  PrestigeSchema,
  VillageStatusSchema,
} from './worldState.js';

/**
 * The on-disk shape of a save.
 *
 * The payload holds only what changes while the game runs. Everything else
 * (job names, production rates, building costs) is derived from the game
 * data when the save is loaded, so a balance change applies to old saves
 * instead of being frozen inside them.
 */

/** Identifies a save as belonging to this game. */
export const SAVE_FORMAT = 'build-grow.save';

/**
 * The version of the save format itself.
 *
 * This moves only when the shape of a save changes. It is separate from the
 * game version, which moves when the game's rules change.
 */
export const SAVE_VERSION = 3;

/** Worker counts per job, and who works them. */
const JobWorkersSchema = z.record(z.string(), z.object({
  workers: z.number(),
  /**
   * The species working the job, by species id.
   *
   * A save written before jobs tracked their species does not have this, so
   * it is optional and defaults to nobody.
   */
  species: z.record(z.string(), z.number()).optional(),
}));

/**
 * One building instance.
 *
 * Only the identity is saved; the rest comes from the building catalog.
 */
const SavedBuildingSchema = z.object({
  id: z.string(),
});

/** The mutable part of the world. */
export const SavePayloadSchema = z.object({
  /**
   * The game version that wrote this payload.
   *
   * The envelope carries the version too, but the payload keeps its own so
   * that a bare payload can still be checked against the game. It is optional
   * because saves written before the payload carried a version do not have
   * one, and those should still load.
   */
  version: z.string().optional(),
  tick: z.number(),
  gameTime: z.number(),
  population: z.number(),
  /**
   * Resource amounts. Stored as a lenient record so a save written before a
   * resource existed (e.g. `world_influence`) still parses; the deserializer
   * fills any missing keys to 0 from the catalog. This matches how buildings,
   * jobs, and the prestige ledger each tolerate a missing key on an old save.
   */
  resources: z.record(z.string(), z.number()),
  defaultJob: z.string(),
  jobs: JobWorkersSchema,
  /**
   * The jobs in priority order, top to bottom.
   *
   * A save written before the jobs could be ordered does not have this, so
   * it is optional and the starting order is used instead.
   */
  jobOrder: z.array(z.string()).optional(),
  /**
   * The species living in the world, by species id.
   *
   * Only the stats are saved: the name and the description come from the
   * species catalog on load.
   */
  species: z.record(z.string(), z.object({
    stats: z.object({
      strength: z.number(),
      dexterity: z.number(),
      constitution: z.number(),
      intelligence: z.number(),
      wisdom: z.number(),
      charisma: z.number(),
      manaSensitivity: z.number(),
      /** A save written before this stat existed takes the catalog species' value on load. */
      faithEfficiency: z.number().optional(),
    }),
    /**
     * How many of this species are in the world.
     *
     * A save written before the roster counted its species does not have
     * this, so it is optional and defaults to none.
     */
    count: z.number().optional(),
    /**
     * How many of this species the world began with.
     *
     * A save written before the world tracked this does not have it, so it
     * is optional; the load falls back to the lives a village starts with.
     */
    startingCount: z.number().optional(),
  })).optional(),
  buildings: z.record(z.string(), SavedBuildingSchema),
  buildingCounts: z.record(z.string(), z.number()),
  unlockedBuildings: z.array(z.string()),
  /**
   * The technologies the player has researched.
   *
   * A save written before the research system existed does not have this,
   * so it is optional and defaults to none.
   */
  researchedTechnologies: z.array(z.string()).optional(),
  /** Purchase levels of infinite techs. Optional: a save without it reads every researched tech as level 1. */
  techLevels: z.record(z.string(), z.number()).optional(),
  /**
   * The research queue, front first. A save written before the queue existed
   * does not have it, so it is optional and loads empty.
   */
  researchQueue: z.array(z.string()).optional(),
  /** The building queue, front first; optional like the research queue. */
  buildingQueue: z.array(z.string()).optional(),
  market: MarketSchema,
  /**
   * A rebirth the player has started but not confirmed.
   *
   * It is optional because a save written before the rebirth existed does
   * not have one, and because most saves are made outside a rebirth.
   */
  pendingRebirth: PendingRebirthSchema.optional(),
  /**
   * The rebirth pool.
   *
   * Tracks what races are available for the next village. A save written
   * before the pool existed does not have it, so it defaults to zero elves.
   */
  rebirthPool: z.record(z.string(), z.number()).optional(),
  /** The equipment the world wears. A save written before it existed has none. */
  equipment: z.record(z.string(), z.number()).optional(),
  /**
   * The seed the births draw from. A save written before it existed does not
   * have it, so a fresh seed is made on load.
   */
  rebirthSpeciesSeed: z.string().optional(),
  /** The seed explorer discoveries draw from; made fresh on load when absent. */
  discoverySeed: z.string().optional(),
  /**
   * The story history log.
   *
   * A save written before the story log existed does not have one, so it
   * defaults to the introductory entry on load.
   */
  storyLog: z.array(StoryLogEntrySchema).optional(),
  /** The player's world-bound settings. */
  settings: SettingsSchema,
  /**
   * The highest population reached during this run.
   *
   * A save written before this was tracked defaults to the current
   * population on load.
   */
  peakPopulation: z.number().optional(),
  researchAcquired: z.number().optional(),
  challengesCompleted: z.array(z.string()).optional(),
  /**
   * Total game-days across every run.
   *
   * A save written before this was tracked defaults to zero on load.
   */
  cumulativeGameDays: z.number().optional(),
  /**
   * Prestige state — Faith Power, purchases, and World Influence history.
   *
   * A save written before the prestige system existed does not have it, so
   * it is optional and defaults to zeroed prestige on load.
   */
  prestige: PrestigeSchema.optional(),
  /**
   * Monument build progress. Optional: a save written before monuments
   * existed has none, and every monument loads unbuilt.
   */
  monuments: z.record(z.string(), MonumentProgressSchema).optional(),
  /** Influence compaction progress. Optional: a save without it loads unbuilt. */
  compaction: CompactionProgressSchema.optional(),
  /** Rocket progress. Optional: a save without it loads unbuilt. */
  rocket: RocketProgressSchema.optional(),
  /**
   * Mana: the pool, the seed its pulses draw from, the game time of the last
   * pulse, the shaman settings and the boosted district. All optional: a
   * save written before mana existed gets an empty pool, a fresh seed, the
   * default settings, and its pulse clock set to the last whole interval.
   */
  worldMana: z.number().optional(),
  worldManaSeed: z.string().optional(),
  lastPulseTime: z.number().optional(),
  /** Whether the early first pulse is spent; a save without it counts as spent. */
  firstManaPulseDone: z.boolean().optional(),
  /** The aether floor of the world; a save without it has none. */
  aetherFloor: z.number().optional(),
  shamanDistrict: z.string().optional(),
  /**
   * Exploration state — the discovery/friendly status of each village.
   *
   * Only each village's `status` is saved; the rest (name, thresholds,
   * unlocks) comes from the village catalog on load. A save written before
   * villages were persisted does not have this, so it defaults to every
   * village `undiscovered` on load (the pre-existing behavior).
   */
  exploration: z.object({
    villages: z.array(z.object({
      id: z.string(),
      status: VillageStatusSchema,
    })),
  }).optional(),
});

export type SavePayload = z.infer<typeof SavePayloadSchema>;

/**
 * The complete save file.
 *
 * `saveVersion` gates the shape of `state`, `gameVersion` records which
 * build of the game wrote the file.
 */
export const SaveEnvelopeSchema = z.object({
  format: z.literal(SAVE_FORMAT),
  saveVersion: z.number(),
  gameVersion: z.string(),
  savedAt: z.string(),
  state: SavePayloadSchema,
});

export type SaveEnvelope = z.infer<typeof SaveEnvelopeSchema>;
