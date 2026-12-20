import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getShamanBoostState, isDivinerWorkingState } from '../manaSystem.js';
import { TICKS_PER_SECOND } from '../ticks.js';

/**
 * A snapshot of how aether puller combinations fare against the pulsing,
 * decaying world pool, so a change to supply, pull rates or decay shows up as
 * a diff. Neutral (100 aether efficiency) workers and fixed pulse seeds, with
 * the pool allowed to settle first. A single pulse sequence swings the result
 * by several points, so each combo averages a few short runs.
 *
 * Diviners report their uptime (the share of ticks they were working, which
 * needs the instantaneous pool to cover the diviner job's `aetherNeed.need`). Shamans report
 * the mean district boost they gave. Add a combo to `COMBOS` to snapshot it.
 */
const SEEDS = ['aether-1', 'aether-2', 'aether-3'];
const WARM_UP_MINUTES = 3;
const MEASURE_MINUTES = 5;
const TICKS_PER_MINUTE = TICKS_PER_SECOND * 60;

const COMBOS: Record<string, { shaman?: number; diviner?: number }> = {
  '1 diviner': { diviner: 1 },
  '2 diviners': { diviner: 2 },
  '2 shamans, 2 diviners': { shaman: 2, diviner: 2 },
  '1 shaman': { shaman: 1 },
  '2 shamans': { shaman: 2 },
  '3 shamans': { shaman: 3 },
};

const round = (value: number): number => Math.round(value * 100) / 100;

const measure = (workers: { shaman?: number; diviner?: number }) => {
  const ticks = MEASURE_MINUTES * TICKS_PER_MINUTE * SEEDS.length;
  let working = 0;
  let boostSum = 0;

  for (const seed of SEEDS) {
    const world = createTestWorld({ population: 20, workers });

    world.worldManaSeed = seed;
    world.worldMana = 60;

    const engine = new GameEngine(world);

    engine.runTicks(WARM_UP_MINUTES * TICKS_PER_MINUTE);

    for (let i = 0; i < MEASURE_MINUTES * TICKS_PER_MINUTE; i++) {
      engine.runTicks(1);
      const state = engine.getState();

      if (isDivinerWorkingState(state)) {working++;}
      boostSum += getShamanBoostState(state);
    }
  }

  return {
    ...(workers.diviner ? { diviner_uptime_pct: round(working / ticks * 100) } : {}),
    ...(workers.shaman ? { shaman_mean_boost: round(boostSum / ticks) } : {}),
  };
};

describe('aether puller uptime', () => {
  it('snapshots the uptime and boost of each puller combination', () => {
    expect.assertions(1);
    const results = Object.fromEntries(
      Object.entries(COMBOS).map(([name, workers]) => [name, measure(workers)]),
    );

    expect(results).toMatchSnapshot();
  }, 30_000);
});
