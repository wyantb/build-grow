import type { ColorPalette, GridScheme } from '../data/settings.js';
import { timeToEmpty, timeToFull } from './formatTimeToAfford.js';

/**
 * The heatmap color of a resource grid cell, as a translucent CSS color so it
 * reads on both themes. `undefined` is the neutral cell, which takes the
 * panel's own background.
 *
 * The hues come from the color palette: red/green/blue by default, and
 * orange/blue/violet for the colorblind-safe palette.
 *
 * - `rate`: red for a draining resource, green for a growing one, stronger
 *   the larger the rate's magnitude (on a log scale).
 * - `fill`: red for an empty storage through green when it fills, blue once
 *   it is at the cap. Uncapped resources are neutral.
 * - `time`: red when a draining resource is near empty, blue when a growing
 *   one is near its cap, stronger the sooner. Anything else is neutral.
 */

interface HeatHues {
  /** A draining or empty resource. */
  negative: number;
  /** A growing or filling resource. */
  positive: number;
  /** A resource at its cap. */
  cap: number;
  /** How far the hue travels from empty to full in the fill scheme; the colorblind path avoids passing through green. */
  fillSpan: number;
}

const HUES: Record<ColorPalette, HeatHues> = {
  standard: { negative: 0, positive: 120, cap: 210, fillSpan: 120 },
  colorblind: { negative: 30, positive: 210, cap: 280, fillSpan: -180 },
};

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
  `hsla(${((Math.round(hue) % 360) + 360) % 360}, 70%, 45%, ${(MIN_ALPHA + (MAX_ALPHA - MIN_ALPHA) * clamp01(strength)).toFixed(2)})`;

export interface HeatInput {
  /** Net change per second. */
  rate: number;
  amount: number;
  /** The storage cap; omitted for an uncapped resource. */
  cap?: number | undefined;
}

export const getHeatColor = (scheme: GridScheme, input: HeatInput, palette: ColorPalette = 'standard'): string | undefined => {
  const { rate, amount, cap } = input;
  const hues = HUES[palette];

  if (scheme === 'rate') {
    if (Math.abs(rate) < FLAT_RATE) {return undefined;}

    return tint(rate < 0 ? hues.negative : hues.positive, (Math.log10(Math.abs(rate)) - RATE_LOG_FLOOR) / RATE_LOG_SPAN);
  }

  if (cap === undefined || cap <= 0) {return undefined;}

  if (scheme === 'fill') {
    const fill = clamp01(amount / cap);

    return fill >= 1 ? tint(hues.cap, 1) : tint(hues.negative + hues.fillSpan * fill, 0.6);
  }

  const toEmpty = timeToEmpty(amount, rate);
  const toFull = rate > 0 ? timeToFull(amount, cap, rate) : undefined;
  const seconds = toEmpty ?? toFull;

  if (seconds === undefined) {
    return amount >= cap ? tint(hues.cap, 1) : undefined;
  }

  const strength = 1 - (Math.log10(Math.max(seconds, 1)) - TIME_LOG_NEAR) / TIME_LOG_SPAN;

  return tint(toEmpty !== undefined ? hues.negative : hues.cap, strength);
};
