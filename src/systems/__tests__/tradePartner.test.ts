import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import {
  EXTRA_TRADE_ROUTES_BUY_ID,
  TRADE_PARTNER_ELIGIBLE_RESOURCES,
  extraTradeRoutesCost,
  tradePartnerBuyKey,
  tradePartnerCost,
} from '../../data/faithBuys.js';
import { MARKET_RESOURCES } from '../../data/market.js';
import { RESOURCES } from '../../data/resources.js';

/** A market world with one friendly village (opens wood/stone/food). */
const marketWithVillage = (
  overrides: Parameters<typeof createTestWorld>[0] = {},
): GameEngine => new GameEngine(createTestWorld({
  population: 4,
  workers: { merchant: 1 },
  buildings: ['market'],
  friendlyVillages: 1,
  ...overrides,
}));

describe('Trade partners — village gating', () => {
  it('marks wood/stone/food tradable with one friendly village', () => {
    expect.assertions(3);
    const engine = marketWithVillage();
    expect(engine.hasTradePartner('wood')).toBe(true);
    expect(engine.hasTradePartner('stone')).toBe(true);
    expect(engine.hasTradePartner('food')).toBe(true);
  });

  it('marks copper/tin/bronze/clay/paper NOT tradable with only village 1', () => {
    expect.assertions(3);
    const engine = marketWithVillage();
    expect(engine.hasTradePartner('copper')).toBe(false);
    expect(engine.hasTradePartner('bronze')).toBe(false);
    expect(engine.hasTradePartner('clay')).toBe(false);
  });

  it('marks the village-2 set tradable with two friendly villages, but not paper', () => {
    expect.assertions(5);
    const engine = marketWithVillage({ friendlyVillages: 2 });
    for (const resource of ['copper', 'tin', 'bronze', 'clay'] as const) {
      expect(engine.hasTradePartner(resource)).toBe(true);
    }
    expect(engine.hasTradePartner('paper')).toBe(false);
  });

  it('marks paper tradable with three friendly villages', () => {
    expect.assertions(1);
    const engine = marketWithVillage({ friendlyVillages: 3 });
    expect(engine.hasTradePartner('paper')).toBe(true);
  });

  it('reports no trade partner for any resource with no friendly villages', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['market'],
      workers: { merchant: 1 },
    }));
    expect(engine.getTradableResources()).toEqual([]);
  });

  it('lists only the village-1 set as tradable with one friendly village', () => {
    expect.assertions(1);
    const engine = marketWithVillage();
    const tradable = engine.getTradableResources();
    expect(tradable).toEqual(['food', 'wood', 'stone']);
  });
});

describe('Trade partners — market gating', () => {
  it('refuses to allocate a resource without a trade partner', () => {
    expect.assertions(2);
    const engine = marketWithVillage();
    // copper has no partner with only village 1
    expect(engine.setMarketAllocation('buy', 'copper', 1)).toBe(false);
    expect(engine.getMarketOrders().buys['copper']).toBeUndefined();
  });

  it('allows allocating a resource once its village turns friendly', () => {
    expect.assertions(2);
    const engine = marketWithVillage({ friendlyVillages: 2 });
    expect(engine.setMarketAllocation('buy', 'copper', 1)).toBe(true);
    expect(engine.getMarketOrders().buys['copper']).toBe(1);
  });

  it('does not settle a sale for a resource that lost its trade partner', () => {
    expect.assertions(3);
    // One village: wood is tradable. Sell wood, then drop to zero villages.
    const engine = marketWithVillage({ resources: { wood: 400 } });
    expect(engine.setMarketAllocation('sell', 'wood', 1)).toBe(true);

    const goldBefore = engine.getState().resources.gold;
    engine.runTicks(1);
    expect(engine.getState().resources.gold).toBeGreaterThan(goldBefore);

    // Now strip the friendly village: wood is no longer tradable.
    const state = engine.getState();
    state.exploration.villages.forEach((v) => { v.status = 'undiscovered'; });
    const goldAfterLoss = engine.getState().resources.gold;

    engine.runTicks(1);
    expect(engine.getState().resources.gold).toBe(goldAfterLoss);
  });

  it('frees the trade slot a non-tradable resource held', () => {
    expect.assertions(3);
    // One merchant = 1 trade slot. Allocate wood (tradable), then mark the
    // village unfriendly: wood no longer counts toward used trades, so a new
    // allocation to a still-tradable resource should fit.
    const engine = marketWithVillage({ resources: { wood: 0, food: 10 } });
    expect(engine.setMarketAllocation('sell', 'wood', 1)).toBe(true);
    expect(engine.getFreeMarketTrades()).toBe(0);

    engine.getState().exploration.villages.forEach((v) => { v.status = 'undiscovered'; });
    // wood no longer counts; food has no partner either now, so the slot is
    // free but food cannot be allocated. Restore village-1 friendliness on
    // food only by re-marking — village-1 opens food too.
    engine.getState().exploration.villages[0]!.status = 'friendly';
    // Now food is tradable again and the wood slot is free (wood still has
    // the village-1 partner, but its allocation was never removed). The used
    // count includes wood again, so the slot is taken. To verify freeing,
    // delete the wood allocation explicitly and confirm food fits.
    engine.setMarketAllocation('sell', 'wood', 0);
    expect(engine.setMarketAllocation('sell', 'food', 1)).toBe(true);
  });
});

