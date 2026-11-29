import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TECHNOLOGIES } from '../../data/technologies.js';

describe('bronze_hoe technology', () => {
  it('the tech exists with the expected cost', () => {
    expect.assertions(2);
    const tech = TECHNOLOGIES.bronze_hoe;
    expect(tech).toBeDefined();
    expect(tech.researchCost).toBe(450);
  });

  it('gives each farm a second farmer slot once researched', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['farm', 'farm'],
      researchedTechs: ['writing', 'bronze_alloy'],
      resources: { research: 450 },
    }));

    // Before the tech: one slot per farm.
    expect(engine.getState().jobs['farmer']!.capacity).toBe(2);

    engine.researchTechnology('bronze_hoe');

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
      researchedTechs: ['writing', 'bronze_alloy', 'bronze_hoe'],
    }));

    expect(engine.getState().jobs['farmer']!.capacity).toBe(0);

    engine.addBuilding('farm');

    expect(engine.getState().jobs['farmer']!.capacity).toBe(2);
  });
});
