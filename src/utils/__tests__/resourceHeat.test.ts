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

describe('getHeatColor palettes', () => {
  it('colorblind palette uses different hues than green/red for rate', () => {
    expect.assertions(3);
    const drain = hue(getHeatColor('rate', { rate: -2, amount: 5 }, 'colorblind'));
    const grow = hue(getHeatColor('rate', { rate: 2, amount: 5 }, 'colorblind'));

    expect(drain).not.toBe(hue(getHeatColor('rate', { rate: -2, amount: 5 })));
    expect(grow).not.toBe(hue(getHeatColor('rate', { rate: 2, amount: 5 })));
    expect(drain).not.toBe(grow);
  });

  it('colorblind fill never passes through green between empty and full', () => {
    expect.assertions(1);
    const hues = [0, 0.25, 0.5, 0.75, 0.99].map((f) => hue(getHeatColor('fill', { rate: 1, amount: f * 100, cap: 100 }, 'colorblind')));

    expect(hues.some((h) => h > 60 && h < 180)).toBe(false);
  });
});
