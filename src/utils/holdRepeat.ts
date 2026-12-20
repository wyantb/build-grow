/**
 * Press-and-hold repetition for a stepper button.
 *
 * Holding the button for `HOLD_DELAY_MS` starts a repeating step every
 * `HOLD_INTERVAL_MS`; once it has been held `HOLD_ACCELERATE_MS`, each step
 * moves `HOLD_ACCELERATED_STEP` at once. The delay is the long-press
 * convention of mobile platforms (about half a second), so a plain tap never
 * repeats. A tap is left to the button's own click.
 */
export const HOLD_DELAY_MS = 500;
export const HOLD_INTERVAL_MS = 100;
export const HOLD_ACCELERATE_MS = 2000;
export const HOLD_ACCELERATED_STEP = 5;

export interface HoldRepeater {
  /** Begin timing a press. */
  start: () => void;
  /** End the press (release, leave or cancel). */
  stop: () => void;
  /** True when the press that just ended repeated, so its click must be ignored. Reading it clears it. */
  consumeRepeated: () => boolean;
}

/**
 * `step(size)` runs per repeat and returns whether another is possible; the
 * repeat stops when it returns false. `now` and the timers are injectable so
 * a test can drive the clock.
 */
export const createHoldRepeater = (
  step: (size: number) => boolean,
  timers: {
    setTimeout: (fn: () => void, ms: number) => unknown;
    clearTimeout: (handle: unknown) => void;
    now: () => number;
  } = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as number), now: () => Date.now() },
): HoldRepeater => {
  let handle: unknown = null;
  let heldSince = 0;
  let repeated = false;

  const stop = (): void => {
    if (handle !== null) {timers.clearTimeout(handle);}
    handle = null;
  };

  const tick = (): void => {
    const accelerated = timers.now() - heldSince >= HOLD_ACCELERATE_MS;
    repeated = true;
    if (!step(accelerated ? HOLD_ACCELERATED_STEP : 1)) {
      handle = null;

      return;
    }
    handle = timers.setTimeout(tick, HOLD_INTERVAL_MS);
  };

  return {
    start: () => {
      stop();
      repeated = false;
      heldSince = timers.now();
      // The hold clock counts from the press, so the acceleration lands at
      // HOLD_ACCELERATE_MS held, not that long after the first repeat.
      handle = timers.setTimeout(tick, HOLD_DELAY_MS);
    },
    stop,
    consumeRepeated: () => {
      const was = repeated;
      repeated = false;

      return was;
    },
  };
};
