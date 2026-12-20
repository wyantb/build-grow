import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { getBuildingType } from '../../data/buildings.js';

const baseTechs = ['writing', 'drama', 'philosophy', 'clay_making', 'patronage_system', 'manuscript_binding'];

/**
 * The Drama Guild line. drama_guild (islamic_golden_age, prereq drama +
 * manuscript_binding) unlocks the Drama Guild building and the dramaturge,
 * who burns plays + manuscripts into cultural influence and lifts
 * playwright productivity. dramatic_culture (prereq drama_guild) extends
 * the dramaturge's boost to scribes and paper makers. See
 * game_design/buildings.md, game_design/jobs.md.
 */
const DRAMA_RATE = (tech: string, jobId: string): number =>
  (JOBS['dramaturge']!.boosts!.byTech as Record<string, Record<string, number>>)[tech]![jobId]!;

describe('the drama guild line', () => {
  it('drama_guild and dramatic_culture are Islamic Golden Age techs', () => {
    expect.assertions(4);
    expect(TECHNOLOGIES.drama_guild.period).toBe('islamic_golden_age');
    expect(TECHNOLOGIES.drama_guild.prereqs).toEqual(expect.arrayContaining(['drama', 'manuscript_binding']));
    expect(TECHNOLOGIES.dramatic_culture.period).toBe('islamic_golden_age');
    expect(TECHNOLOGIES.dramatic_culture.prereqs).toContain('drama_guild');
  });

  it('the drama guild requires drama_guild tech and grants one dramaturge slot', () => {
    expect.assertions(3);
    const type = getBuildingType('drama_guild');
    expect(type).toBeDefined();
    expect(type!.requiresTechs).toEqual(['drama_guild']);

    const engine = new GameEngine(createTestWorld({
      buildings: ['drama_guild'],
      unlockedBuildings: ['drama_guild'],
      researchedTechs: [...baseTechs, 'drama_guild'],
    }));

    expect(engine.getState().jobs['dramaturge']!.capacity).toBe(1);
  });

  it('a dramaturge produces cultural influence from plays and manuscripts', () => {
    expect.assertions(1);
    const base = new GameEngine(createTestWorld({
      buildings: ['drama_guild'],
      unlockedBuildings: ['drama_guild'],
      researchedTechs: [...baseTechs, 'drama_guild'],
      resources: { plays: 100, manuscript: 100 },
    }));
    const withDramaturge = new GameEngine(createTestWorld({
      buildings: ['drama_guild'],
      unlockedBuildings: ['drama_guild'],
      researchedTechs: [...baseTechs, 'drama_guild'],
      workers: { dramaturge: 1 },
      resources: { plays: 100, manuscript: 100 },
    }));

    const dramaturge = JOBS['dramaturge']!;
    const expected = dramaturge.production!.cultural_influence!;
    expect(withDramaturge.getTickRates().cultural_influence - base.getTickRates().cultural_influence)
      .toBeCloseTo(expected, 5);
  });

  it('a dramaturge with no plays produces nothing', () => {
    expect.assertions(1);
    const base = new GameEngine(createTestWorld({
      buildings: ['drama_guild'],
      unlockedBuildings: ['drama_guild'],
      researchedTechs: [...baseTechs, 'drama_guild'],
      resources: { plays: 0, manuscript: 100 },
    }));
    const withDramaturge = new GameEngine(createTestWorld({
      buildings: ['drama_guild'],
      unlockedBuildings: ['drama_guild'],
      researchedTechs: [...baseTechs, 'drama_guild'],
      workers: { dramaturge: 1 },
      resources: { plays: 0, manuscript: 100 },
    }));

    expect(withDramaturge.getTickRates().cultural_influence - base.getTickRates().cultural_influence).toBe(0);
  });

  it('drama_guild boosts playwright productivity', () => {
    expect.assertions(1);
    // The dramaturge consumes plays, which would muddy the plays rate.
    // Isolate the boost by holding the dramaturge staffed in both worlds
    // and varying only whether drama_guild is researched. The consumption
    // cancels; only the playwright boost differs.
    const before = new GameEngine(createTestWorld({
      buildings: ['theatre', 'drama_guild'],
      unlockedBuildings: ['theatre', 'drama_guild'],
      researchedTechs: baseTechs,
      workers: { playwright: 1, dramaturge: 1 },
      resources: { paper: 100, plays: 100, manuscript: 100 },
    }));
    const after = new GameEngine(createTestWorld({
      buildings: ['theatre', 'drama_guild'],
      unlockedBuildings: ['theatre', 'drama_guild'],
      researchedTechs: [...baseTechs, 'drama_guild'],
      workers: { playwright: 1, dramaturge: 1 },
      resources: { paper: 100, plays: 100, manuscript: 100 },
    }));

    // The dramaturge lifts the playwright's gross plays output by its
    // per-worker boost. The net plays rate also includes the
    // dramaturge's own plays consumption, which is identical in both
    // worlds, so the diff is the gross playwright rate × the boost.
    expect(after.getTickRates().plays - before.getTickRates().plays)
      .toBeCloseTo(JOBS['playwright']!.production.plays! * DRAMA_RATE('drama_guild', 'playwright'), 5);
  });

  it('dramatic_culture boosts scribe and paper_maker productivity', () => {
    expect.assertions(2);
    // Hold dramaturge staffed in both worlds; vary only dramatic_culture.
    const before = new GameEngine(createTestWorld({
      buildings: ['scriptorium', 'paper_mill', 'drama_guild'],
      unlockedBuildings: ['scriptorium', 'paper_mill', 'drama_guild'],
      researchedTechs: [...baseTechs, 'drama_guild'],
      workers: { scribe: 1, paper_maker: 1, dramaturge: 1 },
      resources: { paper: 100, plays: 100, manuscript: 100, discourse: 100 },
    }));
    const after = new GameEngine(createTestWorld({
      buildings: ['scriptorium', 'paper_mill', 'drama_guild'],
      unlockedBuildings: ['scriptorium', 'paper_mill', 'drama_guild'],
      researchedTechs: [...baseTechs, 'drama_guild', 'dramatic_culture'],
      workers: { scribe: 1, paper_maker: 1, dramaturge: 1 },
      resources: { paper: 100, plays: 100, manuscript: 100, discourse: 100 },
    }));

    // Scribe (manuscript) and paper_maker (paper) each lift by their own rate. The net
    // manuscript rate also includes the dramaturge's manuscript
    // consumption, identical in both worlds, so the diff is the gross
    // scribe rate × its lift; paper_maker's likewise.
    expect(after.getTickRates().manuscript - before.getTickRates().manuscript)
      .toBeCloseTo(JOBS['scribe']!.production.manuscript! * DRAMA_RATE('dramatic_culture', 'scribe'), 5);
    expect(after.getTickRates().paper - before.getTickRates().paper)
      .toBeCloseTo(JOBS['paper_maker']!.production.paper! * DRAMA_RATE('dramatic_culture', 'paper_maker'), 5);
  });

  it('dramatic_culture is not researchable before drama_guild', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: baseTechs,
      resources: { research: 5000 },
    }));

    expect(engine.canResearch('dramatic_culture')).toBe(false);
  });
});
