import { describe, expect, it } from 'vitest';
import { RESOURCES } from '../../data/resources.js';
import GameEngine, { TICKS_PER_SECOND } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import {
  MARKET_RESOURCES,
  UNITS_PER_TRADE_PER_TICK,
  getBuyPrice,
  getSellPrice,
} from '../../data/market.js';

/**
 * A world with a market and one merchant, ready to trade.
 *
 * A market is village-gated, so a friendly village is included: this is the
 * game invariant (a market implies a friendly village) and it opens the
 * village-1 trade-partner set (wood, stone, food) the market tests trade.
 */
const marketWorld = (overrides: Parameters<typeof createTestWorld>[0] = {}) => createTestWorld({
  population: 4,
  workers: { merchant: 1 },
  buildings: ['market'],
  friendlyVillages: 1,
  ...overrides,
});

describe('Market availability', () => {
  it('has no market and no merchants before a market is built', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { merchant: 1 },
    }));

    expect(engine.isMarketBuilt()).toBe(false);
    expect(engine.getMerchantCount()).toBe(0);
  });

  it('becomes available once a market is built', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld());

    expect(engine.isMarketBuilt()).toBe(true);
    expect(engine.getMerchantCount()).toBe(1);
  });

  it('reports no merchants when a market exists but none are assigned', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 4 },
      buildings: ['market'],
    }));

    expect(engine.isMarketBuilt()).toBe(true);
    expect(engine.getMerchantCount()).toBe(0);
  });

  it('does not trade while no market is built', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { merchant: 1 },
      resources: { wood: 100, gold: 100 },
      marketSells: { wood: 1 },
    }));

    engine.runTicks(10);

    // Without a market the sell order is inert.
    expect(engine.getState().resources.wood).toBe(100);
    expect(engine.getState().resources.gold).toBe(100);
  });
});

