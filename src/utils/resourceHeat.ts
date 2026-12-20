import type { GridScheme } from '../data/settings.js';
import { timeToEmpty, timeToFull } from './formatTimeToAfford.js';

/**
 * The heatmap color of a resource grid cell, as a translucent CSS color so it
 * reads on both themes. `undefined` is the neutral cell, which takes the
 * panel's own background.
 *
 * - `rate`: red for a draining resource, green for a growing one, stronger
 *   the larger the rate's magnitude (on a log scale).
 * - `fill`: red for an empty storage through green when it fills, blue once
 *   it is at the cap. Uncapped resources are neutral.
 * - `time`: red when a draining resource is near empty, blue when a growing
 *   one is near its cap, stronger the sooner. Anything else is neutral.
 */

const RED = 0;
const GREEN = 120;
const BLUE = 210;

/** A rate magnitude below this (per second) is a flat rate. */
const FLAT_RATE = 1e-9;

/** The rate magnitudes (log10 per second) that map to the weakest and the strongest tint. */
const RATE_LOG_FLOOR = -2;
const RATE_LOG_SPAN = 4;

/** The time horizons (log10 seconds) of the time scheme: strongest at the near end, faded out at the far end. */
const TIME_LOG_NEAR = 1;
const TIME_LOG_SPAN = 3;

const MIN_ALPHA = 0.16;
const MAX_ALPHA = 0.7;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const tint = (hue: number, strength: number): string =>
  `hsla(${Math.round(hue)}, 70%, 45%, ${(MIN_ALPHA + (MAX_ALPHA - MIN_ALPHA) * clamp01(strength)).toFixed(2)})`;

export interface HeatInput {
  /** Net change per second. */
  rate: number;
  amount: number;
  /** The storage cap; omitted for an uncapped resource. */
  cap?: number | undefined;
}

export const getHeatColor = (scheme: GridScheme, input: HeatInput): string | undefined => {
  const { rate, amount, cap } = input;

  if (scheme === 'rate') {
    if (Math.abs(rate) < FLAT_RATE) {return undefined;}

    return tint(rate < 0 ? RED : GREEN, (Math.log10(Math.abs(rate)) - RATE_LOG_FLOOR) / RATE_LOG_SPAN);
  }

  if (cap === undefined || cap <= 0) {return undefined;}

  if (scheme === 'fill') {
    const fill = clamp01(amount / cap);

    return fill >= 1 ? tint(BLUE, 1) : tint(RED + (GREEN - RED) * fill, 0.6);
  }

  const toEmpty = timeToEmpty(amount, rate);
  const toFull = rate > 0 ? timeToFull(amount, cap, rate) : undefined;
  const seconds = toEmpty ?? toFull;

  if (seconds === undefined) {
    return amount >= cap ? tint(BLUE, 1) : undefined;
  }

  const strength = 1 - (Math.log10(Math.max(seconds, 1)) - TIME_LOG_NEAR) / TIME_LOG_SPAN;

  return tint(toEmpty !== undefined ? RED : BLUE, strength);
};
