import type { Resource } from '../types/worldState.js';

/**
 * How many seconds to accumulate a cost at current income rates,
 * ignoring what the player already has.
 *
 * When multiple resources are needed, the slowest one decides.
 * Returns `undefined` when the cost has no resources (nothing to accumulate).
 * Returns `Infinity` when a needed resource is not being produced.
 */
export function timeToIncome(
  cost: Partial<Resource>,
  rates: Resource,
): number | undefined {
  let maxTime = 0;
  let hasCost = false;

  for (const key of Object.keys(cost) as Array<keyof Resource>) {
    const needed = cost[key] ?? 0;
    if (needed <= 0) {continue;}

    hasCost = true;

    const rate = rates[key];
    const time = rate > 0 ? needed / rate : Infinity;
    if (time > maxTime) {
      maxTime = time;
    }
  }

  return hasCost ? maxTime : undefined;
}

/**
 * How many seconds until the player can afford a cost,
 * taking current resources into account.
 *
 * Returns `undefined` when already affordable (no deficit on any resource).
 * Returns `Infinity` when a needed resource is not being produced and the
 * player doesn't have enough in stock.
 */
export function timeToAvailable(
  cost: Partial<Resource>,
  rates: Resource,
  resources: Resource,
): number | undefined {
  let maxTime = 0;
  let hasDeficit = false;

  for (const key of Object.keys(cost) as Array<keyof Resource>) {
    const needed = cost[key] ?? 0;
    if (needed <= 0) {continue;}

    const have = resources[key];
    if (have >= needed) {continue;}

    hasDeficit = true;

    const deficit = needed - have;
    const rate = rates[key];
    const time = rate > 0 ? deficit / rate : Infinity;
    if (time > maxTime) {
      maxTime = time;
    }
  }

  return hasDeficit ? maxTime : undefined;
}
/**
 * The missing resource that blocks a cost the hardest: one with a zero or
 * negative rate (it will never arrive; the most negative rate wins, then the
 * largest deficit), otherwise the one that takes longest to produce.
 *
 * Returns `undefined` when fewer than two resources are missing, since a
 * lone missing resource needs no flag to stand out.
 */
export function biggestBlocker(
  cost: Partial<Resource>,
  rates: Resource,
  resources: Resource,
): keyof Resource | undefined {
  let worst: keyof Resource | undefined;
  let worstRate = 0;
  let worstDeficit = 0;
  let worstTime = 0;
  let missing = 0;

  for (const key of Object.keys(cost) as Array<keyof Resource>) {
    const deficit = (cost[key] ?? 0) - resources[key];
    if (deficit <= 0) {continue;}

    missing++;
    const rate = rates[key];
    const time = rate > 0 ? deficit / rate : Infinity;
    const beats = worst === undefined
      || (time === Infinity && worstTime === Infinity
        ? (rate < worstRate || (rate === worstRate && deficit > worstDeficit))
        : time > worstTime);
    if (beats) {
      worst = key;
      worstRate = rate;
      worstDeficit = deficit;
      worstTime = time;
    }
  }

  return missing >= 2 ? worst : undefined;
}

/**
 * How many seconds to fill a capped resource's storage at the current
 * positive rate.
 *
 * Returns `undefined` when rate is zero (no change) or storage is already
 * full/overfull. Returns `Infinity` when rate is negative (storage draining).
 */
export function timeToFull(
  amount: number,
  maxStorage: number,
  rate: number,
): number | undefined {
  const remaining = maxStorage - amount;
  if (remaining <= 0) {return undefined;}
  if (rate <= 0) {return Infinity;}

  return remaining / rate;
}

/**
 * How many seconds until a draining resource runs out at the current
 * negative rate.
 *
 * Returns `undefined` when the resource is not draining (rate is zero or
 * positive) or is already at or below zero, so there is nothing left to
 * count down.
 */
export function timeToEmpty(
  amount: number,
  rate: number,
): number | undefined {
  if (rate >= 0) {return undefined;}
  if (amount <= 0) {return undefined;}

  return amount / -rate;
}

/**
 * Format a duration in seconds for display.
 *
 * <= 0: "now"
 * Infinity: "never"
 * <60s: whole seconds, rounded up
 * 60s–3600s: X.Y minutes
 * 3600s–86400s: X.Y hours
 * >86400s: "24+ h"
 */
export function formatTime(seconds: number): string {
  if (seconds === Infinity) {return 'never';}
  if (seconds <= 0) {return 'now';}
  if (seconds < 60) {return `${Math.ceil(seconds)}s`;}
  if (seconds < 3600) {return `${(seconds / 60).toFixed(1)} min`;}
  if (seconds <= 86400) {return `${(seconds / 3600).toFixed(1)} h`;}

  return '24+ h';
}
