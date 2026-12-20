import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getManaCaptures } from '../manaSystem.js';
import { getBuildingType, getBuildingCap } from '../../data/buildings.js';
import { EQUIPMENT, EQUIPMENT_SKILL_ID, getEquipmentCost } from '../../data/equipment.js';
import { JOBS } from '../../data/jobs.js';
import { getAetherFloorCost, isBoostableDistrict } from '../../data/mana.js';
import { RESOURCES } from '../../data/resources.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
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
  it('puts the compactor hut, scrying pavilion, infusion chamber and hall in the Mystic Circle', () => {
    expect.assertions(4);
    expect(getBuildingType('compactor_hut')?.category).toBe('Mystic Circle');
    expect(getBuildingType('scrying_pavilion')?.category).toBe('Mystic Circle');
    expect(getBuildingType('infusion_chamber')?.category).toBe('Mystic Circle');
    expect(getBuildingType('crystallization_hall')?.category).toBe('Mystic Circle');
  });

  it('is never a district the shaman boosts', () => {
    expect.assertions(1);
    expect(isBoostableDistrict('Mystic Circle')).toBe(false);
  });

  it('is a compacted influence equipment locked by the village 5 skill', () => {
    expect.assertions(3);
    expect(getEquipmentCost('aether_crystallizer')).toBeGreaterThan(0);
    expect(EQUIPMENT['aether_crystallizer'].requiresSkills).toEqual(['mana_knowledge']);
    expect(RESOURCES.aether_crystals.capped).toBe(false);
  });

  it('unlocks an infinite Fusion Age tech whose level the equipment caps', () => {
    expect.assertions(5);
    const tech = TECHNOLOGIES.aether_crystallization;

    expect(tech.researchCost).toBeGreaterThan(0);
    expect(tech.period).toBe('fusion_age');
    expect(tech.infinite).toBe(true);
    expect(tech.requiresEquipment).toEqual(['aether_crystallizer']);
    expect(tech.levelCapEquipment).toBe('aether_crystallizer');
  });

  it('cannot be researched without the equipment, and stops at the number worn', () => {
    expect.assertions(4);
    const world = createTestWorld({ researchedTechs: ['divination_oil'], skills: ['mana_knowledge'], resources: { research: 1e9 } });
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

  it('allows as many halls as the tech has levels, and gives each two crystallizers', () => {
    expect.assertions(3);
    const engine = new GameEngine(crystalWorld());

    expect(getBuildingCap(getBuildingType('crystallization_hall')!, new Set(engine.getState().researchedTechnologies), engine.getState().buildingCounts, engine.getState().techLevels)).toBe(1);
    expect(engine.getState().jobs['crystallizer']!.capacity)
      .toBe(1 + getBuildingType('crystallization_hall')!.extraJobSlots!['crystallizer']!);
    expect(getBuildingType('crystallization_hall')?.housingBonus).toBeUndefined();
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

  it('prices the floor at least 2 crystals a point, steeper as it grows', () => {
    expect.assertions(3);
    expect(getAetherFloorCost(0)).toBe(0);
    expect(getAetherFloorCost(31) - getAetherFloorCost(30)).toBeGreaterThan(getAetherFloorCost(2) - getAetherFloorCost(1));
    expect(getAetherFloorCost(1)).toBeGreaterThanOrEqual(2);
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

  it('buys the equipment for 2 compacted influence a copy', () => {
    expect.assertions(4);
    const engine = travelWorld(0);
    engine.beginRebirth();
    engine.getState().pendingRebirth!.compactedInfluence = 3;

    expect(engine.setEquipmentAllocation('aether_crystallizer', 1)).toBe(true);
    expect(engine.getUnallocatedCompactedInfluence()).toBe(1);
    expect(engine.setEquipmentAllocation('aether_crystallizer', 2)).toBe(false);
    expect(engine.confirmRebirth()).toBe(false);
  });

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
    const engine = travelWorld(200);
    engine.beginRebirth();

    expect(engine.setAetherFloor(30)).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);
    expect(engine.getState().aetherFloor).toBe(30);
    expect(engine.getState().resources.aether_crystals).toBe(200 - getAetherFloorCost(30));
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
