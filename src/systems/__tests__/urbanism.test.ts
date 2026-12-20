import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { getBuildingType } from '../../data/buildings.js';

/**
 * Urbanism unlocks the Insula, a dense residential block housing four
 * people. It costs concrete (from the Masonry chain) and a stage of plays,
 * so it lands firmly in the Roman era. See game_design/buildings.md.
 */
describe('urbanism and the insula', () => {
  it('urbanism sits in the Roman period behind farm_houses, iron_chisel, masonry and philosophy', () => {
    expect.assertions(3);
    const tech = TECHNOLOGIES.urbanism;
    expect(tech).toBeDefined();
    expect(tech.period).toBe('roman');
    expect(tech.prereqs).toEqual(['farm_houses', 'iron_chisel', 'masonry', 'philosophy']);
  });

  it('the insula costs concrete, plays, stone, clay and wood', () => {
    expect.assertions(3);
    const insula = getBuildingType('insula')!;
    expect(Object.keys(insula.cost).sort()).toEqual(['clay', 'concrete', 'plays', 'stone', 'wood']);
    expect(insula.housingBonus).toBeGreaterThan(0);
    expect(insula.requiresTechs).toEqual(['urbanism']);
  });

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

  it('the insula is unlocked by researching urbanism, not before', () => {
    expect.assertions(2);
    // urbanism's prereqs: farm_houses, iron_chisel, philosophy (which needs
    // writing + drama). masonry is its own line; give both so the insula's
    // concrete cost is also reachable.
    const prereqs = ['farm_houses', 'iron_chisel', 'writing', 'drama', 'philosophy', 'masonry'];
    const before = new GameEngine(createTestWorld({
      researchedTechs: prereqs,
      resources: { research: 1200 },
    }));
    expect(before.getState().unlockedBuildings).not.toContain('insula');

    before.researchTechnology('urbanism');
    expect(before.getState().unlockedBuildings).toContain('insula');
  });
});
