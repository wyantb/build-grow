import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { isResourceRevealedByVillageState } from '../engineLogic.js';
import { tradePartnerBuyKey } from '../../data/faithBuys.js';
import { JOBS } from '../../data/jobs.js';
import { getBuyPrice, getSellPrice, getUnitsPerTrade } from '../../data/market.js';

/**
 * One coffee buy position carries 0.1 coffee/tick. A salon host drinks
 * 0.05 coffee/tick, so the position feeds two hosts.
 */
describe('salon host coffee', () => {
  it('is half of what one buy position carries', () => {
    expect.assertions(2);
    expect(getUnitsPerTrade('coffee')).toBeCloseTo(0.1);
    expect(JOBS['salon_host']!.consumption.coffee).toBeCloseTo(0.05);
  });

  it('prices one coffee buy position at 4 bronze sell positions', () => {
    expect.assertions(1);
    const buy = getUnitsPerTrade('coffee') * getBuyPrice('coffee');
    const bronzeSale = getUnitsPerTrade('bronze') * getSellPrice('bronze');

    expect(buy / bronzeSale).toBeCloseTo(4);
  });

  it('keeps two hosts supplied on 5 positions: 1 coffee buy and 4 bronze sells', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      population: 7,
      buildings: ['market', 'market', 'market', 'market', 'market'],
      friendlyVillages: 2,
      researchedTechs: ['bronze_alloy', 'philosophy'],
      workers: { merchant: 5, salon_host: 2 },
      resources: { food: 500, bronze: 150, coffee: 1, gold: 1 },
      marketBuys: { coffee: 1 },
      marketSells: { bronze: 4 },
    }));

    // Buys and sells share the positions the merchants provide.
    const { buys, sells } = engine.getMarketOrders();
    expect((buys.coffee ?? 0) + (sells.bronze ?? 0)).toBe(engine.getTradeCapacity());

    engine.runTicks(200);

    expect(engine.getState().resources.coffee).toBeCloseTo(1);
    expect(engine.getState().resources.gold).toBeGreaterThanOrEqual(0);
  });
});

describe('coffee in the resources panel', () => {
  const revealed = (overrides: Parameters<typeof createTestWorld>[0] = {}) =>
    isResourceRevealedByVillageState(createTestWorld(overrides), 'coffee');

  it('is hidden before any route to it', () => {
    expect.assertions(1);
    expect(revealed({ friendlyVillages: 1 })).toBe(false);
  });

  it('is revealed by the Salon tech', () => {
    expect.assertions(1);
    expect(revealed({ researchedTechs: ['salon'] })).toBe(true);
  });

  it('is revealed by a friendly village 2', () => {
    expect.assertions(1);
    expect(revealed({ friendlyVillages: 2 })).toBe(true);
  });

  it('is revealed by the Trade Partner Faith buy', () => {
    expect.assertions(1);
    const state = createTestWorld();
    state.prestige.purchases[tradePartnerBuyKey('coffee')] = 1;

    expect(isResourceRevealedByVillageState(state, 'coffee')).toBe(true);
  });

  it('has 100 City Center storage', () => {
    expect.assertions(1);
    expect(new GameEngine(createTestWorld()).getMaxStorage('coffee')).toBe(100);
  });
});
