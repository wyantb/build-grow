import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import { GameRandom, createRandomSeed, createSeededSource, isValidSeed, SEED_LENGTH } from '../seededRandom.js';
import { createTestWorld } from './testWorld.js';

describe('seeded random', () => {
  it('makes readable seeds of the right shape', () => {
    expect.assertions(3);
    const seed = createRandomSeed();

    expect(seed).toHaveLength(SEED_LENGTH);
    expect(isValidSeed(seed)).toBe(true);
    expect(isValidSeed('NOT A SEED')).toBe(false);
  });

  it('gives the same sequence for the same seed', () => {
    expect.assertions(1);
    const a = new GameRandom('k3x9m2q7w4zb');
    const b = new GameRandom('k3x9m2q7w4zb');

    expect([a.float(), a.float(), a.string()]).toEqual([b.float(), b.float(), b.string()]);
  });

  it('keeps floats in [0, 1)', () => {
    expect.assertions(400);
    const random = new GameRandom('k3x9m2q7w4zb');

    for (let i = 0; i < 200; i++) {
      const value = random.float();

      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('advances the seed on every draw, and the same start replays the same draws', () => {
    expect.assertions(3);
    const run = (): { values: number[]; seed: string } => {
      const holder = { rebirthSpeciesSeed: 'k3x9m2q7w4zb', discoverySeed: 'a1b2c3d4e5f6', worldManaSeed: 'm4n5a6s7e8d9' };
      const draw = createSeededSource(() => holder, 'rebirthSpeciesSeed');
      const values = [draw(), draw(), draw()];

      return { values, seed: holder.rebirthSpeciesSeed };
    };

    const first = run();

    expect(first.seed).not.toBe('k3x9m2q7w4zb');
    expect(isValidSeed(first.seed)).toBe(true);
    expect(run()).toEqual(first);
  });

  it('fixes when and what species are born for a given seed', () => {
    expect.assertions(3);
    const born = (seed: string): { species: Record<string, number>; seed: string } => {
      const world = createTestWorld({ population: 10, maxPopulation: 80 });
      world.species = {
        human: { ...world.species['human']!, count: 5 },
        elf: { ...world.species['human']!, count: 5 },
      };
      world.rebirthSpeciesSeed = seed;
      const engine = new GameEngine(world, undefined, { seededRolls: true });

      engine.runTicks(25 * 40);

      const state = engine.getState();

      return {
        species: Object.fromEntries(Object.entries(state.species).map(([id, entry]) => [id, entry.count])),
        seed: state.rebirthSpeciesSeed,
      };
    };

    const first = born('k3x9m2q7w4zb');
    const total = Object.values(first.species).reduce((sum, count) => sum + count, 0);

    expect(total).toBeGreaterThan(10);
    expect(born('k3x9m2q7w4zb')).toEqual(first);
    expect(born('a1b2c3d4e5f6')).not.toEqual(first);
  });

  it('starts every new world with a seed', () => {
    expect.assertions(1);
    expect(isValidSeed(createInitialState().rebirthSpeciesSeed)).toBe(true);
  });
});

describe('worker assignment across species', () => {
  it('fills a job from several species when one cannot cover the request', () => {
    expect.assertions(1);
    const world = createTestWorld({ population: 10, maxPopulation: 10, buildings: ['quarry', 'quarry', 'quarry', 'quarry'] });
    world.species = {
      human: { ...world.species['human']!, count: 9 },
      elf: { ...world.species['human']!, count: 1 },
    };
    const engine = new GameEngine(world);

    engine.assignWorkers('quarrier', 4);

    expect(engine.getState().jobs['quarrier']!.workers).toBe(4);
  });
});