describe('Market allocation', () => {
  it('refuses a new order when every merchant trade is taken', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld());

    expect(engine.setMarketAllocation('buy', 'wood', 1)).toBe(true);
    expect(engine.setMarketAllocation('buy', 'stone', 1)).toBe(false);
    expect(engine.getMarketOrders().buys['stone']).toBeUndefined();
  });

  it('accepts a new order up to the merchant count', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld());

    expect(engine.setMarketAllocation('buy', 'wood', 1)).toBe(true);
    expect(engine.getMarketOrders().buys['wood']).toBe(1);
  });

  it('needs an extra merchant to raise the quantity of an existing order', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld());

    // One merchant carries one trade, so a single unit is all it can offer.
    expect(engine.setMarketAllocation('buy', 'wood', 2)).toBe(false);
    expect(engine.getMarketOrders().buys['wood']).toBeUndefined();
    expect(engine.getFreeMarketTrades()).toBe(1);
  });

  it('raises the quantity of an existing order when a trade is free', () => {
    expect.assertions(4);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
    }));

    expect(engine.setMarketAllocation('buy', 'wood', 1)).toBe(true);
    expect(engine.setMarketAllocation('buy', 'wood', 2)).toBe(true);
    expect(engine.getMarketOrders().buys['wood']).toBe(2);
    expect(engine.getFreeMarketTrades()).toBe(0);
  });

  it('counts buy and sell trades together', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld());

    expect(engine.setMarketAllocation('buy', 'wood', 1)).toBe(true);
    expect(engine.setMarketAllocation('sell', 'stone', 1)).toBe(false);
    expect(engine.getFreeMarketTrades()).toBe(0);
  });

  it('raises an order by a step of five', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 5 },
    }));

    expect(engine.setMarketAllocation('sell', 'wood', 5)).toBe(true);
    expect(engine.getMarketOrders().sells['wood']).toBe(5);
    expect(engine.getFreeMarketTrades()).toBe(0);
  });

  it('raises an order by a step of one on top of a larger order', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 6 },
    }));

    expect(engine.setMarketAllocation('sell', 'wood', 5)).toBe(true);
    expect(engine.setMarketAllocation('sell', 'wood', 6)).toBe(true);
    expect(engine.getMarketOrders().sells['wood']).toBe(6);
  });

  it('refuses a step of five when fewer trades are free', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 4 },
    }));

    expect(engine.setMarketAllocation('sell', 'wood', 5)).toBe(false);
    expect(engine.getMarketOrders().sells['wood']).toBeUndefined();
    expect(engine.getFreeMarketTrades()).toBe(4);
  });

  it('releases an order when the quantity drops to zero', () => {
    expect.assertions(4);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
    }));

    expect(engine.setMarketAllocation('buy', 'wood', 2)).toBe(true);
    expect(engine.setMarketAllocation('buy', 'wood', 0)).toBe(true);
    expect(engine.getMarketOrders().buys['wood']).toBeUndefined();
    expect(engine.getFreeMarketTrades()).toBe(2);
  });

  it('refuses a negative or non-finite allocation', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld());

    expect(engine.setMarketAllocation('buy', 'wood', -1)).toBe(false);
    expect(engine.setMarketAllocation('buy', 'wood', Number.NaN)).toBe(false);
    expect(engine.setMarketAllocation('buy', 'wood', Number.POSITIVE_INFINITY)).toBe(false);
  });

  it('rejects gold as a tradable resource', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld());

    expect(engine.setMarketAllocation('buy', 'gold' as never, 1)).toBe(false);
    expect(engine.getMarketOrders().buys['gold' as never]).toBeUndefined();
    expect(MARKET_RESOURCES).not.toContain('gold');
  });

  it('drops a sale from the bottom-most resource when a merchant is removed', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
    }));
    engine.setMarketAllocation('sell', 'wood', 1);
    engine.setMarketAllocation('sell', 'food', 1);

    engine.assignWorkers('merchant', -1);

    expect(engine.getMarketOrders().sells['wood']).toBeUndefined();
    expect(engine.getMarketOrders().sells['food']).toBe(1);
  });

  it('takes one trade off a sale when a merchant is removed', () => {
    expect.assertions(1);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 3 },
    }));
    engine.setMarketAllocation('sell', 'wood', 3);

    engine.assignWorkers('merchant', -1);

    // The order keeps the trades the remaining merchants can carry.
    expect(engine.getMarketOrders().sells['wood']).toBe(2);
  });

  it('drops a buy when a merchant is removed and no sales remain', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
    }));
    engine.setMarketAllocation('buy', 'wood', 1);
    engine.setMarketAllocation('buy', 'stone', 1);

    engine.assignWorkers('merchant', -1);

    // Stone is the bottom-most resource among the remaining tradables.
    expect(engine.getMarketOrders().buys['stone']).toBeUndefined();
    expect(engine.getMarketOrders().buys['wood']).toBe(1);
  });
});

