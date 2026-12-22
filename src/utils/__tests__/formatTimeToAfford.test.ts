import { describe, expect, it } from 'vitest';
import { timeToEmpty, timeToFull, biggestBlocker, timeToIncome, timeToAvailable, formatTime } from '../formatTimeToAfford.js';
import type { Resource } from '../../types/worldState.js';
import { EMPTY_RESOURCE_BASE, fillResource } from '../../data/resources.js';

const zeroRates = EMPTY_RESOURCE_BASE;

const res = (partial: Partial<Resource>): Resource => fillResource(partial);

describe('timeToFull', () => {
  it('returns undefined when storage is already full', () => {
    expect.assertions(1);
    expect(timeToFull(500, 500, 25)).toBeUndefined();
  });

  it('returns undefined when storage is overfull', () => {
    expect.assertions(1);
    expect(timeToFull(600, 500, 25)).toBeUndefined();
  });

  it('returns undefined when rate is zero', () => {
    expect.assertions(1);
    expect(timeToFull(200, 500, 0)).toBe(Infinity);
  });

  it('returns Infinity when rate is negative', () => {
    expect.assertions(1);
    expect(timeToFull(200, 500, -5)).toBe(Infinity);
  });

  it('calculates correct time at positive rate', () => {
    expect.assertions(1);
    // 200/500 at 25/s → 300 remaining / 25 = 12s
    expect(timeToFull(200, 500, 25)).toBe(12);
  });

  it('handles fractional time', () => {
    expect.assertions(1);
    // 490/500 at 3/s → 10/3 ≈ 3.333
    expect(timeToFull(490, 500, 3)).toBeCloseTo(10 / 3, 5);
  });

  it('handles large storage gaps', () => {
    expect.assertions(1);
    // 0/10000 at 5/s → 2000s
    expect(timeToFull(0, 10000, 5)).toBe(2000);
  });
});

describe('timeToEmpty', () => {
  it('divides the amount by the drain rate', () => {
    expect.assertions(1);
    expect(timeToEmpty(100, -5)).toBe(20);
  });

  it('returns undefined when the rate is not negative', () => {
    expect.assertions(2);
    expect(timeToEmpty(100, 0)).toBeUndefined();
    expect(timeToEmpty(100, 5)).toBeUndefined();
  });

  it('returns undefined when the amount is at or below zero', () => {
    expect.assertions(2);
    expect(timeToEmpty(0, -5)).toBeUndefined();
    expect(timeToEmpty(-20, -5)).toBeUndefined();
  });
});

describe('timeToIncome', () => {
  it('returns undefined when the cost is zero', () => {
    expect.assertions(1);
    expect(timeToIncome(res({}), zeroRates)).toBeUndefined();
  });

  it('returns total cost divided by rate for a single resource', () => {
    expect.assertions(1);
    const cost: Resource = res({ wood: 100 });
    const rates: Resource = res({ wood: 5 });

    expect(timeToIncome(cost, rates)).toBe(20);
  });

  it('returns the slowest resource when multiple are needed', () => {
    expect.assertions(1);
    // wood: 100 / 10 = 10s, stone: 200 / 5 = 40s → slowest = 40s
    const cost: Resource = res({ wood: 100, stone: 200 });
    const rates: Resource = res({ wood: 10, stone: 5 });

    expect(timeToIncome(cost, rates)).toBe(40);
  });

  it('returns Infinity when a needed resource is not produced', () => {
    expect.assertions(1);
    const cost: Resource = res({ wood: 100, stone: 50 });
    const rates: Resource = res({ wood: 10 });

    expect(timeToIncome(cost, rates)).toBe(Infinity);
  });

  it('ignores player resources (income-only calculation)', () => {
    expect.assertions(1);
    const cost: Resource = res({ wood: 100 });
    const rates: Resource = res({ wood: 5 });

    // Even though player has 100 wood, income calculation ignores it.
    expect(timeToIncome(cost, rates)).toBe(20);
  });
});

