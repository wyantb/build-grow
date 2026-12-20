import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { STORIES } from '../../data/story.js';
import { createTestWorld } from './testWorld.js';
import { RESOURCES } from '../../data/resources.js';
import { JOBS } from '../../data/jobs.js';
import { getBuildingType } from '../../data/buildings.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { createInitialState } from '../../types/worldState.js';

describe('the glass production chain', () => {
  it('catalogs sand and glass with the spec values', () => {
    expect.assertions(8);
    expect(RESOURCES.sand.baseFactor).toBe(1.75);
    expect(RESOURCES.sand.baseRarity).toBe(2);
    expect(RESOURCES.sand.category).toBe('rawMaterial');
    expect(RESOURCES.sand.unlocksTech).toBe('glassblowing');

    expect(RESOURCES.glass.baseFactor).toBe(10.5);
    expect(RESOURCES.glass.baseRarity).toBe(5);
    expect(RESOURCES.glass.category).toBe('manufactured');
    expect(RESOURCES.glass.unlocksTech).toBe('glassblowing');
  });

  it('gates sand and glass storage behind glassblowing', () => {
    expect.assertions(4);
    // Without glassblowing researched, the cap is 0.
    const engine = new GameEngine(createTestWorld({
      researchedTechs: [],
      resources: { sand: 0, glass: 0 },
    }));
    expect(engine.getMaxStorage('sand')).toBe(0);
    expect(engine.getMaxStorage('glass')).toBe(0);

    // With glassblowing, the city-center base storage applies.
    const engineWithTech = new GameEngine(createTestWorld({
      researchedTechs: ['glassblowing'],
      resources: { sand: 0, glass: 0 },
    }));
    expect(engineWithTech.getMaxStorage('sand')).toBe(createInitialState().cityCenter.storage.sand);
    expect(engineWithTech.getMaxStorage('glass')).toBe(createInitialState().cityCenter.storage.glass);
  });

  it('produces sand from a sand miner and glass from a glassblower', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['glassblowing'],
      buildings: ['sand_quarry', 'glassworks'],
      workers: { sand_miner: 1, glassblower: 1 },
      resources: { sand: 0, glass: 0 },
    }));

    engine.runTicks(1);

    // sand_miner: +JOBS.sand_miner sand; glassblower: -0.45 sand, +0.15 glass
    expect(engine.getState().resources.sand).toBeCloseTo(JOBS['sand_miner']!.production.sand! - 0.45, 5);
    expect(engine.getState().resources.glass).toBeCloseTo(0.15, 5);
  });
});

describe('the observatory', () => {
  it('catalogs the astronomy tech behind masonry and manuscript_binding', () => {
    expect.assertions(3);
    expect(TECHNOLOGIES.astronomy.period).toBe('islamic_golden_age');
    expect(TECHNOLOGIES.astronomy.researchCost).toBe(4000);
    expect(TECHNOLOGIES.astronomy.prereqs).toEqual(['masonry', 'manuscript_binding']);
  });

  it('catalogs the glassblowing tech', () => {
    expect.assertions(3);
    expect(TECHNOLOGIES.glassblowing.period).toBe('roman');
    expect(TECHNOLOGIES.glassblowing.researchCost).toBe(3500);
    expect(TECHNOLOGIES.glassblowing.prereqs).toEqual(['masonry']);
  });

  it('costs stone, iron, concrete, glass, manuscript, and discourse, and grants research storage', () => {
    expect.assertions(3);
    const type = getBuildingType('observatory')!;
    expect(type.cost).toEqual({ stone: 150, iron: 40, concrete: 30, glass: 40, manuscript: 3, discourse: 5 });
    expect(type.storageBonus).toEqual({ research: 500 });
    expect(type.requiresTechs).toEqual(['astronomy']);
  });

  it('adds +500 research storage when built', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      resources: { stone: 150, iron: 40, concrete: 30, glass: 40, manuscript: 3, discourse: 5, research: 0 },
    }));
    const before = engine.getMaxStorage('research');
    expect(engine.addBuilding('observatory')).toBe(true);
    expect(engine.getMaxStorage('research')).toBe(before + 500);
  });

  it('records a story event on its first construction', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      resources: { stone: 150, iron: 40, concrete: 30, glass: 40, manuscript: 3, discourse: 5 },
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
      resources: { stone: 150, iron: 40, concrete: 30, glass: 40, manuscript: 3, discourse: 5 },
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
    Object.assign(engine.getState().resources, { stone: 150, iron: 40, concrete: 30, glass: 40, manuscript: 3, discourse: 5 });
    expect(engine.addBuilding('observatory')).toBe(true);
    expect(count()).toBe(1);
  });

  it('fires the first-rebirth beat once ever, on confirming a rebirth', () => {
    expect.assertions(5);
    const world = createTestWorld({
      researchedTechs: ['astronomy'],
      resources: { stone: 150, iron: 40, concrete: 30, glass: 40, manuscript: 3, discourse: 5 },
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

    expect(astroRates.research - baseRates.research).toBeCloseTo(0.15, 5);
    expect(astroRates.geo_knowledge - baseRates.geo_knowledge).toBeCloseTo(2.0, 5);
  });
});

describe('glass and observatory job stats', () => {
  it('assigns the sand miner to the sand quarry', () => {
    expect.assertions(1);
    expect(JOBS['sand_miner']!.buildingId).toBe('sand_quarry');
  });

  it('assigns the glassblower to the glassworks', () => {
    expect.assertions(1);
    expect(JOBS['glassblower']!.buildingId).toBe('glassworks');
  });

  it('assigns the astronomer to the observatory', () => {
    expect.assertions(1);
    expect(JOBS['astronomer']!.buildingId).toBe('observatory');
  });
});
