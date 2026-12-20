import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { STORIES } from '../../data/story.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { getBuildingType } from '../../data/buildings.js';

const OBSERVATORY_COST = getBuildingType('observatory')!.cost;

describe('the glass production chain', () => {

  it('produces sand from a sand miner and glass from a glassblower', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['glassblowing'],
      buildings: ['sand_quarry', 'glassworks'],
      workers: { sand_miner: 1, glassblower: 1 },
      resources: { sand: 0, glass: 0 },
    }));

    engine.runTicks(1);

    // sand_miner makes sand; the glassblower burns sand into glass.
    expect(engine.getState().resources.sand).toBeCloseTo(
      JOBS['sand_miner']!.production.sand! - JOBS['glassblower']!.consumption.sand!, 5);
    expect(engine.getState().resources.glass).toBeCloseTo(JOBS['glassblower']!.production.glass!, 5);
  });
});

describe('the observatory', () => {

  it('records a story event on its first construction', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      resources: { ...OBSERVATORY_COST },
    }));
    const storiesBefore = engine.getState().storyLog.filter((e) => e.type === 'story').length;

    expect(engine.addBuilding('observatory')).toBe(true);

    const storiesAfter = engine.getState().storyLog.filter((e) => e.type === 'story').length;
    expect(storiesAfter).toBe(storiesBefore + 1);
    expect(engine.getState().storyLog[0]!.autoShow).toBe(true);

    // A second observatory does not record another story event. The
    // observatory carries scaleFactor 3.75, so the second copy costs ~3.75×
    // the base; give plenty of every cost resource.
    engine.getState().resources.stone = 1000;
    engine.getState().resources.iron = 200;
    engine.getState().resources.concrete = 200;
    engine.getState().resources.glass = 200;
    engine.getState().resources.manuscript = 200;
    engine.getState().resources.discourse = 200;
    expect(engine.addBuilding('observatory')).toBe(true);
    expect(
      engine.getState().storyLog.filter((e) => e.type === 'story').length,
    ).toBe(storiesAfter);
  });

  it('fires its story once ever, under a fixed id, even after a rebirth', () => {
    expect.assertions(6);
    const world = createTestWorld({
      researchedTechs: ['astronomy'],
      resources: { ...OBSERVATORY_COST },
      monuments: { temple_of_the_grand_forge: 1 },
      gameTime: REBIRTH_SPRING_DAY_TIME,
    });
    const engine = new GameEngine(world);
    const count = () => engine.getStoryLog().filter((e) => e.id === STORIES.observatoryBuilt.id).length;

    expect(engine.addBuilding('observatory')).toBe(true);
    expect(count()).toBe(1);

    expect(engine.beginRebirth()).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);

    // The fresh world builds its own Observatory without a second beat.
    engine.getState().researchedTechnologies.push('astronomy');
    engine.getState().unlockedBuildings.push('observatory');
    Object.assign(engine.getState().resources, { ...OBSERVATORY_COST });
    expect(engine.addBuilding('observatory')).toBe(true);
    expect(count()).toBe(1);
  });

  it('fires the first-rebirth beat once ever, on confirming a rebirth', () => {
    expect.assertions(5);
    const world = createTestWorld({
      researchedTechs: ['astronomy'],
      resources: { ...OBSERVATORY_COST },
      monuments: { temple_of_the_grand_forge: 1 },
      gameTime: REBIRTH_SPRING_DAY_TIME,
    });
    const engine = new GameEngine(world);

    expect(engine.beginRebirth()).toBe(true);
    expect(engine.hasStoryEntry(STORIES.firstRebirth.id)).toBe(false);
    expect(engine.confirmRebirth()).toBe(true);
    expect(engine.hasStoryEntry(STORIES.firstRebirth.id)).toBe(true);

    expect(engine.getStoryLog().filter((e) => e.id === STORIES.firstRebirth.id)).toHaveLength(1);
  });

  it('produces research and geo_knowledge from an astronomer', () => {
    expect.assertions(2);
    // The astronomer adds +0.15 research and +2.0 geo_knowledge per tick on
    // top of whatever the population already generates, so compare against
    // an identical world with no astronomer rather than asserting an
    // absolute amount (the population's base research varies by species).
    const base = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['observatory'],
      workers: {},
      resources: { research: 0, geo_knowledge: 0 },
    }));
    const withAstronomer = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['observatory'],
      workers: { astronomer: 1 },
      resources: { research: 0, geo_knowledge: 0, discourse: 100 },
    }));

    const baseRates = base.getTickRates();
    const astroRates = withAstronomer.getTickRates();

    expect(astroRates.research - baseRates.research).toBeCloseTo(JOBS['astronomer']!.production.research!, 5);
    expect(astroRates.geo_knowledge - baseRates.geo_knowledge)
      .toBeCloseTo(JOBS['astronomer']!.production.geo_knowledge!, 5);
  });
});
