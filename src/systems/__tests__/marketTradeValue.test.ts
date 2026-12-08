import { describe, expect, it } from 'vitest';
import { RESOURCES } from '../../data/resources.js';
import { MARKET_RESOURCES, getUnitsPerTrade, getBuyPrice, getSellPrice } from '../../data/market.js';

/**
 * A review aid, not a correctness test: one row per tradable resource with
 * what a single trade position moves per tick, the gold it costs to buy and
 * the gold it earns to sell.
 *
 * When a baseFactor or trade rate changes on purpose, update the snapshot
 * (`npx vitest run -u marketTradeValue`) and review the diff.
 */
describe('market trade value snapshot', () => {
  it('lists the units and gold of one trade position per tick', () => {
    expect.assertions(1);
    const nameWidth = Math.max(...MARKET_RESOURCES.map((key) => key.length), 'resource'.length);
    const colWidth = 14;
    const row = (name: string, cells: string[]): string =>
      name.padEnd(nameWidth) + cells.map((cell) => cell.padStart(colWidth)).join('');

    const rows = MARKET_RESOURCES.map((key) => row(key, [
      String(RESOURCES[key].baseRarity),
      getUnitsPerTrade(key).toFixed(3),
      (getUnitsPerTrade(key) * getBuyPrice(key)).toFixed(3),
      (getUnitsPerTrade(key) * getSellPrice(key)).toFixed(3),
    ]));

    const table = [row('resource', ['rarity', 'units/tick', 'buy gold', 'sell gold']), ...rows].join('\n');

    expect(`\n${table}\n`).toMatchSnapshot();
  });
});
