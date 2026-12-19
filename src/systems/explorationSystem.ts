import type { Resource, WorldState } from '../types/worldState.js';
import type { Village } from '../types/worldState.js';
import {
  RESOURCE_DISPLAY_ORDER,
  RAW_MATERIAL_RESOURCES,
  MANUFACTURED_RESOURCES,
  EMPTY_RESOURCE_BASE,
  CAPPED_RESOURCES,
} from '../data/resources.js';
import type { ResourceEnum, CappedResource } from '../data/resources.js';
import {
  getMaxStorageState,
} from './engineLogic.js';

/**
 * The cache-eligible resources.
 *
 * A cache rolls a resource the player can store, so it is drawn from the raw
 * materials and manufactures. `bronze` is included: finding a bronze cache
 * is a windfall, not a shortcut around the bronze chain, because the chain
 * still has to be unlocked to spend the bronze on tool-boosting braziers.
 */
const CACHE_RESOURCES: ResourceEnum[] = [
  ...RAW_MATERIAL_RESOURCES,
  ...MANUFACTURED_RESOURCES,
];

/**
 * The base per-tick chance each explorer job has of finding a resource cache.
 *
 * 0.1% per tick, per the design doc. The effective chance is this base scaled
 * by the explorer's stat factor and tool boost (the same multipliers that
 * scale geo-knowledge production), so better-equipped, better-statted
 * explorers find caches more often. The engine draws the roll from the
 * world's `discoverySeed`, so a seed fixes which finds happen.
 */
export const CACHE_CHANCE_PER_TICK = 0.001;

/**
 * One second, in ticks. The engine runs at 5 ticks per second, so 60 seconds
 * (a "minute of production") is 300 ticks. The cache value is the current
 * staffed rate of the producing job × 300.
 */
const TICKS_PER_SECOND = 5;
const TICKS_PER_MINUTE = 60 * TICKS_PER_SECOND;

/** The 15-second gift a village grants on its first promotion to friendly. */
const TICKS_PER_GIFT = 15 * TICKS_PER_SECOND;

/**
 * The exploration, diplomacy, and culture system.
 *
 * It owns the rules that sit outside the normal job production loop:
 * - Explorers do not function unless a tool forge is staffed and can
 *   afford its metal: a bronzesmith (`brazier_tender`, gated by
 *   `bronze_machete`), a blacksmith (gated by `iron_machete`) or a
 *   steelsmith (gated by `steel_machete`). This is a global gate, not per
 *   guild.
 * - Geo-knowledge thresholds discover villages; a cultural- or
 *   scientific-influence threshold (whichever is higher counts) promotes
 *   them to friendly. Both influences are produced in the normal job loop
 *   and by resource overflow, not here.
 * - While explorers are functioning, each explorer job has a small chance
 *   per tick of finding a resource cache.
 *
 * The system reads engine state and mutates the world in place, the same
 * pattern `MarketSystem` uses. It holds no state of its own beyond a
 * reference to the world, so a load rebuilds it trivially.
 */
class ExplorationSystem {
  constructor(private state: WorldState, private random: () => number = Math.random) {}

  /**
   * Whether a single job's stock covers its full per-worker consumption.
   * Used by the gate's affordability test — the same test the job loop
   * applies — so a forge that would be skipped for lack of metal does not
   * hold the gate open.
   */
  private canAffordConsumption(jobId: string): boolean {
    const job = this.state.jobs[jobId];
    if (!job || job.workers <= 0) {
      return false;
    }
    for (const key of RESOURCE_DISPLAY_ORDER) {
      if (job.consumption[key] && job.consumption[key] * job.workers > this.state.resources[key]) {
        return false;
      }
    }

    return true;
  }

  /**
   * Whether the explorer gate is open this tick.
   *
   * The gate is global: one staffed, affordable tool forge keeps every
   * explorer functioning. Any forge qualifies — a bronzesmith (gated by
   * `bronze_machete`), a blacksmith (gated by `iron_machete`) or a
   * steelsmith (gated by `steel_machete`). "Can
   * afford" uses the same test the job loop applies — the stock covers the
   * full consumption of all the forge's workers.
   */
  isExplorerGateOpen(): boolean {
    const researched = new Set(this.state.researchedTechnologies);
    if (researched.has('bronze_machete') && this.canAffordConsumption('brazier_tender')) {
      return true;
    }
    if (researched.has('iron_machete') && this.canAffordConsumption('blacksmith')) {
      return true;
    }

    if (researched.has('steel_machete') && this.canAffordConsumption('steelsmith')) {
      return true;
    }

    return false;
  }

