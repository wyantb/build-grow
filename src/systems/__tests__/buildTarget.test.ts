import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { COMPACTION_SOURCE_INFLUENCES } from '../../data/compaction.js';
import { MONUMENT_STEPS, getMonumentType } from '../../data/monuments.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { BUILDING_TYPES } from '../../data/buildings.js';
import { RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import { deserializePayload, serializeState } from '../saveSystem.js';

const FORGE = 'temple_of_the_grand_forge';

/** A world one step from finishing a Forge copy, with the stock to pay for several copies. */
const forgeWorld = (completed = 0) => {
  // Many copies of every storage building, so the Forge's later steps fit in storage.
  const storage = BUILDING_TYPES.filter((b) => b.storageBonus || b.storageBonusUpgrades)
    .flatMap((b) => Array.from({ length: 5000 }, () => b.id));
  const world = createTestWorld({ buildings: storage, researchedTechs: Object.keys(TECHNOLOGIES), monuments: { [FORGE]: completed } });
  world.monuments[FORGE] = { completed, progress: MONUMENT_STEPS - 1, building: false };

  return world;
};

/** Fill every resource in the Forge's bill to its stock limit so steps are always affordable. */
const stock = (engine: GameEngine) => {
  const resources = engine.getState().resources;
  for (const key of Object.keys(getMonumentType(FORGE)!.baseCost) as ResourceEnum[]) {
    resources[key] = RESOURCES[key]?.capped ? engine.getMaxStorage(key as never) : 1e15;
  }
};

describe('monument target', () => {
  it('starting with no target aims at one more copy and stops there', () => {
    expect.assertions(4);
    const engine = new GameEngine(forgeWorld(1));
    stock(engine);
    engine.setMonumentBuilding(FORGE, true);
    expect(engine.getMonumentTarget(FORGE)).toBe(2);
    engine.runTicks(1);
    expect(engine.getMonumentCompleted(FORGE)).toBe(2);
    expect(engine.isMonumentBuilding(FORGE)).toBe(false);
    expect(engine.getMonumentTarget(FORGE)).toBeNull();
  });

  it('a target at or below the finished copies is cleared, then Build aims at one more', () => {
    expect.assertions(4);
    const engine = new GameEngine(forgeWorld(2));
    expect(engine.setMonumentTarget(FORGE, 2)).toBeNull();
    engine.setMonumentTarget(FORGE, 99);
    expect(engine.getMonumentTarget(FORGE)).not.toBeNull();
    engine.setMonumentTarget(FORGE, null);
    engine.setMonumentBuilding(FORGE, true);
    expect(engine.getMonumentTarget(FORGE)).toBe(3);
    expect(engine.isMonumentBuilding(FORGE)).toBe(true);
  });

  it('a target set ahead of Build keeps the monument building copy after copy until reached', () => {
    expect.assertions(3);
    const engine = new GameEngine(forgeWorld(0));
    stock(engine);
    expect(engine.getMonumentMaxTarget(FORGE)).toBeGreaterThanOrEqual(1);
    engine.getState().monuments[FORGE]!.target = 2;
    engine.setMonumentBuilding(FORGE, true);
    engine.runTicks(1);
    expect(engine.isMonumentBuilding(FORGE)).toBe(true);
    // Finish the second copy.
    engine.getState().monuments[FORGE]!.progress = MONUMENT_STEPS - 1;
    stock(engine);
    engine.runTicks(1);
    expect([engine.getMonumentCompleted(FORGE), engine.isMonumentBuilding(FORGE)]).toEqual([2, false]);
  });

  it('holds a target above the storage-based maximum to the maximum', () => {
    expect.assertions(2);
    const engine = new GameEngine(forgeWorld(0));
    const max = engine.getMonumentMaxTarget(FORGE);
    expect(max).toBeGreaterThanOrEqual(1);
    expect(engine.setMonumentTarget(FORGE, max + 1000)).toBe(max);
  });

  it('offers no target when the next copy does not fit in storage', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({ researchedTechs: ['monuments'] }));
    expect(engine.getMonumentMaxTarget(FORGE)).toBe(0);
    expect(engine.setMonumentTarget(FORGE, 1)).toBeNull();
  });

  it('pausing keeps the target; unaffordable steps just wait', () => {
    expect.assertions(3);
    const engine = new GameEngine(forgeWorld(0));
    engine.getState().monuments[FORGE]!.target = 2;
    engine.setMonumentBuilding(FORGE, true);
    engine.setMonumentBuilding(FORGE, false);
    expect(engine.getMonumentTarget(FORGE)).toBe(2);
    engine.setMonumentBuilding(FORGE, true);
    engine.runTicks(2);
    expect(engine.getMonumentCompleted(FORGE)).toBe(0);
    expect(engine.getMonumentTarget(FORGE)).toBe(2);
  });

  it('is saved with the world and absent from a fresh one', () => {
    expect.assertions(2);
    const engine = new GameEngine(forgeWorld(0));
    engine.getState().monuments[FORGE]!.target = 2;
    const restored = deserializePayload(serializeState(engine.getState()));
    expect(restored.monuments[FORGE]?.target).toBe(2);
    expect(new GameEngine(createTestWorld()).getMonumentTarget(FORGE)).toBeNull();
  });
});

describe('compaction target', () => {
  const world = () => {
    const w = createTestWorld({
      population: 5,
      buildings: ['compactor_hut'],
      workers: { compactor: 1 },
      researchedTechs: ['influence_compaction'],
    });
    for (const key of COMPACTION_SOURCE_INFLUENCES) {w.resources[key] = 1e30;}
    w.compaction.progress = 0.9999;

    return w;
  };

  it('starting with no target aims at one more copy and stops there', () => {
    expect.assertions(4);
    const engine = new GameEngine(world());
    engine.setCompactionBuilding(true);
    expect(engine.getCompactionTarget()).toBe(1);
    engine.runTicks(5);
    expect(engine.getCompactionCompleted()).toBe(1);
    expect(engine.isCompactionBuilding()).toBe(false);
    expect(engine.getCompactionTarget()).toBeNull();
  });

  it('a target set ahead keeps compacting until it is reached', () => {
    expect.assertions(3);
    const engine = new GameEngine(world());
    engine.setCompactionTarget(2);
    engine.setCompactionBuilding(true);
    engine.runTicks(5);
    expect(engine.getCompactionCompleted()).toBe(1);
    expect(engine.isCompactionBuilding()).toBe(true);
    engine.getState().compaction.progress = 0.9999;
    engine.runTicks(5);
    expect([engine.getCompactionCompleted(), engine.isCompactionBuilding()]).toEqual([2, false]);
  });

  it('clears a target at or below the copies finished', () => {
    expect.assertions(1);
    const engine = new GameEngine(world());
    engine.getState().compaction.completed = 3;
    expect(engine.setCompactionTarget(3)).toBeNull();
  });
});