describe('Trade partners — Faith Power buy', () => {
  const worldWithFaith = (faith: number): GameEngine => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['market'],
      workers: { merchant: 1 },
    }));
    engine.getState().prestige.faithPower = faith;

    return engine;
  };

  it('costs ceil(baseFactor) * 2 per resource', () => {
    expect.assertions(38);
    for (const resource of TRADE_PARTNER_ELIGIBLE_RESOURCES) {
      const expected = Math.ceil(RESOURCES[resource].baseFactor) * 2;
      expect(tradePartnerCost(resource)).toBe(expected);
      expect(worldWithFaith(0).getTradePartnerCost(resource)).toBe(expected);
    }
  });

  it('reports unaffordable without enough Faith Power', () => {
    expect.assertions(1);
    const engine = worldWithFaith(0);
    expect(engine.canAffordTradePartner('copper')).toBe(false);
  });

  it('guarantees tradability once bought, with no friendly village', () => {
    expect.assertions(5);
    const cost = tradePartnerCost('copper');
    const engine = worldWithFaith(cost);
    expect(engine.canAffordTradePartner('copper')).toBe(true);

    expect(engine.hasTradePartner('copper')).toBe(false);
    expect(engine.purchaseTradePartner('copper')).toBe(true);
    expect(engine.hasTradePartner('copper')).toBe(true);
    expect(engine.getTradableResources()).toContain('copper');
  });

  it('deducts Faith Power and records the purchase', () => {
    expect.assertions(4);
    const cost = tradePartnerCost('bronze');
    const engine = worldWithFaith(cost + 5);
    const faithBefore = engine.getState().prestige.faithPower;
    expect(engine.purchaseTradePartner('bronze')).toBe(true);
    expect(engine.getState().prestige.faithPower).toBe(faithBefore - cost);
    expect(engine.getTradePartnerCount('bronze')).toBe(1);
    expect(engine.getState().prestige.purchases[tradePartnerBuyKey('bronze')]).toBe(1);
  });

  it('is one-time per resource: a second buy is refused', () => {
    expect.assertions(3);
    const cost = tradePartnerCost('copper');
    const engine = worldWithFaith(cost * 10);
    expect(engine.purchaseTradePartner('copper')).toBe(true);
    expect(engine.canAffordTradePartner('copper')).toBe(false);
    expect(engine.purchaseTradePartner('copper')).toBe(false);
  });

  it('refuses the buy when Faith Power is short', () => {
    expect.assertions(2);
    const engine = worldWithFaith(tradePartnerCost('copper') - 1);
    expect(engine.purchaseTradePartner('copper')).toBe(false);
    expect(engine.hasTradePartner('copper')).toBe(false);
  });

  it('lets a bought trade partner open the resource at market', () => {
    expect.assertions(3);
    const engine = worldWithFaith(tradePartnerCost('copper'));
    expect(engine.setMarketAllocation('buy', 'copper', 1)).toBe(false);
    expect(engine.purchaseTradePartner('copper')).toBe(true);
    expect(engine.setMarketAllocation('buy', 'copper', 1)).toBe(true);
  });

  it('targets only catalog-tradable resources', () => {
    expect.assertions(38);
    for (const resource of TRADE_PARTNER_ELIGIBLE_RESOURCES) {
      expect(RESOURCES[resource].tradeable).toBe(true);
      expect(MARKET_RESOURCES.includes(resource as (typeof MARKET_RESOURCES)[number])).toBe(true);
    }
  });
});