  /**
   * Reveal villages whose geo-knowledge discovery threshold has been crossed.
   *
   * Villages are checked in order; each `undiscovered` village whose
   * threshold the current geo-knowledge meets becomes `discovered`, *unless*
   * it carries a `requiresBuilding` that is not yet built — the second
   * village stays hidden until the Observatory exists even if geo-knowledge
   * has long since crossed its threshold. Returns the villages that changed,
   * so the engine can log or react to the event.
   */
  discoverVillages(): Village[] {
    const changed: Village[] = [];
    const geo = this.state.resources.geo_knowledge;

    for (const village of this.state.exploration.villages) {
      if (village.status !== 'undiscovered') {
        continue;
      }
      if (village.requiresBuilding && (this.state.buildingCounts[village.requiresBuilding] ?? 0) <= 0) {
        continue;
      }
      const required = Object.entries(village.requiresResources ?? {});
      if (required.some(([key, amount]) => (this.state.resources[key as ResourceEnum] ?? 0) < (amount ?? 0))) {
        continue;
      }
      if (geo >= village.discoveryThreshold) {
        village.status = 'discovered';
        changed.push(village);
      }
    }

    return changed;
  }

  /**
   * The influence a village's `friendlyThreshold` is compared against: the
   * larger of cultural and scientific influence. They do not add together.
   */
  getFriendlyInfluence(): number {
    return Math.max(
      this.state.resources.cultural_influence,
      this.state.resources.scientific_influence,
    );
  }

  /**
   * Promote discovered villages to friendly when either cultural influence
   * or scientific influence reaches the village's threshold, provided the
   * village's `friendlyRequiresResources` are held (not spent). The two
   * influences do not add together; the larger one is compared.
   *
   * The first village promoted to friendly grants a one-time gift of 15
   * seconds of production of every resource (ignoring consumption), clamped
   * to storage. Returns the gift (a full Resource, zeroed outside the gift)
   * so the engine can apply it; `null` when no promotion happened or the
   * gift was already granted.
   *
   * The gift is computed from the *current staffed rate* of each producing
   * job, the same definition the cache uses.
   */
  promoteVillages(
    perTickRatesByJob: ReadonlyMap<string, Resource>,
  ): { promoted: Village[]; gift: Resource | null } {
    const promoted: Village[] = [];
    const influence = this.getFriendlyInfluence();

    // The gift is "first village to friendly": it fires only when the world
    // starts the tick with zero friendly villages. Capture that before the
    // loop mutates any status, so a same-tick promotion of village-2 does not
    // mistake village-1's just-set status for "already had a friendly".
    const hadFriendlyBefore = this.state.exploration.villages.some(
      (v) => v.status === 'friendly',
    );
    let firstFriendlyThisTick = false;

    for (const village of this.state.exploration.villages) {
      if (village.status !== 'discovered') {
        continue;
      }
      const required = Object.entries(village.friendlyRequiresResources ?? {});
      if (required.some(([key, amount]) => (this.state.resources[key as ResourceEnum] ?? 0) < (amount ?? 0))) {
        continue;
      }
      if (influence >= village.friendlyThreshold) {
        village.status = 'friendly';
        promoted.push(village);

        if (!hadFriendlyBefore && !firstFriendlyThisTick) {
          firstFriendlyThisTick = true;
        }
      }
    }

    const gift = firstFriendlyThisTick
      ? this.computeGift(perTickRatesByJob)
      : null;

    return { promoted, gift };
  }

  /**
   * The 15-second gift: each resource's current staffed rate × 15 seconds,
   * clamped to storage capacity. Consumption is ignored (a pure gift).
   *
   * `perTickRatesByJob` is the net per-tick production of each producing job,
   * already gated on affordability by the engine. Resources that nothing
   * produces get nothing.
   */
  private computeGift(perTickRatesByJob: ReadonlyMap<string, Resource>): Resource {
    const gift: Resource = { ...EMPTY_RESOURCE_BASE };

    for (const rates of perTickRatesByJob.values()) {
      for (const key of RESOURCE_DISPLAY_ORDER) {
        if (rates[key] > 0) {
          gift[key] += rates[key] * TICKS_PER_GIFT;
        }
      }
    }

    this.clampToStorage(gift);

    return gift;
  }

