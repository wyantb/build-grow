import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { GOAL_WEIGHTS, sortByUrgency } from '../resourceUrgency.js';
import type { UrgencyEntry } from '../resourceUrgency.js';
import { MONUMENTS } from '../../data/monuments.js';
import { createTestWorld } from './testWorld.js';

const entry = (key: UrgencyEntry['key'], overrides: Partial<UrgencyEntry> = {}): UrgencyEntry => ({
  key, rate: 1, amount: 10, goalWeight: 0, ...overrides,
});

describe('sortByUrgency', () => {
  it('puts draining resources first, nearest to empty leading', () => {
    expect.assertions(1);
    const order = sortByUrgency([
      entry('wood'),
      entry('stone', { rate: -1, amount: 100 }),
      entry('clay', { rate: -1, amount: 5 }),
    ]);

    expect(order).toEqual(['clay', 'stone', 'wood']);
  });

  it('ranks goal-relevant resources before the rest, heavier goals and emptier storage first', () => {
    expect.assertions(1);
    const order = sortByUrgency([
      entry('wood'),
      entry('stone', { goalWeight: GOAL_WEIGHTS.monument, amount: 90, cap: 100 }),
      entry('clay', { goalWeight: GOAL_WEIGHTS.monument, amount: 10, cap: 100 }),
      entry('research', { goalWeight: GOAL_WEIGHTS.research }),
    ]);

    expect(order).toEqual(['research', 'clay', 'stone', 'wood']);
  });

  it('puts food last, unless it is draining', () => {
    expect.assertions(2);
    const steady = sortByUrgency([entry('food', { goalWeight: 9 }), entry('wood'), entry('stone')]);
    const starving = sortByUrgency([entry('wood'), entry('food', { rate: -1 })]);

    expect(steady).toEqual(['wood', 'stone', 'food']);
    expect(starving).toEqual(['food', 'wood']);
  });

  it('keeps the catalog order among equals', () => {
    expect.assertions(1);

    expect(sortByUrgency([entry('wood'), entry('stone'), entry('clay')])).toEqual(['wood', 'stone', 'clay']);
  });
});

describe('GameEngine goal weights', () => {
  it('names the bill of a monument whose build is on', () => {
    expect.assertions(2);
    const monument = MONUMENTS[0]!;
    const engine = new GameEngine(createTestWorld({}));
    const billKey = Object.keys(engine.getMonumentStepCost(monument.id))[0]! as keyof ReturnType<typeof engine.getResourceGoalWeights>;
    expect(engine.getResourceGoalWeights()[billKey] ?? 0).toBeLessThan(GOAL_WEIGHTS.monument);
    engine.getState().monuments[monument.id] = { completed: 0, progress: 0, building: true };

    expect(engine.getResourceGoalWeights()[billKey]).toBeGreaterThanOrEqual(GOAL_WEIGHTS.monument);
  });

  it('puts a draining resource ahead of goal resources in the grid order', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({ population: 5, workers: { farmer: 0 }, resources: { food: 50 } }));
    const order = engine.getResourceUrgencyOrder(['wood', 'food', 'stone']);

    expect(order[0]).toBe('food');
  });
});