describe('Caravanserai trade capacity', () => {
  it('gives each merchant one extra trade per caravanserai', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      workers: { merchant: 3 },
      buildings: ['market', 'caravanserai', 'caravanserai', 'caravanserai'],
    }));

    // Three merchants, each with one base position plus one per caravanserai.
    expect(engine.getMerchantCount()).toBe(3);
    expect(engine.getCaravanseraiCount()).toBe(3);
    expect(engine.getTradeCapacity()).toBe(12);
  });

  it('leaves the capacity unchanged without a caravanserai', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      workers: { merchant: 3 },
      buildings: ['market'],
    }));

    expect(engine.getCaravanseraiCount()).toBe(0);
    expect(engine.getTradeCapacity()).toBe(3);
  });

  it('gives one merchant more capacity per caravanserai', () => {
    expect.assertions(2);
    const one = new GameEngine(createTestWorld({
      population: 2,
      workers: { merchant: 1 },
      buildings: ['market', 'caravanserai'],
      friendlyVillages: 1,
    }));

    expect(one.getTradeCapacity()).toBe(2);

    const two = new GameEngine(createTestWorld({
      population: 2,
      workers: { merchant: 1 },
      buildings: ['market', 'caravanserai', 'caravanserai'],
    }));

    expect(two.getTradeCapacity()).toBe(3);
  });

  it('scales the capacity with the merchant count', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      workers: { merchant: 5 },
      buildings: ['market', 'caravanserai', 'caravanserai'],
    }));

    // Five merchants, each with one base position plus two caravanserai.
    expect(engine.getTradeCapacity()).toBe(15);
  });

  it('has no capacity without merchants, however many caravanserai there are', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      workers: { unemployed: 6 },
      buildings: ['market', 'caravanserai', 'caravanserai', 'caravanserai'],
    }));

    expect(engine.getMerchantCount()).toBe(0);
    expect(engine.getTradeCapacity()).toBe(0);
  });

  it('lets a caravanserai carry an order that the merchants could not', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      population: 2,
      workers: { merchant: 1 },
      buildings: ['market', 'caravanserai'],
      friendlyVillages: 1,
    }));

    // One merchant alone carries one trade; the caravanserai makes room for two.
    expect(engine.setMarketAllocation('buy', 'wood', 2)).toBe(true);
    expect(engine.getMarketOrders().buys['wood']).toBe(2);
    expect(engine.getFreeMarketTrades()).toBe(0);
  });

  it('refuses an order beyond the capacity the caravanserai provide', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      population: 2,
      workers: { merchant: 1 },
      buildings: ['market', 'caravanserai'],
      friendlyVillages: 1,
    }));

    expect(engine.setMarketAllocation('buy', 'wood', 3)).toBe(false);
    expect(engine.getMarketOrders().buys['wood']).toBeUndefined();
    expect(engine.getFreeMarketTrades()).toBe(2);
  });

  it('gives the extra capacity to the sell side as well', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 2,
      workers: { merchant: 1 },
      buildings: ['market', 'caravanserai'],
      friendlyVillages: 1,
    }));

    expect(engine.setMarketAllocation('sell', 'stone', 2)).toBe(true);
    expect(engine.getFreeMarketTrades()).toBe(0);
  });

  it('trims orders that a removed merchant can no longer carry', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      population: 2,
      workers: { merchant: 1 },
      buildings: ['market', 'caravanserai'],
      friendlyVillages: 1,
    }));

    expect(engine.setMarketAllocation('buy', 'wood', 2)).toBe(true);

    // Removing the merchant drops the capacity back to what one merchant
    // alone can carry, so one trade is given up.
    engine.assignWorkers('merchant', -1);

    expect(engine.getMerchantCount()).toBe(0);
    expect(engine.getMarketOrders().buys['wood']).toBeUndefined();
  });
});

describe('Market order direction', () => {
  it('cancels the sale when the same resource is bought', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
    }));
    engine.setMarketAllocation('sell', 'wood', 1);

    expect(engine.setMarketAllocation('buy', 'wood', 1)).toBe(true);

    // A resource is bought or sold per tick, never both.
    expect(engine.getMarketOrders().buys['wood']).toBe(1);
    expect(engine.getMarketOrders().sells['wood']).toBeUndefined();
  });

  it('cancels the buy when the same resource is sold', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
    }));
    engine.setMarketAllocation('buy', 'wood', 1);

    expect(engine.setMarketAllocation('sell', 'wood', 1)).toBe(true);

    expect(engine.getMarketOrders().sells['wood']).toBe(1);
    expect(engine.getMarketOrders().buys['wood']).toBeUndefined();
  });

  it('frees the trade the cancelled order held', () => {
    expect.assertions(3);
    const engine = new GameEngine(marketWorld());
    engine.setMarketAllocation('sell', 'wood', 1);
    expect(engine.getFreeMarketTrades()).toBe(0);

    engine.setMarketAllocation('buy', 'wood', 1);

    // The buy took over the one position the sale held.
    expect(engine.getMarketOrders().sells['wood']).toBeUndefined();
    expect(engine.getFreeMarketTrades()).toBe(0);
  });

  it('frees every trade a cancelled multi-unit order held', () => {
    expect.assertions(4);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 3 },
    }));
    engine.setMarketAllocation('sell', 'wood', 3);
    expect(engine.getFreeMarketTrades()).toBe(0);

    engine.setMarketAllocation('buy', 'wood', 1);

    // The whole sale gave up its three trades.
    expect(engine.getFreeMarketTrades()).toBe(2);
    expect(engine.getMarketOrders().sells['wood']).toBeUndefined();
    expect(engine.getMarketOrders().buys['wood']).toBe(1);
  });

  it('leaves the orders for other resources alone', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 3 },
    }));
    engine.setMarketAllocation('sell', 'wood', 1);
    engine.setMarketAllocation('sell', 'stone', 1);

    engine.setMarketAllocation('buy', 'wood', 1);

    expect(engine.getMarketOrders().sells['stone']).toBe(1);
    expect(engine.getMarketOrders().sells['wood']).toBeUndefined();
  });

  it('clears the buy and the sell order for a resource', () => {
    expect.assertions(4);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
    }));
    engine.setMarketAllocation('buy', 'wood', 1);
    engine.setMarketAllocation('sell', 'stone', 1);

    expect(engine.clearMarketAllocation('wood')).toBe(true);

    expect(engine.getMarketOrders().buys['wood']).toBeUndefined();
    expect(engine.getMarketOrders().sells['stone']).toBe(1);
    expect(engine.getFreeMarketTrades()).toBe(1);
  });

  it('rejects clearing a resource that cannot be traded', () => {
    expect.assertions(1);
    const engine = new GameEngine(marketWorld());

    expect(engine.clearMarketAllocation('gold' as never)).toBe(false);
  });
});

