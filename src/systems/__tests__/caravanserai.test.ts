import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getBuildingType, getScaledCost, COST_SCALE_FACTOR } from '../../data/buildings.js';

const CARAVANSERAI_COST = getBuildingType('caravanserai')!.cost;

describe('Caravanserai building', () => {
  it('costs wood, stone, clay, paper, and bronze', () => {
    expect.assertions(2);
    const type = getBuildingType('caravanserai');

    expect(type).toBeDefined();
    expect(Object.keys(type!.cost).sort()).toEqual(['bronze', 'clay', 'paper', 'stone', 'wood']);
  });

  it('scales its cost the same way as every other building', () => {
    expect.assertions(6);
    const type = getBuildingType('caravanserai');

    if (!type) {
      throw new Error('The caravanserai is missing from the catalog.');
    }

    // getScaledCost always returns a filled Resource, so at count 0 we get
    // the base cost with all keys present (zeros filled in).
    const zeroCost = getScaledCost(type.cost, 0);
    expect(zeroCost.wood).toBe(type.cost.wood);
    expect(zeroCost.stone).toBe(type.cost.stone);
    expect(zeroCost.food).toBe(0);
    expect(getScaledCost(type.cost, 1).wood).toBe(Math.ceil(type.cost.wood! * COST_SCALE_FACTOR));
    expect(getScaledCost(type.cost, 1).stone).toBe(Math.ceil(type.cost.stone! * COST_SCALE_FACTOR));
    expect(getScaledCost(type.cost, 2).wood).toBe(Math.ceil(type.cost.wood! * COST_SCALE_FACTOR ** 2));
  });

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

  it('grants no job slots of its own', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      resources: { wood: 5000, stone: 5000, clay: 500, paper: 500, bronze: 500 },
      friendlyVillages: 1,
    }));

    const before = Object.entries(engine.getState().jobs)
      .map(([jobId, job]) => [jobId, job.capacity] as const);

    engine.addBuilding('caravanserai');
    engine.runTicks(20);

    const after = Object.entries(engine.getState().jobs)
      .map(([jobId, job]) => [jobId, job.capacity] as const);

    expect(engine.getState().buildingCounts['caravanserai']).toBe(1);
    expect(after).toEqual(before);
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
