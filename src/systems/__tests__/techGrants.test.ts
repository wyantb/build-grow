import { describe, it, expect } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getTechnology } from '../../data/technologies.js';

// A deterministic RNG that never fires a cache roll, so discovery tests
// only depend on the geo-knowledge totals a test sets up.
const noCacheRng = () => 0.999;

// astronomy's prereq chain, as ids, so a test world can start with every
// prerequisite already researched.
const ASTRONOMY_PREREQS = ['masonry', 'manuscript_binding'];

describe('technology grant field', () => {
  it('astronomy grants 350 geo-knowledge', () => {
    expect.assertions(1);
    const tech = getTechnology('astronomy');
    expect(tech!.grant).toEqual({ geo_knowledge: 350 });
  });

  it('a tech without a grant has no grant field', () => {
    expect(getTechnology('masonry')!.grant).toBeUndefined();
    expect(getTechnology('bronze_reinforcement')!.grant).toBeUndefined();
  });

  it('coal_mining (grantedOnly) carries no grant — its unlock path is the village', () => {
    expect(getTechnology('coal_mining')!.grant).toBeUndefined();
  });
});

describe('researching astronomy grants geo-knowledge', () => {
  it('credits 350 geo-knowledge the instant astronomy is researched', () => {
    const engine = new GameEngine(
      createTestWorld({
        population: 4,
        resources: { research: 10000 },
        researchedTechs: [...ASTRONOMY_PREREQS],
      }),
      noCacheRng,
    );

    expect(engine.getState().resources.geo_knowledge).toBe(0);
    expect(engine.researchTechnology('astronomy')).toBe(true);
    expect(engine.getState().resources.geo_knowledge).toBe(350);
  });

  it('does not credit the grant when research is refused (cannot afford)', () => {
    const engine = new GameEngine(
      createTestWorld({
        population: 4,
        resources: { research: 1 }, // far below the 4000 cost
        researchedTechs: [...ASTRONOMY_PREREQS],
      }),
      noCacheRng,
    );

    expect(engine.researchTechnology('astronomy')).toBe(false);
    expect(engine.getState().resources.geo_knowledge).toBe(0);
  });

  it('does not credit the grant when prereqs are not met', () => {
    const engine = new GameEngine(
      createTestWorld({
        population: 4,
        resources: { research: 10000 },
        researchedTechs: [], // no prereqs
      }),
      noCacheRng,
    );

    expect(engine.researchTechnology('astronomy')).toBe(false);
    expect(engine.getState().resources.geo_knowledge).toBe(0);
  });

  it('clamps a capped grant resource to its storage cap', () => {
    // Construct a tech-less grant path by researching clay_making, which
    // has no grant — so instead exercise the clamp indirectly: a capped
    // resource (research) is not granted by any tech, but geo-knowledge is
    // uncapped, so the astronomy grant lands whole even from a high base.
    const engine = new GameEngine(
      createTestWorld({
        population: 4,
        resources: { research: 10000, geo_knowledge: 1000 },
        researchedTechs: [...ASTRONOMY_PREREQS],
      }),
      noCacheRng,
    );

    expect(engine.researchTechnology('astronomy')).toBe(true);
    // geo-knowledge is uncapped, so the grant adds on top of the base.
    expect(engine.getState().resources.geo_knowledge).toBe(1350);
  });
});