describe('Market settlement', () => {
  it('sells resources for gold every tick', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
      resources: { wood: 100 },
      marketSells: { wood: 2 },
    }));

    engine.runTicks(10);

    // 10 ticks at 2 trade positions, each carrying half a unit.
    const sold = 10 * 2 * UNITS_PER_TRADE_PER_TICK;
    expect(engine.getState().resources.wood).toBeCloseTo(100 - sold, 10);
    expect(engine.getState().resources.gold).toBeCloseTo(sold * getSellPrice('wood'), 10);
  });

  it('buys resources with gold every tick', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      resources: { gold: 100 },
      marketBuys: { stone: 1 },
    }));

    engine.runTicks(10);

    const bought = 10 * UNITS_PER_TRADE_PER_TICK;
    expect(engine.getState().resources.stone).toBeCloseTo(250 + bought, 10);
    expect(engine.getState().resources.gold).toBeCloseTo(100 - bought * getBuyPrice('stone'), 10);
  });

  it('settles sales before buys so a sale can fund a buy', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
      resources: { wood: 100, gold: 0 },
      marketSells: { wood: 1 },
      marketBuys: { stone: 1 },
    }));

    engine.runTicks(1);

    // The sale paid 0.1875 gold, which buys a fraction of the 0.5 stone the
    // order asks for, so the buy settles partially.
    const revenue = UNITS_PER_TRADE_PER_TICK * getSellPrice('wood');
    const bought = revenue / getBuyPrice('stone');

    expect(engine.getState().resources.stone).toBeCloseTo(250 + bought, 10);
    expect(engine.getState().resources.gold).toBeCloseTo(revenue - bought * getBuyPrice('stone'), 10);
  });

  it('skips a buy when there is not enough gold', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      resources: { gold: 0 },
      marketBuys: { stone: 1 },
    }));

    engine.runTicks(10);

    expect(engine.getState().resources.stone).toBe(250);
    expect(engine.getState().resources.gold).toBe(0);
  });

  it('sells only what is available', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 5 },
      resources: { wood: 1 },
      marketSells: { wood: 5 },
    }));

    engine.runTicks(1);

    expect(engine.getState().resources.wood).toBe(0);
    expect(engine.getState().resources.gold).toBeCloseTo(getSellPrice('wood'), 10);
  });
});

