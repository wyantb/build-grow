import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getBuildingType } from '../../data/buildings.js';

/** The research storage a patronage tech adds per copy of a building. */
const patronageBonus = (buildingId: string, tech: string): number =>
  getBuildingType(buildingId)!.storageBonusUpgrades!.find((u) => u.requiresTech === tech)!.bonus.research!;

/**
 * The Patronage line: a gateway tech (patronage_system) unlocks three
 * follow-on techs that boost existing buildings. Patronize Paper Makers
 * adds a second paper_maker slot per paper mill via jobBonusUpgrades;
 * Patronize Library / Academia add research storage via
 * storageBonusUpgrades. See game_design/buildings.md.
 */
const urbanismPrereqs = [
  'farm_houses', 'iron_chisel', 'writing', 'drama', 'philosophy', 'masonry',
];

describe('the patronage line', () => {

  it('patronize_paper_makers adds a second paper_maker slot per paper mill', () => {
    expect.assertions(3);
    const without = new GameEngine(createTestWorld({
      buildings: ['paper_mill', 'paper_mill'],
      unlockedBuildings: ['paper_mill'],
      researchedTechs: [...urbanismPrereqs, 'urbanism', 'patronage_system', 'paper_making'],
      workers: { paper_maker: 2 },
      resources: { research: 5000 },
    }));

    // Two paper mills → two paper_maker slots before the tech.
    expect(without.getState().jobs['paper_maker']!.capacity).toBe(2);

    expect(without.researchTechnology('patronize_paper_makers')).toBe(true);

    // After: two mills × (1 base + 1 patronage) = four slots.
    expect(without.getState().jobs['paper_maker']!.capacity).toBe(4);
  });

  it('patronize_library adds research storage per library', () => {
    expect.assertions(2);
    const without = new GameEngine(createTestWorld({
      buildings: ['library', 'library'],
      unlockedBuildings: ['library'],
      researchedTechs: [...urbanismPrereqs, 'urbanism', 'patronage_system', 'writing'],
      resources: { research: 5000 },
    }));

    const before = without.getMaxStorage('research');

    expect(without.researchTechnology('patronize_library')).toBe(true);

    // After: the upgrade's bonus once per library.
    expect(without.getMaxStorage('research') - before)
      .toBe(2 * patronageBonus('library', 'patronize_library'));
  });

  it('patronize_academia adds research storage per academia', () => {
    expect.assertions(2);
    const without = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: [...urbanismPrereqs, 'urbanism', 'patronage_system', 'philosophy'],
      workers: { philosopher: 1 },
      resources: { research: 5000 },
    }));

    const before = without.getMaxStorage('research');

    expect(without.researchTechnology('patronize_academia')).toBe(true);

    // After: the upgrade's bonus once per academia.
    expect(without.getMaxStorage('research') - before)
      .toBe(patronageBonus('academia', 'patronize_academia'));
  });
});
