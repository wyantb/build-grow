import { mersenne } from 'pure-rand/generator/mersenne';
import { uniformInt } from 'pure-rand/distribution/uniformInt';

/**
 * Seeded randomness for the births, on a Mersenne Twister from `pure-rand`.
 *
 * The seed is a readable string of `SEED_LENGTH` lowercase alphanumerics kept
 * in world state (`rebirthSpeciesSeed`). Every draw reads the seed, makes a
 * generator from it, takes its value, then writes a fresh seed back, so the
 * same seed and the same sequence of draws always give the same results, and
 * the seed alone is enough to resume a world mid-sequence.
 */

const ALPHANUMERIC = 'abcdefghijklmnopqrstuvwxyz0123456789';
export const SEED_LENGTH = 12;

/** FNV-1a 32-bit hash of the seed text. */
export const seedToNumber = (seed: string): number => {
  let hash = 0x811c9dc5;

  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return hash >>> 0;
};

export class GameRandom {
  private rng;

  constructor(seed: string) {
    this.rng = mersenne(seedToNumber(seed));
  }

  int(min: number, max: number): number {
    return uniformInt(this.rng, min, max);
  }

  /** A float in [0, 1). */
  float(): number {
    return this.int(0, 0xFFFFFF) / 0x1000000;
  }

  string(length = SEED_LENGTH): string {
    return Array.from(
      { length },
      () => ALPHANUMERIC[this.int(0, ALPHANUMERIC.length - 1)],
    ).join('');
  }
}

/** A fresh, unpredictable seed for a brand-new world. */
export const createRandomSeed = (): string => {
  return Array.from(
    { length: SEED_LENGTH },
    () => ALPHANUMERIC[Math.floor(Math.random() * ALPHANUMERIC.length)],
  ).join('');
};

/** True when the text is a well-formed seed. */
export const isValidSeed = (seed: unknown): seed is string =>
  typeof seed === 'string' && seed.length === SEED_LENGTH && /^[a-z0-9]+$/.test(seed);

/** The world-state fields that hold a seed. */
export type SeedKey = 'rebirthSpeciesSeed' | 'discoverySeed' | 'worldManaSeed';

/**
 * A `() => number` that draws from the seed `holder[key]`, advancing the seed
 * on every call. The holder is read each call, so a world replaced by a load
 * is followed.
 */
export const createSeededSource = (
  getHolder: () => Record<SeedKey, string>,
  key: SeedKey,
): (() => number) => () => {
  const holder = getHolder();
  const random = new GameRandom(holder[key]);
  const value = random.float();

  holder[key] = random.string();

  return value;
};
