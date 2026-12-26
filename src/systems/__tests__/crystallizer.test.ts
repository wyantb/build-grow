import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getManaCaptures } from '../manaSystem.js';
import { EQUIPMENT_SKILL_ID } from '../../data/equipment.js';
import { JOBS } from '../../data/jobs.js';
import { getTechnology } from '../../data/technologies.js';
import { getAetherFloorCost } from '../../data/mana.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import type { WorldState } from '../../types/worldState.js';

const crystalWorld = (overrides: { pool?: number; floor?: number; workers?: number; equipment?: Record<string, number> } = {}): WorldState => {
  const world = createTestWorld({
    population: 10,
    buildings: ['crystallization_hall'],
    researchedTechs: ['aether_crystallization'],
    skills: ['mana_knowledge'],
    workers: { crystallizer: overrides.workers ?? 2 },
  });
  world.worldMana = overrides.pool ?? 100;
  world.aetherFloor = overrides.floor ?? 0;
  world.lastPulseTime = 1e9;
  world.equipment = { ...(overrides.equipment ?? {}) };

  return world;
};

const crystalRate = (engine: GameEngine): number => engine.getTickRates().aether_crystals;

describe('the Aether Crystallizer chain', () => {

  it('cannot be researched without the equipment, and stops at the number worn', () => {
    expect.assertions(4);
    const world = createTestWorld({ researchedTechs: [...getTechnology('aether_crystallization')!.prereqs], skills: ['mana_knowledge'], resources: { research: 1e9 } });
    const none = new GameEngine(world);

    expect(none.canResearch('aether_crystallization')).toBe(false);

    world.equipment = { aether_crystallizer: 1 };
    const one = new GameEngine(world);

    expect(one.canResearch('aether_crystallization')).toBe(true);
    one.researchTechnology('aether_crystallization');
    expect(one.canResearch('aether_crystallization')).toBe(false);

    one.getState().equipment['aether_crystallizer'] = 2;

    expect(one.canResearch('aether_crystallization')).toBe(true);
  });

  it('forms crystals in proportion to the aether captured, with no minimum', () => {
    expect.assertions(3);
    const thin = new GameEngine(crystalWorld({ pool: 5 }));
    const rich = new GameEngine(crystalWorld({ pool: 500 }));
    const captured = (engine: GameEngine): number => getManaCaptures(engine.getState()).get('crystallizer')!;

    expect(crystalRate(thin)).toBeGreaterThan(0);
    expect(crystalRate(thin) / captured(thin)).toBeCloseTo(JOBS['crystallizer']!.production.aether_crystals!, 6);
    expect(crystalRate(rich) / captured(rich)).toBeCloseTo(crystalRate(thin) / captured(thin), 6);
  });

  it('draws on the pool plus the floor, and never draws the floor down', () => {
    expect.assertions(4);
    const engine = new GameEngine(crystalWorld({ pool: 0, floor: 30 }));
    const captured = getManaCaptures(engine.getState()).get('crystallizer')!;

    expect(captured).toBeCloseTo(JOBS['crystallizer']!.aetherPull! * 2 * 30, 6);

    engine.runTicks(TICKS_PER_SECOND * 600);

    expect(engine.getState().aetherFloor).toBe(30);
    expect(engine.getState().worldMana).toBe(0);
    expect(engine.getState().resources.aether_crystals).toBeGreaterThan(0);
  });

  it('prices each buy by its tier of five, then steeper past 40', () => {
    expect.assertions(5);
    expect(getAetherFloorCost(0)).toBe(0);
    expect(getAetherFloorCost(6) - getAetherFloorCost(5)).toBe(4);
    expect(getAetherFloorCost(41) - getAetherFloorCost(40)).toBeGreaterThan(getAetherFloorCost(40) - getAetherFloorCost(39));
    expect(getAetherFloorCost(42) - getAetherFloorCost(41)).toBeGreaterThan(1.2 * (getAetherFloorCost(41) - getAetherFloorCost(40)));
    expect(getAetherFloorCost(31) - getAetherFloorCost(30)).toBeGreaterThan(getAetherFloorCost(2) - getAetherFloorCost(1));
  });
});

describe('spending crystals at time travel', () => {
  const travelWorld = (crystals: number): GameEngine => {
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      skills: [EQUIPMENT_SKILL_ID, 'mana_knowledge'],
      resources: { aether_crystals: crystals },
    }));
    engine.getState().prestige.compactionDone = true;
    engine.getState().prestige.faithPower = 5;

    return engine;
  };

  it('refuses the equipment without the village 5 skill', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      skills: [EQUIPMENT_SKILL_ID],
    }));
    engine.getState().prestige.compactionDone = true;
    engine.beginRebirth();
    engine.getState().pendingRebirth!.compactedInfluence = 2;

    expect(engine.setEquipmentAllocation('aether_crystallizer', 1)).toBe(false);
  });

  it('carries the crystals through, less the floor bought', () => {
    expect.assertions(4);
    const engine = travelWorld(1000);
    engine.beginRebirth();

    expect(engine.setAetherFloor(30)).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);
    expect(engine.getState().aetherFloor).toBe(30);
    expect(engine.getState().resources.aether_crystals).toBe(1000 - getAetherFloorCost(30));
  });

  it('refuses a floor the crystals cannot pay for', () => {
    expect.assertions(2);
    const engine = travelWorld(100);
    engine.beginRebirth();

    expect(engine.setAetherFloor(30)).toBe(false);
    expect(engine.setAetherFloor(-1)).toBe(false);
  });

  it('carries unspent crystals when no floor is bought', () => {
    expect.assertions(2);
    const engine = travelWorld(77);
    engine.beginRebirth();
    engine.confirmRebirth();

    expect(engine.getState().resources.aether_crystals).toBe(77);
    expect(engine.getState().aetherFloor).toBe(0);
  });
});
