import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TECHNOLOGIES } from '../../data/technologies.js';

describe('farm_houses technology — farmer job bonus', () => {
  it('the tech exists with the expected cost', () => {
    expect.assertions(2);
    const tech = TECHNOLOGIES.farm_houses;
    expect(tech).toBeDefined();
    expect(tech.researchCost).toBe(350);
  });

  it('gives each farm a second farmer slot once researched', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['farm', 'farm'],
      researchedTechs: ['bronze_alloy'],
      resources: { research: 350 },
    }));

    // Before the tech: one slot per farm.
    expect(engine.getState().jobs['farmer']!.capacity).toBe(2);

    engine.researchTechnology('farm_houses');

    // After the tech: two slots per farm.
    expect(engine.getState().jobs['farmer']!.capacity).toBe(4);
  });

  it('does not grant the extra slot before the tech is researched', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['farm', 'farm', 'farm'],
    }));

    expect(engine.getState().jobs['farmer']!.capacity).toBe(3);
  });

  it('newly built farms get the extra slot immediately when the tech is already researched', () => {
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['bronze_alloy', 'farm_houses'],
    }));

    expect(engine.getState().jobs['farmer']!.capacity).toBe(0);

    engine.addBuilding('farm');

    expect(engine.getState().jobs['farmer']!.capacity).toBe(2);
  });
});
