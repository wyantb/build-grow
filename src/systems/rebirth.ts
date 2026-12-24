/**
 * Rebirth: choosing better genes for the population.
 *
 * A rebirth throws the world away and starts a new one, but the people who
 * carry it over are better than the ones before. Each member of the
 * population gets a chance to pass on better genes, and the best result
 * wins: a population of twenty has twenty chances at each stat, and the
 * best of those twenty is what the species ends up with.
 *
 * The roll is a normal distribution over the six core stats. Most people
 * pass on no improvement at all; a few pass on one point, fewer on two, and
 * a handful on three. Only better genes are ever chosen, so a stat never
 * goes down.
 *
 * Mana sensitivity is not a core stat. It is shown, but a rebirth
 * never raises it.
 *
 * Each species rolls independently: the rolls of one race do not help
 * another race. A village with 2 elves and 10 humans gives the elves 2
 * rolls per core stat and the humans 10.
 */

import type { Stats } from '../data/species.js';
import { STAT_NAMES } from '../data/species.js';

/**
 * The stats a rebirth can improve.
 *
 * These are the six core stats. Mana sensitivity is deliberately missing:
 * it is shown to the player, but a rebirth does not touch it.
 */
export const REBIRTH_STATS = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma',
] as const;

export type RebirthStat = typeof REBIRTH_STATS[number];

/**
 * The chance that one person passes on a four point improvement.
 */
export const FOUR_POINT_CHANCE = 0.00001;

/**
 * The chance that one person passes on a three point improvement.
 */
export const THREE_POINT_CHANCE = 0.005;

/**
 * The chance that one person passes on a two point improvement.
 */
export const TWO_POINT_CHANCE = 0.07;

/**
 * The chance that one person passes on a one point improvement.
 */
export const ONE_POINT_CHANCE = 0.175;

/**
 * The largest improvement a single person can pass on.
 */
export const MAX_STAT_INCREASE = 3;

/**
 * The chance that one person passes on no improvement at all.
 *
 * The three chances do not add up to one, so the rest of the people pass
 * on nothing.
 */
export const NO_CHANGE_CHANCE
  = 1 - THREE_POINT_CHANCE - TWO_POINT_CHANCE - ONE_POINT_CHANCE;

/**
 * The improvement one person passes on, from a roll.
 *
 * The roll is one number, read against the chances in order: the rarest
 * improvement first, so the chances do not have to be cumulative.
 */
export const rollStatIncrease = (random: () => number = Math.random): number => {
  const roll = random();

  if (roll < FOUR_POINT_CHANCE) {
    return 4;
  }

  if (roll < THREE_POINT_CHANCE) {
    return 3;
  }

  if (roll < THREE_POINT_CHANCE + TWO_POINT_CHANCE) {
    return 2;
  }

  if (roll < THREE_POINT_CHANCE + TWO_POINT_CHANCE + ONE_POINT_CHANCE) {
    return 1;
  }

  return 0;
};

/**
 * The improvement a population passes on for one stat.
 *
 * Every member of the population gets a roll, and the best roll wins. A
 * population of one is a single roll, so it usually ends up with nothing.
 */
export const getBestStatIncrease = (
  population: number,
  random: () => number = Math.random,
): number => {
  let best = 0;

  for (let i = 0; i < population; i++) {
    const increase = rollStatIncrease(random);

    if (increase > best) {
      best = increase;
    }
  }

  return best;
};

/**
 * The stats a species ends up with after a rebirth.
 *
 * Each core stat is rolled on its own, so the population can pass on a
 * better strength and a better wisdom without either of them costing the
 * other anything. Mana sensitivity is copied across untouched.
 */
export const getRebirthStats = (
  current: Stats,
  population: number,
  random: () => number = Math.random,
): Stats => {
  const next: Stats = { ...current };

  for (const stat of REBIRTH_STATS) {
    next[stat] = current[stat] + getBestStatIncrease(population, random);
  }

  return next;
};

/**
 * The stats each species would have after a rebirth, rolled independently.
 *
 * Each species rolls its own stat increases based on its own population.
 * A species with zero members does not roll and keeps its current stats.
 */