  /**
   * Roll for a cache find on each functioning explorer job.
   *
   * Each staffed explorer job whose gate is open has a per-tick chance of
   * finding a cache. The chance is the base `CACHE_CHANCE_PER_TICK` scaled by
   * the explorer's stat factor and tool boost — the same multipliers that
   * scale geo-knowledge production — so the engine passes the effective chance
   * per job in `chanceByJob` rather than re-deriving it here. The cache is one
   * minute (300 ticks) of the *current staffed rate* of the job that produces
   * the rolled resource, clamped to storage; overflow is discarded.
   *
   * `perTickRatesByJob` maps producing-job id → its net per-tick production,
   * so the cache value reflects stats and boosts, not the catalog base rate.
   *
   * Returns the caches found this tick (resource + amount), so the engine
   * applies them in the same tick and can log the event.
   */
  rollCaches(
    explorerJobs: ReadonlyArray<string>,
    perTickRatesByJob: ReadonlyMap<string, Resource>,
    chanceByJob: ReadonlyMap<string, number>,
    gateOpen: boolean,
  ): { resource: ResourceEnum; amount: number }[] {
    if (!gateOpen) {
      return [];
    }

    const finds: { resource: ResourceEnum; amount: number }[] = [];

    for (const jobId of explorerJobs) {
      const job = this.state.jobs[jobId];
      if (!job || job.workers <= 0) {
        continue;
      }

      // The effective per-tick chance for this explorer job, already scaled
      // by its stat factor and tool boost by the engine. Clamp to [0, 1] so a
      // hugely-boosted explorer cannot exceed certainty.
      const chance = Math.min(1, Math.max(0, chanceByJob.get(jobId) ?? 0));

      // One roll per staffed worker, so a fuller guild finds more.
      for (let w = 0; w < job.workers; w++) {
        if (this.random() >= chance) {
          continue;
        }

        const resource = CACHE_RESOURCES[Math.floor(this.random() * CACHE_RESOURCES.length)];
        if (!resource) {
          continue;
        }
        const rate = this.producingRate(resource, perTickRatesByJob);
        if (rate <= 0) {
          // Nothing produces this resource yet; the cache is empty.
          continue;
        }

        let amount = rate * TICKS_PER_MINUTE;
        amount = this.clampSingleToStorage(resource, amount);
        if (amount > 0) {
          finds.push({ resource, amount });
        }
      }
    }

    return finds;
  }

  /**
   * The current per-tick production rate of `resource`, summed across every
   * producing job. Net of consumption, as the engine gates it.
   */
  private producingRate(
    resource: ResourceEnum,
    perTickRatesByJob: ReadonlyMap<string, Resource>,
  ): number {
    let rate = 0;
    for (const rates of perTickRatesByJob.values()) {
      if (rates[resource] > 0) {
        rate += rates[resource];
      }
    }

    return rate;
  }

  /**
   * Clamp a positive addition to a single resource's storage cap.
   *
   * Overflow is discarded (the design choice for caches and gifts). Resources
   * without a cap (influence, and gold) are not clamped.
   */
  private clampSingleToStorage(resource: ResourceEnum, amount: number): number {
    if (amount <= 0) {
      return 0;
    }
    if (!CAPPED_RESOURCES.includes(resource as CappedResource)) {
      return amount;
    }
    const cap = getMaxStorageState(this.state, resource as CappedResource);
    if (cap <= 0) {
      // Tech-gated but not yet unlocked: no room.
      return 0;
    }
    const current = this.state.resources[resource];

    return Math.min(amount, Math.max(0, cap - current));
  }

  /**
   * Clamp a full Resource gift to storage, in place.
   *
   * Each resource is clamped to its own cap; overflow is discarded. The gift
   * is applied to the world by the engine after this returns.
   */
  private clampToStorage(gift: Resource): void {
    for (const key of RESOURCE_DISPLAY_ORDER) {
      if (gift[key] <= 0) {
        continue;
      }
      gift[key] = this.clampSingleToStorage(key, gift[key]);
    }
  }

  /** The friendly-village count, used by the market/caravanserai build gate. */
  getFriendlyVillageCount(): number {
    return this.state.exploration.villages.filter((v) => v.status === 'friendly').length;
  }

  /**
   * The discovered-village count: every village past `undiscovered`, so
   * friendly villages are included. This is the Diplomacy tab's "YY".
   */
  getDiscoveredVillageCount(): number {
    return this.state.exploration.villages.filter((v) => v.status !== 'undiscovered').length;
  }

  /** Every village, in discovery order. */
  getVillages(): Village[] {
    return this.state.exploration.villages;
  }
}

export default ExplorationSystem;