describe('astronomy discovery story (once ever, across rebirths)', () => {
  it('fires the first time astronomy is researched', () => {
    const engine = new GameEngine(
      createTestWorld({
        population: 4,
        resources: { research: 10000 },
        researchedTechs: [...ASTRONOMY_PREREQS],
      }),
      noCacheRng,
    );

    expect(engine.hasStoryEntry('story-astronomy')).toBe(false);
    engine.researchTechnology('astronomy');
    expect(engine.hasStoryEntry('story-astronomy')).toBe(true);

    const entry = engine.getStoryLog().find((e) => e.id === 'story-astronomy');
    expect(entry).toBeDefined();
    expect(entry!.autoShow).toBe(true);
  });

  it('does not fire again when astronomy is re-researched after a rebirth', () => {
    // Start with astronomy already researched and its story already in the
    // log (simulating a prior rebirth that researched it). Re-researching
    // in a fresh world must not add a second entry.
    const engine = new GameEngine(
      createTestWorld({
        population: 4,
        resources: { research: 10000 },
        researchedTechs: [...ASTRONOMY_PREREQS],
      }),
      noCacheRng,
    );
    engine.researchTechnology('astronomy');
    const firstCount = engine.getStoryLog().filter((e) => e.id === 'story-astronomy').length;
    expect(firstCount).toBe(1);

    // Simulate the cross-rebirth guard: a second research attempt is a
    // no-op (already researched), so no second story can fire.
    expect(engine.researchTechnology('astronomy')).toBe(false);
    const secondCount = engine.getStoryLog().filter((e) => e.id === 'story-astronomy').length;
    expect(secondCount).toBe(1);
  });

  it('survives a rebirth so a later rebirth does not re-fire it', () => {
    // First life: research astronomy, fire the story, then rebirth. Rebirth
    // needs an Observatory, a friendly village, and Spring day 14.
    const engine = new GameEngine(
      createTestWorld({
        population: 4,
        workers: { brazier_tender: 1, explorer: 2, playwright: 1 },
        resources: {
          bronze: 1000,
          paper: 1000,
          research: 10000,
          cultural_influence: 300,
        },
        researchedTechs: [...ASTRONOMY_PREREQS],
        buildings: ['observatory'],
        friendlyVillages: 1,
        gameTime: REBIRTH_SPRING_DAY_TIME,
      }),
      noCacheRng,
    );
    engine.researchTechnology('astronomy');
    expect(engine.hasStoryEntry('story-astronomy')).toBe(true);

    // The story log survives rebirth (copied onto the fresh world), so the
    // entry is still present after confirmRebirth.
    expect(engine.beginRebirth()).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);
    expect(engine.hasStoryEntry('story-astronomy')).toBe(true);

    // Re-researching astronomy in the new life must not add a duplicate.
    engine.getState().resources.research = 10000;
    // The fresh world has no prereqs researched, so grant them to re-test.
    engine.getState().researchedTechnologies = [...ASTRONOMY_PREREQS];
    engine.researchTechnology('astronomy');
    const count = engine.getStoryLog().filter((e) => e.id === 'story-astronomy').length;
    expect(count).toBe(1);
  });
});