export const getRebirthStatsPerSpecies = (
  speciesStats: Record<string, Stats>,
  speciesCounts: Record<string, number>,
  random: () => number = Math.random,
): Record<string, Stats> => {
  const result: Record<string, Stats> = {};

  for (const [speciesId, stats] of Object.entries(speciesStats)) {
    const count = speciesCounts[speciesId] ?? 0;

    result[speciesId] = count > 0
      ? getRebirthStats(stats, count, random)
      : { ...stats };
  }

  return result;
};

/**
 * The stats a species would have after a rebirth, without changing them.
 *
 * The preview and the rebirth itself must roll the same way, so both use
 * this.
 */
export const getRebirthPreview = (
  current: Stats,
  population: number,
  random: () => number = Math.random,
): Stats => getRebirthStats(current, population, random);

/**
 * Pick a random species weighted by the counts given. The engine passes the
 * loop's starting counts, so the mix the loop began with sets the odds.
 *
 * With weights of 1 elf and 4 humans, the chance of picking the elf is 1 / 5 = 20%.
 * Returns undefined when there is nobody or all counts are zero.
 */
export const pickBirthSpecies = (
  speciesCounts: Record<string, number>,
  random: () => number = Math.random,
): string | undefined => {
  const total = Object.values(speciesCounts).reduce((sum, c) => sum + c, 0);

  if (total <= 0) {
    return undefined;
  }

  const roll = random() * total;
  let cumulative = 0;

  for (const [speciesId, count] of Object.entries(speciesCounts)) {
    cumulative += count;

    if (roll < cumulative) {
      return speciesId;
    }
  }

  // Fall through for floating point edge cases.
  const ids = Object.keys(speciesCounts);

  return ids[ids.length - 1];
};

/**
 * Pick the species of the next birth so the starting mix is preserved.
 *
 * Every species is measured by how many people it has per person it started
 * with, and the next child goes to the species furthest behind. Ties go to
 * the species that started with more people, then to the one earlier in the roster, so the
 * pick never reads a random source. Starting from a population that matches
 * the starting mix, every multiple of it is reached with the mix intact: a
 * 1/3/1 start is 2/6/2 at 10 people and 3/9/3 at 15. Only species that
 * started with people are considered. Returns undefined when none did.
 */
export const pickPreservedBirthSpecies = (
  speciesCounts: Record<string, number>,
  startingCounts: Record<string, number>,
): string | undefined => {
  let best: string | undefined;
  let bestShare = Number.POSITIVE_INFINITY;

  for (const [speciesId, starting] of Object.entries(startingCounts)) {
    if (starting <= 0) {
      continue;
    }

    const share = (speciesCounts[speciesId] ?? 0) / starting;
    const better = share < bestShare
      || (share === bestShare && best !== undefined && starting > (startingCounts[best] ?? 0));

    if (better) {
      best = speciesId;
      bestShare = share;
    }
  }

  return best;
};

/**
 * The stats the player is shown, in the order they are listed.
 *
 * Mana sensitivity is included: it is shown even though a rebirth never
 * raises it.
 */
export const REBIRTH_DISPLAY_STATS = STAT_NAMES;

/**
 * The allocation a time travel starts with when an earlier loop left one:
 * each species keeps the lives it had, capped by how many the pool offers now,
 * and the total never passes `totalLives`. Species are taken in catalog order
 * while places remain. Whatever no longer fits stays unplaced for the player
 * to fill; nothing else is added in its place.
 */
export function prefillComposition(
  remembered: Readonly<Record<string, number>>,
  pool: Readonly<Record<string, number>>,
  totalLives: number,
  speciesOrder: readonly string[],
): Record<string, number> {
  const composition: Record<string, number> = {};
  let remaining = totalLives;

  for (const speciesId of speciesOrder) {
    const lives = Math.min(Math.max(0, remembered[speciesId] ?? 0), pool[speciesId] ?? 0, remaining);

    if (lives <= 0) {continue;}

    composition[speciesId] = lives;
    remaining -= lives;
  }

  return composition;
}
