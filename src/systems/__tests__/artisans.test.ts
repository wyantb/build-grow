import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import { TECHNOLOGIES, TECH_PERIODS } from '../../data/technologies.js';
import { getBuildingType } from '../../data/buildings.js';
import { MONUMENTS, MONUMENT_STEPS, getMonumentType } from '../../data/monuments.js';

const MUSE = 'temple_of_the_muse';
const muse = getMonumentType(MUSE)!;

/** Techs whose storage gates the artisan's inputs and outputs. */
const artisanTechs = ['artisans', 'drama', 'glassblowing', 'zinc_supply'];

const artisanWorld = (workers = 1) => createTestWorld({
  buildings: ['artisan_workshop'],
  unlockedBuildings: ['artisan_workshop'],
  researchedTechs: artisanTechs,
  workers: { artisan: workers },
  resources: { wood: 100, brass: 100, glass: 100, plays: 100 },
});

describe('the Artisans tech', () => {
  it('needs Zinc Supply and Dramatic Works, and is never earlier than either', () => {
    expect.assertions(4);
    const tech = TECHNOLOGIES.artisans;
    expect(tech.prereqs).toEqual(expect.arrayContaining(['zinc_supply', 'dramatic_works']));
    for (const prereq of ['zinc_supply', 'dramatic_works'] as const) {
      expect(TECH_PERIODS[tech.period].order).toBeGreaterThanOrEqual(TECH_PERIODS[TECHNOLOGIES[prereq].period].order);
    }
    expect(TECHNOLOGIES.zinc_supply.period).toBe('belle_epoque');
  });

  it('unlocks the Artisan Workshop, which grants one artisan slot', () => {
    expect.assertions(3);
    const type = getBuildingType('artisan_workshop');
    expect(type).toBeDefined();
    expect(type!.requiresTechs).toEqual(['artisans']);
    expect(new GameEngine(artisanWorld()).getState().jobs['artisan']!.capacity).toBe(1);
  });

  it('reveals curios storage only once it is researched', () => {
    expect.assertions(2);
    const without = new GameEngine(createTestWorld({ researchedTechs: [] }));
    const withTech = new GameEngine(createTestWorld({ researchedTechs: ['artisans'] }));
    expect(without.getMaxStorage('curios')).toBe(0);
    expect(withTech.getMaxStorage('curios')).toBeGreaterThan(0);
  });
});

describe('the artisan', () => {
  const job = JOBS['artisan']!;

  it('turns its inputs into curios each tick', () => {
    expect.assertions(1 + Object.keys(job.consumption).length);
    const engine = new GameEngine(artisanWorld());
    const before = { ...engine.getState().resources };
    engine.runTicks(1);
    const after = engine.getState().resources;

    expect(after.curios).toBeCloseTo(job.production.curios!);
    for (const [key, amount] of Object.entries(job.consumption)) {
      const k = key as ResourceEnum;
      expect(before[k] - after[k]).toBeCloseTo(amount, 5);
    }
  });

  it('uses wood, brass, glass and plays', () => {
    expect.assertions(1);
    expect(Object.keys(job.consumption).sort()).toEqual(['brass', 'glass', 'plays', 'wood']);
  });

  it('does not out-earn the dramaturge in influence per worker', () => {
    expect.assertions(1);
    const influence = job.production.curios! * RESOURCES.curios.baseFactor;
    expect(influence).toBeLessThan(JOBS['dramaturge']!.production.cultural_influence!);
  });

  it('is a cultural manufactured good priced above every one of its inputs', () => {
    expect.assertions(1 + Object.keys(job.consumption).length);
    expect(RESOURCES.curios.productionInfluence).toBe('cultural_influence');
    for (const key of Object.keys(job.consumption)) {
      expect(RESOURCES.curios.baseFactor).toBeGreaterThan(RESOURCES[key as ResourceEnum].baseFactor);
    }
  });
});

describe('the Temple of the Muse', () => {
  const bill = Object.keys(muse.baseCost) as ResourceEnum[];

  const museWorld = () => {
    const world = createTestWorld({
      researchedTechs: [...artisanTechs, 'masonry', 'painting', 'sculpture'],
    });
    for (const key of bill) {
      world.resources[key] = 1e9;
      world.cityCenter.storage[key] = 1e9;
    }

    return world;
  };

  it('is the third monument, themed on cultural influence and revealed by Artisans', () => {
    expect.assertions(3);
    expect(MONUMENTS[2]!.id).toBe(MUSE);
    expect(muse.influenceType).toBe('cultural_influence');
    expect(muse.requiresTechs).toEqual(['artisans']);
  });

  it('asks for plays, painting, sculpture, concrete, glass, curios and cultural influence', () => {
    expect.assertions(1);
    expect([...bill].sort()).toEqual(
      ['concrete', 'cultural_influence', 'curios', 'glass', 'painting', 'plays', 'sculpture'].sort(),
    );
  });

  it('has its own Devotion buy', () => {
    expect.assertions(2);
    expect(muse.devotion).toBeDefined();
    expect(muse.devotion!.costs.length).toBeGreaterThan(0);
  });

  it('cannot be started without Artisans', () => {
    expect.assertions(1);
    const world = museWorld();
    world.researchedTechnologies = world.researchedTechnologies.filter((id) => id !== 'artisans');
    expect(new GameEngine(world).setMonumentBuilding(MUSE, true)).toBe(false);
  });

  it('builds 1% a tick, deducts the whole 1% bill, and finishes with its slots and storage', () => {
    expect.assertions(4 + bill.length);
    const engine = new GameEngine(museWorld());
    expect(engine.setMonumentBuilding(MUSE, true)).toBe(true);
    const before = { ...engine.getState().resources };
    engine.runTicks(1);
    const after = engine.getState().resources;
    for (const key of bill) {
      expect(before[key] - after[key]).toBeCloseTo(muse.baseCost[key]! / MONUMENT_STEPS, 3);
    }

    const slotsBefore = engine.getState().jobs['artisan']!.capacity;
    engine.runTicks(MONUMENT_STEPS - 1);
    expect(engine.getMonumentCompleted(MUSE)).toBe(1);
    expect(engine.getState().jobs['artisan']!.capacity).toBe(slotsBefore + muse.jobSlots!['artisan']!);
    expect(engine.getMonumentProgress(MUSE)).toBe(0);
  });
});
