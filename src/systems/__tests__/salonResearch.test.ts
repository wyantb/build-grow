import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { isResourceRevealedByVillageState } from '../engineLogic.js';

describe('the victorian age', () => {
  it('holds the culture and research branch', () => {
    expect.assertions(1);
    const ids = Object.values(TECHNOLOGIES).filter((t) => t.period === 'victorian').map((t) => t.id);
    expect(ids.sort()).toEqual(
      ['diviner_dedication', 'learned_society', 'medicine', 'painting', 'research_lab', 'salon', 'salon_theatre', 'sculpture', 'shamanist_expansion_2', 'urban_rowhomes'],
    );
  });
});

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

  it('research assistants boost philosophers and researchers', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      workers: { research_assistant: 2, philosopher: 1, researcher: 1 },
      researchedTechs: ['research_lab'],
      resources: { paper: 100, clay: 100, discourse: 100 },
    }));

    for (const job of ['philosopher', 'researcher']) {
      expect(engine.getJobProductionBoosts(job, 'research').tool)
        .toBeCloseTo(1 + 2 * JOBS['research_assistant']!.boosts!.perWorker);
    }
  });
});

describe('salon of the theatre', () => {
  it('adds a second playwright slot to every theatre', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['theatre', 'theatre'],
      researchedTechs: ['drama', 'monuments', 'salon'],
      // The research is credited directly; the cost is above this world's cap.
      resources: { research: 20000 },
    }));

    expect(engine.getState().jobs['playwright']!.capacity).toBe(2);
    expect(engine.researchTechnology('salon_theatre')).toBe(true);
    expect(engine.getState().jobs['playwright']!.capacity).toBe(4);
  });
});
