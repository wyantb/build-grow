import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, getBuildingScaledCost } from '../../data/buildings.js';
import { RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';

/**
 * A review aid, not a correctness test: a one-stop table (one row per building, aligned columns) of each building's
 * "effective influence cost" when building its Nth copy. Effective influence
 * cost is the sum over the cost's resources of amount * baseFactor.
 *
 * Costs come from the game's own `getBuildingScaledCost`, so the Nth copy is
 * priced with `count = N - 1` existing copies. Techs are not researched, so
 * tech-gated `costUpgrades` are not included. Buildings with a steeper
 * `scaleFactor` override (the booster buildings) stop at 10 copies.
 *
 * When a cost or baseFactor changes on purpose, update the snapshot
 * (`npx vitest run -u buildingInfluenceCost`) and review the diff.
 */

const COPIES = [1, 3, 5, 10, 15, 25, 50];

const influenceCost = (cost: Partial<Record<string, number>>): number =>
  Object.entries(cost).reduce(
    (sum, [key, amount]) => sum + (amount ?? 0) * (RESOURCES[key as ResourceEnum]?.baseFactor ?? 0),
    0,
  );

describe('building effective influence cost snapshot', () => {
  it('lists each building\'s effective influence cost at the Nth copy', () => {
    expect.assertions(1);
    // One row per building, in BUILDING_TYPES order, with padded columns so
    // the snapshot reads as a table. Boosters stop after BOOSTER_MAX_COPIES.
    const nameWidth = Math.max(...BUILDING_TYPES.map((type) => type.id.length), 'building'.length);
    const colWidth = 16;
    const header = 'building'.padEnd(nameWidth) + COPIES.map((n) => `#${n}`.padStart(colWidth)).join('');
    const rows = BUILDING_TYPES.map((type) => {
      const cells = COPIES.map((n) => {
        const cost = influenceCost(getBuildingScaledCost(type, n - 1, new Set()));
        if (cost > 1000000) {return '';}

        return cost.toFixed(1).padStart(colWidth);
      });

      return type.id.padEnd(nameWidth) + cells.filter(Boolean).join('');
    });

    const table = [header, ...rows].join('\n');
    expect(`\n${table}\n`).toMatchSnapshot();
  });
});
