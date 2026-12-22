import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { MONUMENT_STEPS } from '../../data/monuments.js';
import { ROCKET } from '../../data/rocket.js';
import { STORIES } from '../../data/story.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import type { ResourceEnum } from '../../data/resources.js';

const FIRST = ROCKET.stages[0]!;
const SECOND = ROCKET.stages[1]!;

/** The techs that open storage for the resources in the rocket's bills. */
const STORAGE_TECHS = ['bronze_alloy', 'iron_smelting', 'steel_production', 'zinc_supply', 'steam_parts', 'glassblowing', 'masonry', 'aether_infusion', 'steel_infuser'];

/** A world with the rocket unlocked, every bill and the launch bill in stock, and storage to match. */
const rocketWorld = () => {
  const world = createTestWorld({ researchedTechs: [...ROCKET.requiresTechs, ...STORAGE_TECHS] });
  const bills = [...ROCKET.stages.map((stage) => stage.cost), ROCKET.launchCost];

  for (const bill of bills) {
    for (const [key, amount] of Object.entries(bill)) {
      const resource = key as ResourceEnum;
      world.resources[resource] = Math.max(world.resources[resource], amount * 2);
      world.cityCenter.storage[resource as keyof typeof world.cityCenter.storage] = 1e9;
    }
  }

  return world;
};