describe('Market rates', () => {
  it('includes a buy order in the resource and gold rates', () => {
    expect.assertions(4);
    const engine = new GameEngine(marketWorld({
      resources: { gold: 100 },
      marketBuys: { wood: 1 },
    }));

    const perTick = UNITS_PER_TRADE_PER_TICK;

    expect(engine.getTickRates().wood).toBeCloseTo(perTick, 10);
    expect(engine.getTickRates().gold).toBeCloseTo(-perTick * getBuyPrice('wood'), 10);
    expect(engine.getResourceRates().wood).toBeCloseTo(perTick * TICKS_PER_SECOND, 10);
    expect(engine.getResourceRates().gold).toBeCloseTo(-perTick * getBuyPrice('wood') * TICKS_PER_SECOND, 10);
  });

  it('includes a sell order in the resource and gold rates', () => {
    expect.assertions(4);
    const engine = new GameEngine(marketWorld({
      resources: { wood: 100 },
      marketSells: { wood: 1 },
    }));

    const perTick = UNITS_PER_TRADE_PER_TICK;

    expect(engine.getTickRates().wood).toBeCloseTo(-perTick, 10);
    expect(engine.getTickRates().gold).toBeCloseTo(perTick * getSellPrice('wood'), 10);
    expect(engine.getResourceRates().wood).toBeCloseTo(-perTick * TICKS_PER_SECOND, 10);
    expect(engine.getResourceRates().gold).toBeCloseTo(perTick * getSellPrice('wood') * TICKS_PER_SECOND, 10);
  });

  it('omits a buy order that cannot be paid for', () => {
    expect.assertions(4);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
      resources: { gold: 0 },
      marketBuys: { wood: 2 },
    }));

    expect(engine.getTickRates().wood).toBe(0);
    expect(engine.getTickRates().gold).toBe(0);
    expect(engine.getMarketTickRates().wood).toBe(0);
    expect(engine.getMarketTickRates().gold).toBe(0);
  });

  it('counts only the part of a buy order that the gold covers', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
      resources: { gold: getBuyPrice('wood') },
      marketBuys: { wood: 2 },
    }));

    // Two positions ask for a whole unit, and the gold covers exactly one.
    expect(engine.getTickRates().wood).toBeCloseTo(1, 10);
    expect(engine.getTickRates().gold).toBeCloseTo(-getBuyPrice('wood'), 10);
  });

  it('omits a sell order that has nothing to sell', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 3 },
      resources: { wood: 0 },
      marketSells: { wood: 3 },
    }));

    expect(engine.getTickRates().wood).toBe(0);
    expect(engine.getTickRates().gold).toBe(0);
  });

  it('reports no market flow without a market', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { merchant: 1 },
      marketBuys: { wood: 1 },
    }));

    expect(engine.getTickRates().wood).toBe(0);
    expect(engine.getTickRates().gold).toBe(0);
  });
});

describe('Market units per trade', () => {
  it('carries half a unit of a rarity-1 resource per position per tick', () => {
    expect.assertions(1);
    expect(UNITS_PER_TRADE_PER_TICK).toBe(0.5);
  });

  it('divides the units by the resource\'s rarity', () => {
    expect.assertions(1);
    const engine = new GameEngine(marketWorld({
      resources: { bronze: 100 },
      marketSells: { bronze: 1 },
      researchedTechs: ['bronze_alloy'],
      friendlyVillages: 2,
    }));

    engine.runTicks(1);

    expect(engine.getState().resources.bronze)
      .toBeCloseTo(100 - UNITS_PER_TRADE_PER_TICK / RESOURCES.bronze.baseRarity, 10);
  });

  it('trades half a unit for a single position', () => {
    expect.assertions(1);
    const engine = new GameEngine(marketWorld({
      resources: { wood: 100 },
      marketSells: { wood: 1 },
    }));

    engine.runTicks(1);

    expect(engine.getState().resources.wood).toBeCloseTo(100 - 0.5, 10);
  });

  it('trades one unit for two positions', () => {
    expect.assertions(1);
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 2 },
      resources: { wood: 100 },
      marketSells: { wood: 2 },
    }));

    engine.runTicks(1);

    expect(engine.getState().resources.wood).toBeCloseTo(100 - 1, 10);
  });
});

