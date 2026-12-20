import { describe, expect, it } from 'vitest';
import { getHeatColor } from '../resourceHeat.js';
import { GRID_SCHEMES, nextGridScheme, type GridScheme } from '../../data/settings.js';

const hue = (color: string | undefined): number => Number(/hsla\((\d+)/.exec(color ?? '')?.[1]);

describe('getHeatColor', () => {
  it('rate: red when draining, green when growing, neutral when flat', () => {
    expect.assertions(3);

    expect(hue(getHeatColor('rate', { rate: -2, amount: 5 }))).toBeLessThan(hue(getHeatColor('rate', { rate: 2, amount: 5 })));
    expect(hue(getHeatColor('rate', { rate: -2, amount: 5 }))).toBe(0);
    expect(getHeatColor('rate', { rate: 0, amount: 5 })).toBeUndefined();
  });

  it('fill: neutral without a cap, greener as storage fills, blue at the cap', () => {
    expect.assertions(3);

    expect(getHeatColor('fill', { rate: 1, amount: 5 })).toBeUndefined();
    expect(hue(getHeatColor('fill', { rate: 1, amount: 20, cap: 100 }))).toBeLessThan(hue(getHeatColor('fill', { rate: 1, amount: 80, cap: 100 })));
    expect(hue(getHeatColor('fill', { rate: 1, amount: 100, cap: 100 }))).toBeGreaterThan(120);
  });

  it('time: red for a near-empty drain, blue for a near-full fill, neutral for flat stock', () => {
    expect.assertions(3);

    expect(hue(getHeatColor('time', { rate: -1, amount: 5, cap: 100 }))).toBe(0);
    expect(hue(getHeatColor('time', { rate: 1, amount: 95, cap: 100 }))).toBeGreaterThan(120);
    expect(getHeatColor('time', { rate: 0, amount: 50, cap: 100 })).toBeUndefined();
  });
});

describe('nextGridScheme', () => {
  it('cycles through every scheme and wraps', () => {
    expect.assertions(1);
    const seen: GridScheme[] = [GRID_SCHEMES[0]];
    for (let i = 0; i < GRID_SCHEMES.length; i++) {
      seen.push(nextGridScheme(seen[seen.length - 1]!));
    }

    expect(seen.at(-1)).toBe(GRID_SCHEMES[0]);
  });
});
