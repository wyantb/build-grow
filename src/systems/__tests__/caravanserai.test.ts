import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getBuildingType } from '../../data/buildings.js';

const CARAVANSERAI_COST = getBuildingType('caravanserai')!.cost;

describe('Caravanserai building', () => {

  it('takes the resources when it is built', () => {
    expect.assertions(6);
    const engine = new GameEngine(createTestWorld({
      resources: { ...CARAVANSERAI_COST },
      friendlyVillages: 1,
    }));

    expect(engine.addBuilding('caravanserai')).toBe(true);

    const state = engine.getState();

    expect(state.resources.wood).toBe(0);
    expect(state.resources.stone).toBe(0);
    expect(state.resources.clay).toBe(0);
    expect(state.resources.paper).toBe(0);
    expect(state.resources.bronze).toBe(0);
  });

  it('is refused when the resources do not cover it', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      resources: { ...CARAVANSERAI_COST, wood: CARAVANSERAI_COST.wood! - 1 },
      friendlyVillages: 1,
    }));

    expect(engine.addBuilding('caravanserai')).toBe(false);
    expect(engine.getState().buildings['caravanserai-0']).toBeUndefined();
  });

  it('is refused when no village is friendly, even with the resources', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      resources: { wood: 300, stone: 300, clay: 40, paper: 40, bronze: 15 },
      friendlyVillages: 0,
    }));

    expect(engine.addBuilding('caravanserai')).toBe(false);
    expect(engine.getVillageGatedBuildRemaining('caravanserai')).toBe(0);
  });

  it('raises the trade capacity once it is finished', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { merchant: 2 },
      buildings: ['market'],
      resources: { wood: 300, stone: 300, clay: 40, paper: 40, bronze: 15 },
      friendlyVillages: 1,
    }));

    expect(engine.getTradeCapacity()).toBe(2);

    engine.addBuilding('caravanserai');
    engine.runTicks(20);

    expect(engine.getCaravanseraiCount()).toBe(1);
    expect(engine.getTradeCapacity()).toBe(4);
  });
});
