import { describe, expect, it } from 'vitest';
import { getMaintainedTrades } from '../market.js';

describe('getMaintainedTrades', () => {
  it('is zero with no orders', () => {
    expect.assertions(1);
    expect(getMaintainedTrades({ buys: {}, sells: {} })).toBe(0);
  });

  it('sums buys and sells across resources', () => {
    expect.assertions(1);
    expect(getMaintainedTrades({ buys: { wood: 2, stone: 1 }, sells: { food: 3 } })).toBe(6);
  });
});
