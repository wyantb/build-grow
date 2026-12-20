import type { ResourceEnum } from '../data/resources.js';

/**
 * The resource grid's sort order: what most needs the player's eye first.
 *
 * Resources fall into tiers, top to bottom:
 *
 * 1. Draining: a negative rate. Within the tier the nearest to empty leads.
 * 2. Goal-relevant: the resource feeds something the player is working
 *    toward (see `GOAL_WEIGHTS`). Within the tier the larger goal weight
 *    leads, then the emptier storage.
 * 3. The rest, in the catalog's display order.
 * 4. Food, last, unless it is draining: a starving village is the most
 *    urgent thing there is, so food then sorts in the first tier.
 *
 * The scoring is pure over a snapshot so it is testable without an engine;
 * the engine builds the snapshot (`GameEngine.getResourceUrgencyOrder`) from
 * the signals it already exposes: the monuments being built, the next
 * village's bill, the research that can be bought, and the influence
 * flowing in.
 */

/** What a source of goal relevance adds to a resource's goal weight. */
export const GOAL_WEIGHTS = {
  /** Research, while a visible tech's research cost fits within the research cap. */
  research: 4,
  /** A resource in the bill of a monument whose build is switched on. */
  monument: 3,
  /** A resource the next village needs: to be found, or to turn friendly. */
  village: 2,
  /** An influence resource with a positive rate: the loop's steady output. */
  influence: 1,
} as const;

/** A rate below this magnitude (per second) counts as flat. */
export const URGENCY_RATE_EPSILON = 1e-9;

/** One resource's snapshot for the urgency sort. */
export interface UrgencyEntry {
  key: ResourceEnum;
  /** Net change per second. */
  rate: number;
  amount: number;
  /** The storage cap; omitted for an uncapped resource. */
  cap?: number | undefined;
  /** The summed goal weight; 0 when the resource serves no goal. */
  goalWeight: number;
}

/** The fraction of the storage held, 0 for an uncapped resource. */
const fillFraction = (entry: UrgencyEntry): number =>
  entry.cap !== undefined && entry.cap > 0 ? Math.min(1, entry.amount / entry.cap) : 0;

/** Seconds until the stock runs out at the current drain. */
const secondsToEmpty = (entry: UrgencyEntry): number =>
  entry.amount <= 0 ? 0 : entry.amount / -entry.rate;

/**
 * The resource keys of `entries` in urgency order. `entries` arrive in the
 * catalog's display order, which breaks every remaining tie.
 */
export const sortByUrgency = (entries: readonly UrgencyEntry[]): ResourceEnum[] => {
  const tier = (entry: UrgencyEntry): number => {
    if (entry.rate < -URGENCY_RATE_EPSILON) {return 0;}
    if (entry.key === 'food') {return 3;}

    return entry.goalWeight > 0 ? 1 : 2;
  };

  return entries
    .map((entry, index) => ({ entry, index, tier: tier(entry) }))
    .sort((a, b) => {
      if (a.tier !== b.tier) {return a.tier - b.tier;}
      if (a.tier === 0) {
        const byEmpty = secondsToEmpty(a.entry) - secondsToEmpty(b.entry);
        if (byEmpty !== 0) {return byEmpty;}
      }
      if (a.tier === 1) {
        if (a.entry.goalWeight !== b.entry.goalWeight) {return b.entry.goalWeight - a.entry.goalWeight;}
        const byFill = fillFraction(a.entry) - fillFraction(b.entry);
        if (byFill !== 0) {return byFill;}
      }

      return a.index - b.index;
    })
    .map((item) => item.entry.key);
};
