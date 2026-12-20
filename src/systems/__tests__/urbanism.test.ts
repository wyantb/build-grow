import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';

/**
 * Urbanism unlocks the Insula, a dense residential block housing four
 * people. It costs concrete (from the Masonry chain) and a stage of plays,
 * so it lands firmly in the Roman era. See game_design/buildings.md.
 */
describe('urbanism and the insula', () => {

  it('an insula adds four housing once built', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['insula'],
      unlockedBuildings: ['insula'],
      researchedTechs: ['urbanism', 'masonry'],
      resources: { stone: 200, clay: 100, wood: 50, plays: 20, concrete: 20 },
    }));

    // City center base (5) + one insula (4) = 9.
    expect(engine.getPopulationCapacity()).toBe(9);
  });
});