describe('rocket', () => {
  it('is unlocked by its tech, which needs the oil drill, the oil tank and the steel infuser techs', () => {
    expect.assertions(5);

    const tech = TECHNOLOGIES.rocketry;

    for (const prereq of ['drill_oil', 'secure_energy_storage', 'steel_infuser']) {
      expect(tech.prereqs).toContain(prereq);
    }

    expect(new GameEngine(createTestWorld()).isRocketAvailable()).toBe(false);
    expect(new GameEngine(rocketWorld()).isRocketAvailable()).toBe(true);
  });

  it('keeps every stage locked until the stage before it is finished', () => {
    expect.assertions(4);

    const world = rocketWorld();
    const engine = new GameEngine(world);

    expect(engine.isRocketStageUnlocked(FIRST.id)).toBe(true);
    expect(engine.isRocketStageUnlocked(SECOND.id)).toBe(false);
    expect(engine.getRocketStageStatus(SECOND.id)).toBe('locked');

    world.rocket.stages[FIRST.id]!.progress = MONUMENT_STEPS;
    expect(engine.isRocketStageUnlocked(SECOND.id)).toBe(true);
  });

  it('buys one step per tick only when the stock covers the whole step', () => {
    expect.assertions(4);

    const world = rocketWorld();
    const engine = new GameEngine(world);
    const [key, total] = Object.entries(FIRST.cost)[0] as [ResourceEnum, number];
    const step = total / MONUMENT_STEPS;

    engine.setRocketBuilding(true);
    engine.runTicks(3);
    expect(engine.getRocketStageProgress(FIRST.id)).toBe(3);

    // Stock short of one step of one resource: nothing is bought or spent.
    world.resources[key] = step * 0.5;
    const before = { ...world.resources };
    engine.runTicks(1);
    expect(engine.getRocketStageProgress(FIRST.id)).toBe(3);
    expect(engine.getRocketStageStatus(FIRST.id)).toBe('waiting');
    expect(world.resources.steam_parts).toBeGreaterThanOrEqual(before.steam_parts - 1e-6);
  });

  it('advances into the next stage on its own, with the switch staying on', () => {
    expect.assertions(5);

    const engine = new GameEngine(rocketWorld());

    engine.setRocketBuilding(true);
    engine.runTicks(MONUMENT_STEPS + 3);

    expect(engine.isRocketStageDone(FIRST.id)).toBe(true);
    expect(engine.getRocketStageProgress(FIRST.id)).toBe(MONUMENT_STEPS);
    expect(engine.isRocketBuilding()).toBe(true);
    expect(engine.getRocketStageProgress(SECOND.id)).toBeGreaterThan(0);
    expect(engine.getRocketStageStatus(SECOND.id)).toBe('building');
  });

  it('waits on an unaffordable step without switching off, then resumes', () => {
    expect.assertions(4);

    const world = rocketWorld();
    const engine = new GameEngine(world);
    const [key, total] = Object.entries(FIRST.cost)[0] as [ResourceEnum, number];
    const saved = world.resources[key];

    engine.setRocketBuilding(true);
    world.resources[key] = total / MONUMENT_STEPS * 0.5;
    engine.runTicks(5);

    expect(engine.getRocketStageProgress(FIRST.id)).toBe(0);
    expect(engine.isRocketBuilding()).toBe(true);
    expect(engine.getRocketStageStatus(FIRST.id)).toBe('waiting');

    world.resources[key] = saved;
    engine.runTicks(2);
    expect(engine.getRocketStageProgress(FIRST.id)).toBe(2);
  });

  it('stays on, reading Storage too small, when the next stage\'s step does not fit storage', () => {
    expect.assertions(3);

    const world = rocketWorld();
    const engine = new GameEngine(world);
    // The second stage's research step is larger than the research storage.
    world.rocket.stages[FIRST.id]!.progress = MONUMENT_STEPS;
    world.cityCenter.storage.research = 0;
    world.resources.research = 1e9;

    expect(engine.setRocketBuilding(true)).toBe(false);

    world.rocket.building = true;
    engine.runTicks(3);

    expect(engine.getRocketStageStatus(SECOND.id)).toBe('storage');
    expect(world.rocket.building).toBe(true);
  });

  it('switches off when the last stage finishes, and resumes at the first unfinished stage', () => {
    expect.assertions(5);

    const world = rocketWorld();
    const engine = new GameEngine(world);

    engine.setRocketBuilding(true);
    engine.runTicks(10);
    engine.setRocketBuilding(false);
    expect(engine.getRocketStageProgress(FIRST.id)).toBe(10);

    engine.runTicks(5);
    expect(engine.getRocketStageProgress(FIRST.id)).toBe(10);

    for (const stage of ROCKET.stages.slice(0, -1)) {world.rocket.stages[stage.id]!.progress = MONUMENT_STEPS;}
    engine.setRocketBuilding(true);
    engine.runTicks(MONUMENT_STEPS + 2);

    expect(engine.isRocketBuilt()).toBe(true);
    expect(engine.isRocketBuilding()).toBe(false);
    expect(engine.setRocketBuilding(true)).toBe(false);
  });

  it('launches only with every stage built and the launch bill held, and spends it', () => {
    expect.assertions(6);

    const world = rocketWorld();
    const engine = new GameEngine(world);

    expect(engine.launchRocket()).toBe(false);

    for (const stage of ROCKET.stages) {world.rocket.stages[stage.id]!.progress = MONUMENT_STEPS;}

    const [key, amount] = Object.entries(ROCKET.launchCost)[0] as [ResourceEnum, number];
    world.resources[key] = amount - 1;
    expect(engine.canLaunchRocket()).toBe(false);

    world.resources[key] = amount + 100;
    expect(engine.launchRocket()).toBe(true);
    expect(world.resources[key]).toBeCloseTo(100);
    expect(engine.isRocketLaunched()).toBe(true);
    expect(engine.hasStoryEntry(STORIES.rocketLaunch.id)).toBe(true);
  });

  it('does not launch twice, and survives a save round trip', () => {
    expect.assertions(3);

    const world = rocketWorld();
    for (const stage of ROCKET.stages) {world.rocket.stages[stage.id]!.progress = MONUMENT_STEPS;}

    const engine = new GameEngine(world);
    engine.launchRocket();
    expect(engine.launchRocket()).toBe(false);

    const loaded = deserializePayload(JSON.parse(JSON.stringify(serializeState(engine.getState()))));
    expect(loaded.rocket.launched).toBe(true);
    expect(loaded.rocket.stages[FIRST.id]!.progress).toBe(MONUMENT_STEPS);
  });

  it('loads a save without rocket progress as unbuilt', () => {
    expect.assertions(2);

    const payload = JSON.parse(JSON.stringify(serializeState(new GameEngine(createTestWorld()).getState())));
    delete payload.rocket;
    const loaded = deserializePayload(payload);

    expect(loaded.rocket.launched).toBe(false);
    expect(loaded.rocket.stages[FIRST.id]!.progress).toBe(0);
  });

  it('counts the stage the player is on, the launch being the last', () => {
    expect.assertions(3);

    const world = rocketWorld();
    const engine = new GameEngine(world);

    expect(engine.getRocketStageNumber()).toBe(1);

    world.rocket.stages[FIRST.id]!.progress = MONUMENT_STEPS;
    expect(engine.getRocketStageNumber()).toBe(2);

    for (const stage of ROCKET.stages) {world.rocket.stages[stage.id]!.progress = MONUMENT_STEPS;}
    expect(engine.getRocketStageNumber()).toBe(ROCKET.stages.length + 1);
  });
});
