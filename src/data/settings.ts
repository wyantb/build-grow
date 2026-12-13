/**
 * Bounds and defaults for the world-bound settings (`WorldState.settings`).
 */

export const DEFAULT_TOOLTIP_DELAY = 250;
export const MIN_TOOLTIP_DELAY = 0;
export const MAX_TOOLTIP_DELAY = 2000;

/** Round a tooltip delay in milliseconds into the allowed range. */
export const clampTooltipDelay = (value: number): number => {
  if (!Number.isFinite(value)) {
    return DEFAULT_TOOLTIP_DELAY;
  }

  return Math.min(MAX_TOOLTIP_DELAY, Math.max(MIN_TOOLTIP_DELAY, Math.round(value)));
};
