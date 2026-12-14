import { describe, expect, it } from 'vitest';
import { BUILDING_TYPES, getBuildingScaledCost } from '../../data/buildings.js';
import { INFLUENCE_KEYS, MONUMENTS, getMonumentCostMultiplier, getMonumentInfluenceCostMultiplier } from '../../data/monuments.js';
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

/**
 * The same review aid for monuments, in two tables so the pure influence does not
 * swamp the resources: each monument's effective influence cost
 * at the Nth copy. Resources are `baseCost` times `getMonumentCostMultiplier(N - 1)`
 * and count amount * baseFactor as for buildings; the monument's own influence
 * sink (an entry of `INFLUENCE_KEYS` in its bill) is times
 * `getMonumentInfluenceCostMultiplier(N - 1)` and counts 1:1, since influence
 * resources have a baseFactor of 0. Costs past 1e9 print in exponent form.
 */
const MONUMENT_COPIES = [1, 2, 3, 4, 5, 6, 8, 10];

type CostPart = 'resources' | 'influence';

/**
 * One part of a monument's bill at the Nth copy. The resource part is
 * `baseCost` times `getMonumentCostMultiplier(N - 1)`, counted amount *
 * baseFactor as for buildings; the influence part is the monument's own
 * influence sink (an entry of `INFLUENCE_KEYS`) times
 * `getMonumentInfluenceCostMultiplier(N - 1)`, counted 1:1 since influence
 * resources have a baseFactor of 0.
 */
const monumentCostPart = (cost: Partial<Record<string, number>>, copyIndex: number, part: CostPart): number =>
  Object.entries(cost).reduce((sum, [key, amount]) => {
    const isInfluence = (INFLUENCE_KEYS as readonly string[]).includes(key);
    if (isInfluence !== (part === 'influence')) {return sum;}
    const factor = isInfluence ? 1 : (RESOURCES[key as ResourceEnum]?.baseFactor ?? 0);
    const multiplier = isInfluence ? getMonumentInfluenceCostMultiplier(copyIndex) : getMonumentCostMultiplier(copyIndex);

    return sum + (amount ?? 0) * multiplier * factor;
  }, 0);

const formatMonumentCost = (cost: number): string => (cost > 1e9 ? cost.toExponential(3) : cost.toFixed(1));

const monumentCostTable = (part: CostPart): string => {
  const nameWidth = Math.max(...MONUMENTS.map((m) => m.id.length), 'monument'.length);
  const colWidth = 14;
  const header = 'monument'.padEnd(nameWidth) + MONUMENT_COPIES.map((n) => `#${n}`.padStart(colWidth)).join('');
  const rows = MONUMENTS.map((monument) => {
    const cells = MONUMENT_COPIES.map((n) =>
      formatMonumentCost(monumentCostPart(monument.baseCost, n - 1, part)).padStart(colWidth));

    return monument.id.padEnd(nameWidth) + cells.join('');
  });

  return `\n${[header, ...rows].join('\n')}\n`;
};

describe('monument effective influence cost snapshot', () => {
  it('lists the resource part (amount * baseFactor) at the Nth copy', () => {
    expect.assertions(1);
    expect(monumentCostTable('resources')).toMatchSnapshot();
  });

  it('lists the pure influence part at the Nth copy', () => {
    expect.assertions(1);
    expect(monumentCostTable('influence')).toMatchSnapshot();
  });
});
