import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { FAITH_BUYS } from '../../data/faithBuys.js';
import { getBuildingType, getBuildingScaledCost } from '../../data/buildings.js';
import { BUILDING_QUEUE_CAP, isQueuedBuildingOverCapState } from '../engineLogic.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { createTestWorld, type WorldOverrides } from './testWorld.js';

const HUT = 'hut';
const FARM = 'farm';
const hutCost = (count: number) => getBuildingScaledCost(getBuildingType(HUT)!, count, new Set());
const farmCost = (count: number) => getBuildingScaledCost(getBuildingType(FARM)!, count, new Set());

const queueEngine = (overrides: WorldOverrides = {}): GameEngine =>
  new GameEngine(createTestWorld({
    skills: ['building_queue'],
    unlockedBuildings: [HUT, FARM],
    ...overrides,
  }));

describe('Building Queue buy', () => {
  it('grants the hidden skill that opens the queue', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({ skills: [] }));
    engine.getState().prestige.faithPower = FAITH_BUYS.building_queue.cost;
    expect(engine.hasSkill('building_queue')).toBe(false);
    expect(engine.purchaseFaithBuy('building_queue')).toBe(true);
    expect(engine.hasSkill('building_queue')).toBe(true);
  });
});

describe('tab label settings', () => {
  it('turns on shorter tab labels with the buy, and leaves them changeable', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({ skills: [] }));
    engine.getState().prestige.faithPower = FAITH_BUYS.building_queue.cost;
    expect(engine.getState().settings.shortTabLabels).toBe(false);
    engine.purchaseFaithBuy('building_queue');
    expect(engine.getState().settings.shortTabLabels).toBe(true);
    engine.setShortTabLabels(false);
    expect(engine.getState().settings.shortTabLabels).toBe(false);
  });

  it('defaults the resource tab icons on, including for a save without the setting', () => {
    expect.assertions(2);
    const engine = queueEngine();
    expect(engine.getState().settings.resourceTabIcons).toBe(true);
    const payload = serializeState(engine.getState()) as unknown as Record<string, unknown>;
    delete (payload['settings'] as Record<string, unknown>)['resourceTabIcons'];
    delete (payload['settings'] as Record<string, unknown>)['shortTabLabels'];
    const loaded = deserializePayload(payload as unknown as ReturnType<typeof serializeState>);
    expect([loaded.settings.resourceTabIcons, loaded.settings.shortTabLabels]).toEqual([true, false]);
  });
});

describe('building queue', () => {
  it('queues repeats of a building and refuses entries without the skill', () => {
    expect.assertions(3);
    const engine = queueEngine();
    engine.queueBuilding(HUT);
    engine.queueBuilding(HUT);
    expect(engine.getBuildingQueue()).toEqual([HUT, HUT]);

    const plain = new GameEngine(createTestWorld({ skills: [], unlockedBuildings: [HUT] }));
    expect(plain.queueBuilding(HUT)).toBe(false);
    expect(plain.getBuildingQueue()).toEqual([]);
  });

  it('holds at most the queue cap', () => {
    expect.assertions(2);
    const engine = queueEngine();
    for (let i = 0; i < BUILDING_QUEUE_CAP; i++) {engine.queueBuilding(HUT);}
    expect(engine.getBuildingQueue()).toHaveLength(BUILDING_QUEUE_CAP);
    expect(engine.queueBuilding(HUT)).toBe(false);
  });

  it('removes one entry by position and clears the lot', () => {
    expect.assertions(3);
    const engine = queueEngine();
    engine.queueBuilding(HUT);
    engine.queueBuilding(FARM);
    engine.queueBuilding(HUT);
    engine.dequeueBuilding(0);
    expect(engine.getBuildingQueue()).toEqual([FARM, HUT]);
    expect(engine.dequeueBuilding(5)).toBe(false);
    engine.clearBuildingQueue();
    expect(engine.getBuildingQueue()).toEqual([]);
  });

  it('builds the front entry once it is paid for, repeats one at a time', () => {
    expect.assertions(3);
    const first = hutCost(0);
    const engine = queueEngine({ resources: first });
    engine.queueBuilding(HUT);
    engine.queueBuilding(HUT);
    engine.runTicks(1);
    expect(engine.getState().buildingCounts[HUT]).toBe(1);
    expect(engine.getBuildingQueue()).toEqual([HUT]);
    engine.runTicks(1);
    expect(engine.getState().buildingCounts[HUT]).toBe(1);
  });

  it('front-first order waits behind an unaffordable head', () => {
    expect.assertions(2);
    const engine = queueEngine({ resources: { wood: farmCost(0).wood ?? 0 } });
    engine.getState().resources.stone = 0;
    engine.queueBuilding(HUT);
    engine.queueBuilding(FARM);
    engine.runTicks(1);
    expect(engine.getState().buildingCounts[FARM] ?? 0).toBe(0);
    expect(engine.getBuildingQueue()).toEqual([HUT, FARM]);
  });

  it('any-order builds a later entry the head blocks', () => {
    expect.assertions(2);
    const engine = queueEngine({ resources: { wood: farmCost(0).wood ?? 0 } });
    engine.getState().resources.stone = 0;
    engine.queueBuilding(HUT);
    engine.queueBuilding(FARM);
    engine.setBuildingQueueAnyOrder(true);
    engine.runTicks(1);
    expect(engine.getState().buildingCounts[FARM]).toBe(1);
    expect(engine.getBuildingQueue()).toEqual([HUT]);
  });

  it('keeps the order setting only with the skill', () => {
    expect.assertions(2);
    const plain = new GameEngine(createTestWorld({ skills: [] }));
    plain.setBuildingQueueAnyOrder(true);
    expect(plain.getBuildingQueueAnyOrder()).toBe(false);
    const engine = queueEngine();
    engine.setBuildingQueueAnyOrder(true);
    expect(engine.getBuildingQueueAnyOrder()).toBe(true);
  });

  it('is saved with the world, order setting included', () => {
    expect.assertions(2);
    const engine = queueEngine();
    engine.queueBuilding(HUT);
    engine.setBuildingQueueAnyOrder(true);
    const next = deserializePayload(serializeState(engine.getState()));
    expect(next.buildingQueue).toEqual([HUT]);
    expect(next.settings.buildingQueueAnyOrder).toBe(true);
  });

  it('loads a save written before the queue existed', () => {
    expect.assertions(2);
    const payload = serializeState(queueEngine().getState()) as unknown as Record<string, unknown>;
    delete payload['buildingQueue'];
    delete (payload['settings'] as Record<string, unknown>)['buildingQueueAnyOrder'];
    const loaded = deserializePayload(payload as unknown as ReturnType<typeof serializeState>);
    expect(loaded.buildingQueue).toEqual([]);
    expect(loaded.settings.buildingQueueAnyOrder).toBe(false);
  });

  it('flags an entry whose cost a storage cap cannot hold', () => {
    expect.assertions(2);
    const engine = queueEngine();
    engine.queueBuilding(HUT);
    const state = engine.getState();
    expect(isQueuedBuildingOverCapState(state, 0)).toBe(false);
    state.buildingQueue = Array.from({ length: BUILDING_QUEUE_CAP }, () => HUT);
    // Far enough up the scale, a copy costs more than the stock can ever hold.
    state.buildingCounts[HUT] = 200;
    expect(isQueuedBuildingOverCapState(state, BUILDING_QUEUE_CAP - 1)).toBe(true);
  });
});
