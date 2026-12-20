import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { isResourceRevealedByVillageState } from '../engineLogic.js';

describe('coffee', () => {
  it('is revealed and tradable only once village 2 is friendly', () => {
    expect.assertions(4);
    const one = new GameEngine(createTestWorld({ friendlyVillages: 1 }));
    expect(isResourceRevealedByVillageState(one.getState(), 'coffee')).toBe(false);
    expect(one.hasTradePartner('coffee')).toBe(false);

    const two = new GameEngine(createTestWorld({ friendlyVillages: 2 }));
    expect(isResourceRevealedByVillageState(two.getState(), 'coffee')).toBe(true);
    expect(two.hasTradePartner('coffee')).toBe(true);
  });
});

describe('research lab', () => {
  const world = (academias: number) => createTestWorld({
    buildings: Array<string>(academias).fill('academia'),
    unlockedBuildings: ['research_lab'],
    researchedTechs: ['philosophy', 'steel_production', 'glassblowing', 'masonry', 'clay_making', 'research_lab'],
    resources: { steel: 100, glass: 200, concrete: 500, research: 5000 },
  });

  it('cannot outnumber the academias', () => {
    expect.assertions(4);
    const none = new GameEngine(world(0));
    expect(none.addBuilding('research_lab')).toBe(false);

    const one = new GameEngine(world(1));
    expect(one.addBuilding('research_lab')).toBe(true);
    expect(one.getBuildingBuildRemaining('research_lab')).toBe(0);
    expect(one.addBuilding('research_lab')).toBe(false);
  });
});
