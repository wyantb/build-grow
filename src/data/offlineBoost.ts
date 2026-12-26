/**
 * Offline time boost: banked real time the player spends to run the game
 * faster or to jump it forward. Every spend converts at a rate below 1, so the
 * game time gained is the bank spent times the rate.
 */

const MINUTE_MS = 60_000;

/** The most boost the bank holds. */
export const MAX_OFFLINE_BANK_MS = 48 * 60 * MINUTE_MS;

/**
 * The longest gap a running game catches up by processing ticks straight
 * away; time lost beyond it goes to the bank instead.
 */
export const CATCHUP_MAX_MS = 2.5 * MINUTE_MS;

/** Running faster: `speed` ticks per interval, paid from the bank at `rate`. */
export const BOOST_SPEEDS: readonly { speed: number; rate: number }[] = [
  { speed: 2, rate: 0.85 },
  { speed: 3, rate: 0.7 },
];

/** Jumping ahead: `minutes` of game time at once, paid from the bank at `rate`. */
export const BOOST_JUMPS: readonly { minutes: number; rate: number }[] = [
  { minutes: 2.5, rate: 0.6 },
  { minutes: 5, rate: 0.6 },
  { minutes: 10, rate: 0.55 },
];

/** The bank a jump of `minutes` game minutes costs, in milliseconds. */
export const getJumpCostMs = (minutes: number, rate: number): number => minutes * MINUTE_MS / rate;