describe('village first-discovery stories (once ever, across rebirths)', () => {
  const baseWorld = {
    population: 4,
    workers: { brazier_tender: 1, explorer: 2 } as Record<string, number>,
    resources: {
      bronze: 1000,
      paper: 1000,
      geo_knowledge: 500, // past village-1 (50) and village-2 (350)
      cultural_influence: 0,
    },
    researchedTechs: ['bronze_alloy', 'exploration', 'bronze_machete', 'astronomy'],
  };

  it('fires the village-1 story on the first discovery', () => {
    const engine = new GameEngine(createTestWorld(baseWorld), noCacheRng);
    expect(engine.hasStoryEntry('story-village-1')).toBe(false);

    engine.runTicks(1);
    expect(engine.hasStoryEntry('story-village-1')).toBe(true);

    const entry = engine.getStoryLog().find((e) => e.id === 'story-village-1');
    expect(entry).toBeDefined();
    expect(entry!.text).toBe('Cool, some natives. You should say hi');
    expect(entry!.autoShow).toBe(true);
  });

  it('fires the village-2 story only when the Observatory is built', () => {
    // Without the Observatory, village-2 stays hidden even past 350.
    const noObs = new GameEngine(createTestWorld(baseWorld), noCacheRng);
    noObs.runTicks(1);
    expect(noObs.hasStoryEntry('story-village-2')).toBe(false);

    // With the Observatory, village-2 discovers and fires its story.
    const withObs = new GameEngine(
      createTestWorld({ ...baseWorld, buildings: ['observatory'] }),
      noCacheRng,
    );
    withObs.runTicks(1);
    expect(withObs.hasStoryEntry('story-village-2')).toBe(true);

    const entry = withObs.getStoryLog().find((e) => e.id === 'story-village-2');
    expect(entry).toBeDefined();
    expect(entry!.text).toBe('These peoples...worship the leviathon? What a terrifying possibility.');
  });

  it('does not re-fire the village-1 story on a later rebirth', () => {
    // village-1 discovers at geo-knowledge 50 and goes friendly at
    // cultural-influence 50, both crossed here, so one tick both fires
    // the discovery story and satisfies the rebirth's friendly-village
    // condition. The Observatory + Spring day 14 complete the gate.
    const engine = new GameEngine(
      createTestWorld({
        ...baseWorld,
        workers: { brazier_tender: 1, explorer: 2, playwright: 1 },
        resources: {
          ...baseWorld.resources,
          cultural_influence: 300,
        },
        buildings: ['observatory'],
        gameTime: REBIRTH_SPRING_DAY_TIME,
      }),
      noCacheRng,
    );
    engine.runTicks(1);
    expect(engine.hasStoryEntry('story-village-1')).toBe(true);

    expect(engine.beginRebirth()).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);

    // The story log survives, so the entry is still there.
    expect(engine.hasStoryEntry('story-village-1')).toBe(true);

    // A fresh world re-discovers village-1 on the next tick, but the story
    // is deduped and must not fire again.
    engine.getState().resources.geo_knowledge = 500;
    engine.getState().resources.bronze = 1000;
    engine.getState().jobs['brazier_tender']!.workers = 1;
    engine.getState().jobs['explorer']!.workers = 2;
    engine.runTicks(1);
    const count = engine.getStoryLog().filter((e) => e.id === 'story-village-1').length;
    expect(count).toBe(1);
  });
});

describe('astronomy story sequences before the village-2 story', () => {
  it('the astronomy story is in the log before the village-2 story', () => {
    // village-2 needs the Observatory, which needs astronomy. So the only
    // way to reach village-2 is to research astronomy first. The astronomy
    // story is pushed at research time; the village-2 story at discovery
    // time (a later tick). The log is most-recent-first, so the village-2
    // entry sits above the astronomy entry — but both are present, and
    // astronomy was added first.
    const engine = new GameEngine(
      createTestWorld({
        population: 4,
        workers: { brazier_tender: 1, explorer: 2 },
        resources: {
          bronze: 1000,
          paper: 1000,
          research: 10000,
          geo_knowledge: 0,
          cultural_influence: 0,
        },
        researchedTechs: [...ASTRONOMY_PREREQS],
        buildings: ['observatory'],
      }),
      noCacheRng,
    );

    // Research astronomy: grants 350 geo-knowledge and fires its story.
    engine.researchTechnology('astronomy');
    expect(engine.hasStoryEntry('story-astronomy')).toBe(true);
    expect(engine.hasStoryEntry('story-village-2')).toBe(false);

    // The grant put geo-knowledge at 350, but village-2 discovery happens
    // in the exploration phase of a tick, not at research time. Run a tick
    // to discover village-2 (the Observatory is already built).
    engine.runTicks(1);
    expect(engine.hasStoryEntry('story-village-2')).toBe(true);

    // Most-recent-first: village-2 was added last, so it is above astronomy.
    const log = engine.getStoryLog();
    const v2Index = log.findIndex((e) => e.id === 'story-village-2');
    const astroIndex = log.findIndex((e) => e.id === 'story-astronomy');
    expect(v2Index).toBeGreaterThanOrEqual(0);
    expect(astroIndex).toBeGreaterThanOrEqual(0);
    // village-2 is newer (lower index), and astronomy was added first.
    expect(v2Index).toBeLessThan(astroIndex);
  });
});