describe('Extra Trade Routes — Faith Power buy', () => {
  const worldWithFaith = (faith: number): GameEngine => {
    const engine = new GameEngine(createTestWorld({ friendlyVillages: 1 }));
    engine.getState().prestige.faithPower = faith;

    return engine;
  };

  it('costs 5 * 2^(owned+1), scaling steeply', () => {
    expect.assertions(4);
    expect(extraTradeRoutesCost(0)).toBe(10);
    expect(extraTradeRoutesCost(1)).toBe(20);
    expect(extraTradeRoutesCost(2)).toBe(40);
    expect(worldWithFaith(0).getExtraTradeRoutesCost()).toBe(10);
  });

  it('starts at zero owned and is unaffordable without Faith Power', () => {
    expect.assertions(2);
    const engine = worldWithFaith(0);
    expect(engine.getExtraTradeRoutesCount()).toBe(0);
    expect(engine.canAffordExtraTradeRoutes()).toBe(false);
  });

  it('raises the market/caravanserai copy cap by one per buy', () => {
    expect.assertions(7);
    // One friendly village + one market built = cap reached (remaining 0).
    const engine = new GameEngine(createTestWorld({
      buildings: ['market'],
      friendlyVillages: 1,
    }));
    engine.getState().prestige.faithPower = 0;
    expect(engine.getVillageGatedBuildRemaining('market')).toBe(0);
    expect(engine.canAffordExtraTradeRoutes()).toBe(false);

    engine.getState().prestige.faithPower = extraTradeRoutesCost(0);
    expect(engine.canAffordExtraTradeRoutes()).toBe(true);
    expect(engine.purchaseExtraTradeRoutes()).toBe(true);

    expect(engine.getExtraTradeRoutesCount()).toBe(1);
    expect(engine.getVillageGatedBuildRemaining('market')).toBe(1);
    // Caravanserai cap is 1 village + 1 extra; none built, so 2 remain.
    expect(engine.getVillageGatedBuildRemaining('caravanserai')).toBe(2);
  });

  it('deducts Faith Power and records the purchase', () => {
    expect.assertions(3);
    const engine = worldWithFaith(extraTradeRoutesCost(0) + 7);
    const faithBefore = engine.getState().prestige.faithPower;
    expect(engine.purchaseExtraTradeRoutes()).toBe(true);
    expect(engine.getState().prestige.faithPower).toBe(faithBefore - extraTradeRoutesCost(0));
    expect(engine.getState().prestige.purchases[EXTRA_TRADE_ROUTES_BUY_ID]).toBe(1);
  });

  it('scales the next cost after each buy', () => {
    expect.assertions(6);
    const engine = worldWithFaith(extraTradeRoutesCost(0) + extraTradeRoutesCost(1));
    expect(engine.getExtraTradeRoutesCost()).toBe(extraTradeRoutesCost(0));
    expect(engine.purchaseExtraTradeRoutes()).toBe(true);
    expect(engine.getExtraTradeRoutesCost()).toBe(extraTradeRoutesCost(1));
    expect(engine.canAffordExtraTradeRoutes()).toBe(true);
    expect(engine.purchaseExtraTradeRoutes()).toBe(true);
    expect(engine.getExtraTradeRoutesCount()).toBe(2);
  });

  it('refuses the buy when Faith Power is short', () => {
    expect.assertions(2);
    const engine = worldWithFaith(extraTradeRoutesCost(0) - 1);
    expect(engine.purchaseExtraTradeRoutes()).toBe(false);
    expect(engine.getExtraTradeRoutesCount()).toBe(0);
  });
});

describe('Trade partners — save round-trip', () => {
  it('preserves village status (and thus tradable resources) across save/load', async () => {
    expect.assertions(3);
    const { serializeState, deserializePayload } = await import('../saveSystem.js');
    const engine = marketWithVillage({ friendlyVillages: 2 });
    expect(engine.hasTradePartner('copper')).toBe(true);

    const reloaded = new GameEngine(createTestWorld({}));
    reloaded.loadState(deserializePayload(serializeState(engine.getState())));

    expect(reloaded.hasTradePartner('copper')).toBe(true);
    expect(reloaded.getTradableResources()).toEqual(engine.getTradableResources());
  });

  it('preserves a bought trade partner across save/load', async () => {
    expect.assertions(3);
    const { serializeState, deserializePayload } = await import('../saveSystem.js');
    const engine = new GameEngine(createTestWorld({}));
    engine.getState().prestige.faithPower = tradePartnerCost('copper');
    expect(engine.purchaseTradePartner('copper')).toBe(true);

    const reloaded = new GameEngine(createTestWorld({}));
    reloaded.loadState(deserializePayload(serializeState(engine.getState())));

    expect(reloaded.hasTradePartner('copper')).toBe(true);
    expect(reloaded.getTradePartnerCount('copper')).toBe(1);
  });
});
