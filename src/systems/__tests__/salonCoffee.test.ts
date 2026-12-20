import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import { createTestWorld } from './testWorld.js';
import { isResourceRevealedByVillageState } from '../engineLogic.js';
import { tradePartnerBuyKey } from '../../data/faithBuys.js';
import { JOBS } from '../../data/jobs.js';
import { getUnitsPerTrade } from '../../data/market.js';

/**
 * A salon host drinks no more coffee than one coffee buy position carries,
 * so a single position keeps at least one host supplied.
 */
describe('salon host coffee', () => {
  it('is no more than what one buy position carries', () => {
    expect.assertions(1);
    expect(JOBS['salon_host']!.consumption.coffee!)
      .toBeLessThanOrEqual(getUnitsPerTrade('coffee'));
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

  it('has City Center storage', () => {
    expect.assertions(1);
    expect(new GameEngine(createTestWorld()).getMaxStorage('coffee'))
      .toBe(createInitialState().cityCenter.storage.coffee);
  });
});
