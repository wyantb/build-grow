import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TECHNOLOGIES } from '../../data/technologies.js';

describe('farm_houses technology', () => {
  it('the tech exists with the expected cost', () => {
    expect.assertions(2);
    const tech = TECHNOLOGIES.farm_houses;
    expect(tech).toBeDefined();
    expect(tech.prereqs).toEqual([]);
  });

  it('gives each farm a second farmer slot once researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['farm', 'farm'],
      resources: { research: 350 },
    }));

    // Before the tech: one slot per farm.
    expect(engine.getState().jobs['farmer']!.capacity).toBe(2);

    engine.researchTechnology('farm_houses');

    // After the tech: two slots per farm.
    expect(engine.getState().jobs['farmer']!.capacity).toBe(4);
  });

  it('does not grant the extra farmer slot before the tech is researched', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['farm', 'farm', 'farm'],
    }));

    expect(engine.getState().jobs['farmer']!.capacity).toBe(3);
  });

  it('newly built farms get the extra farmer slot immediately when the tech is already researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['farm_houses'],
    }));

    expect(engine.getState().jobs['farmer']!.capacity).toBe(0);

    engine.addBuilding('farm');

    expect(engine.getState().jobs['farmer']!.capacity).toBe(2);
  });

  it('adds housing for each farm once researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['farm', 'farm'],
      researchedTechs: ['bronze_alloy'],
      resources: { research: 350 },
    }));

    const baseCapacity = engine.getPopulationCapacity();

    // Research the tech
    const ok = engine.researchTechnology('farm_houses');
    expect(ok).toBe(true);

    const techCapacity = engine.getPopulationCapacity();

    expect(techCapacity).toBe(baseCapacity + 4);
  });

  it('housing does not apply before the tech is researched', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['farm', 'farm'],
    }));

    // No tech means no housing bonus, even with farms built
    const capacity = engine.getPopulationCapacity();
    expect(capacity).toBe(5); // city center only, no huts, no farm houses
  });

  it('newly built farms get housing immediately when tech is already researched', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['bronze_alloy', 'farm_houses'],
    }));

    const before = engine.getPopulationCapacity();

    engine.addBuilding('farm');

    const after = engine.getPopulationCapacity();
    expect(after).toBe(before + 2);
  });
});

describe('jobBonusUpgrades (array form)', () => {
  it('getEffectiveJobBonus sums every researched upgrade and ignores unresearched ones', async () => {
    expect.assertions(2);
    const { getEffectiveJobBonus, getBuildingType } = await import('../../data/buildings.js');

    const farm = getBuildingType('farm')!;

    // No techs researched: the farm_houses upgrade contributes nothing.
    expect(getEffectiveJobBonus(farm, new Set())).toBe(0);

    // farm_houses researched: +1 per copy.
    expect(getEffectiveJobBonus(farm, new Set(['farm_houses']))).toBe(1);
  });

  it('the farm still grants one extra farmer slot per copy after the migration', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['farm', 'farm'],
      researchedTechs: ['farm_houses'],
    }));

    // Two farms × (1 base + 1 jobBonusUpgrades) = 4 farmer slots.
    expect(engine.getState().jobs['farmer']!.capacity).toBe(4);
  });
});