describe('Market gold rate per second', () => {
  it('reports the market gold rate per second', () => {
    expect.assertions(1);
    const engine = new GameEngine(marketWorld({
      resources: { wood: 100 },
      marketSells: { wood: 1 },
    }));

    const perSecond = UNITS_PER_TRADE_PER_TICK * getSellPrice('wood') * TICKS_PER_SECOND;

    expect(engine.getMarketRates().gold).toBeCloseTo(perSecond, 10);
  });

  it('reports the market gold rate per second as a negative for a buy', () => {
    expect.assertions(1);
    const engine = new GameEngine(marketWorld({
      resources: { gold: 100 },
      marketBuys: { wood: 1 },
    }));

    const perSecond = UNITS_PER_TRADE_PER_TICK * getBuyPrice('wood') * TICKS_PER_SECOND;

    expect(engine.getMarketRates().gold).toBeCloseTo(-perSecond, 10);
  });

  it('holds no job production in the market rate', () => {
    expect.assertions(2);
    // A lumberjack makes wood but no gold, so the market gold rate stays at
    // zero even though the world has a working job.
    const engine = new GameEngine(marketWorld({
      workers: { merchant: 1, lumberjack: 2 },
      resources: { wood: 100 },
    }));

    expect(engine.getMarketRates().gold).toBe(0);
    expect(engine.getResourceRates().wood).toBeGreaterThan(0);
  });

  it('reports no market flow without a market', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { merchant: 1 },
      marketBuys: { wood: 1 },
    }));

    expect(engine.getMarketRates().gold).toBe(0);
  });
});

describe('Market flow per second', () => {
  it('reports the units bought per second', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      resources: { gold: 100 },
      marketBuys: { wood: 1 },
    }));

    expect(engine.getMarketFlow().bought.wood)
      .toBeCloseTo(UNITS_PER_TRADE_PER_TICK * TICKS_PER_SECOND, 10);
    expect(engine.getMarketFlow().sold.wood).toBeUndefined();
  });

  it('reports the units sold per second', () => {
    expect.assertions(2);
    const engine = new GameEngine(marketWorld({
      resources: { wood: 100 },
      marketSells: { wood: 1 },
    }));

    expect(engine.getMarketFlow().sold.wood)
      .toBeCloseTo(UNITS_PER_TRADE_PER_TICK * TICKS_PER_SECOND, 10);
    expect(engine.getMarketFlow().bought.wood).toBeUndefined();
  });

  it('leaves out a buy that cannot be paid for', () => {
    expect.assertions(1);
    const engine = new GameEngine(marketWorld({
      resources: { gold: 0 },
      marketBuys: { wood: 1 },
    }));

    expect(engine.getMarketFlow().bought.wood).toBeUndefined();
  });
});

describe('Market shared positions', () => {
  const world = (overrides: Parameters<typeof createTestWorld>[0] = {}) => createTestWorld({
    population: 4,
    buildings: ['market', 'market'],
    friendlyVillages: 1,
    workers: { merchant: 2 },
    ...overrides,
  });

  it('refuses a sell once buys use every position', () => {
    expect.assertions(2);
    const engine = new GameEngine(world());

    expect(engine.setMarketAllocation('buy', 'stone', 2)).toBe(true);
    expect(engine.setMarketAllocation('sell', 'wood', 1)).toBe(false);
  });

  it('flips a full order from sell to buy', () => {
    expect.assertions(1);
    const engine = new GameEngine(world());
    engine.setMarketAllocation('sell', 'wood', 2);

    expect(engine.setMarketAllocation('buy', 'wood', 2)).toBe(true);
  });

  it('drops the bottom-most order when a removed merchant leaves too many', () => {
    expect.assertions(1);
    const engine = new GameEngine(world());
    engine.setMarketAllocation('buy', 'stone', 1);
    engine.setMarketAllocation('sell', 'wood', 1);

    engine.assignWorkers('merchant', -1);

    // Stone sits below wood in the market.
    expect(engine.getMarketOrders()).toEqual({ buys: {}, sells: { wood: 1 } });
  });

  it('trims a world that arrives over capacity', () => {
    expect.assertions(2);
    const state = world({ marketBuys: { stone: 2 }, marketSells: { wood: 2 } });

    const engine = new GameEngine(state);
    expect(engine.getMarketOrders()).toEqual({ buys: {}, sells: { wood: 2 } });

    engine.loadState(world({ marketBuys: { stone: 2 }, marketSells: { wood: 1 } }));
    expect(engine.getMarketOrders()).toEqual({ buys: { stone: 1 }, sells: { wood: 1 } });
  });
});