describe('timeToAvailable', () => {
  it('returns undefined when the player already has enough', () => {
    expect.assertions(1);
    const cost: Resource = res({ wood: 50 });
    const resources: Resource = res({ wood: 100 });

    expect(timeToAvailable(cost, zeroRates, resources)).toBeUndefined();
  });

  it('returns deficit divided by rate for a single resource', () => {
    expect.assertions(1);
    const cost: Resource = res({ wood: 100 });
    const resources: Resource = res({ wood: 40 });
    const rates: Resource = res({ wood: 5 });

    expect(timeToAvailable(cost, rates, resources)).toBe(12); // deficit 60 / 5
  });

  it('returns Infinity when deficit exists and rate is zero', () => {
    expect.assertions(1);
    const cost: Resource = res({ wood: 100 });
    const resources: Resource = res({ wood: 40 });

    expect(timeToAvailable(cost, zeroRates, resources)).toBe(Infinity);
  });

  it('skips resources already in stock and returns slowest deficit', () => {
    expect.assertions(1);
    // Need 100 wood (have 100 → skip), need 200 stone (have 50, deficit 150, rate 5 → 30s)
    const cost: Resource = res({ wood: 100, stone: 200 });
    const resources: Resource = res({ wood: 100, stone: 50 });
    const rates: Resource = res({ stone: 5 });

    expect(timeToAvailable(cost, rates, resources)).toBe(30);
  });
});

describe('formatTime', () => {
  it('says "now" for zero or negative', () => {
    expect.assertions(2);
    expect(formatTime(0)).toBe('now');
    expect(formatTime(-5)).toBe('now');
  });

  it('says "never" for Infinity', () => {
    expect.assertions(1);
    expect(formatTime(Infinity)).toBe('never');
  });

  it('rounds up whole seconds below 60', () => {
    expect.assertions(3);
    expect(formatTime(1)).toBe('1s');
    expect(formatTime(5.1)).toBe('6s');
    expect(formatTime(59)).toBe('59s');
  });

  it('shows minutes with one decimal for 60–3600s', () => {
    expect.assertions(3);
    expect(formatTime(60)).toBe('1.0 min');
    expect(formatTime(90)).toBe('1.5 min');
    expect(formatTime(3599)).toBe('60.0 min');
  });

  it('shows hours with one decimal for 3600–86400s', () => {
    expect.assertions(3);
    expect(formatTime(3600)).toBe('1.0 h');
    expect(formatTime(8640)).toBe('2.4 h');
    expect(formatTime(86400)).toBe('24.0 h');
  });

  it('caps at 24+ h above 86400s', () => {
    expect.assertions(1);
    expect(formatTime(86401)).toBe('24+ h');
  });
});

describe('biggestBlocker', () => {
  it('picks the resource that takes longest to produce', () => {
    expect.assertions(1);
    const cost = res({ wood: 100, stone: 100 });
    expect(biggestBlocker(cost, res({ wood: 10, stone: 1 }), res({}))).toBe('stone');
  });

  it('prefers a non-positive rate, most negative first', () => {
    expect.assertions(2);
    const cost = res({ wood: 100, stone: 100, food: 100 });
    expect(biggestBlocker(cost, res({ wood: 0.001, stone: 0, food: 5 }), res({}))).toBe('stone');
    expect(biggestBlocker(cost, res({ wood: 0.001, stone: 0, food: -2 }), res({}))).toBe('food');
  });

  it('measures the deficit, not the full cost', () => {
    expect.assertions(1);
    const cost = res({ wood: 100, stone: 100, food: 100 });
    const rates = res({ wood: 1, stone: 1, food: 1 });
    expect(biggestBlocker(cost, rates, res({ wood: 100, stone: 50, food: 99 }))).toBe('stone');
  });

  it('returns undefined when fewer than two resources are missing', () => {
    expect.assertions(2);
    const cost = res({ wood: 100, stone: 100 });
    expect(biggestBlocker(cost, zeroRates, res({ wood: 100 }))).toBeUndefined();
    expect(biggestBlocker(cost, zeroRates, res({ wood: 100, stone: 100 }))).toBeUndefined();
  });
});
