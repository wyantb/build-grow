import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { JOBS } from '../../data/jobs.js';
import { createTestWorld } from './testWorld.js';
import { RESOURCES } from '../../data/resources.js';
import { getBuildingType } from '../../data/buildings.js';
import { TECHNOLOGIES } from '../../data/technologies.js';

const baseTechs = ['writing', 'drama', 'philosophy', 'clay_making', 'patronage_system'];

/**
 * The Manuscript chain: manuscript_binding (an Islamic Golden Age tech, prereq
 * patronage_system) unlocks the Scriptorium, whose scribes bind discourse
 * and paper into manuscripts. Discourse comes from the philosopher's second
 * output (see discourse.test.ts). See game_design/buildings.md,
 * game_design/jobs.md, and game_design/resources.md.
 */
describe('the manuscript chain', () => {
  it('manuscript_binding is an Islamic Golden Age tech gated behind patronage_system', () => {
    expect.assertions(3);
    const tech = TECHNOLOGIES.manuscript_binding;
    expect(tech).toBeDefined();
    expect(tech.period).toBe('islamic_golden_age');
    expect(tech.prereqs).toContain('patronage_system');
  });

  it('manuscript is a capped, manuscript_binding-gated manufactured resource', () => {
    expect.assertions(4);
    const r = RESOURCES.manuscript;
    expect(r.capped).toBe(true);
    expect(r.category).toBe('manufactured');
    expect(r.unlocksTech).toBe('manuscript_binding');
    expect(r.production).toBe('scribe');
  });

  it('the scriptorium requires manuscript_binding and grants one scribe slot', () => {
    expect.assertions(3);
    const type = getBuildingType('scriptorium');
    expect(type).toBeDefined();
    expect(type!.requiresTechs).toEqual(['manuscript_binding']);

    const engine = new GameEngine(createTestWorld({
      buildings: ['scriptorium'],
      unlockedBuildings: ['scriptorium'],
      researchedTechs: [...baseTechs, 'manuscript_binding'],
    }));

    expect(engine.getState().jobs['scribe']!.capacity).toBe(1);
  });

  it('a scribe produces manuscripts from discourse and paper', () => {
    expect.assertions(3);
    const base = new GameEngine(createTestWorld({
      buildings: ['scriptorium'],
      unlockedBuildings: ['scriptorium'],
      researchedTechs: [...baseTechs, 'manuscript_binding'],
      resources: { discourse: 100, paper: 100 },
    }));
    const withScribe = new GameEngine(createTestWorld({
      buildings: ['scriptorium'],
      unlockedBuildings: ['scriptorium'],
      researchedTechs: [...baseTechs, 'manuscript_binding'],
      workers: { scribe: 1 },
      resources: { discourse: 100, paper: 100 },
    }));

    // Marginal manuscript output is the scribe's production; it consumes discourse and paper.
    expect(withScribe.getTickRates().manuscript - base.getTickRates().manuscript).toBeCloseTo(JOBS['scribe']!.production.manuscript!, 5);
    expect(base.getTickRates().discourse - withScribe.getTickRates().discourse).toBeCloseTo(JOBS['scribe']!.consumption.discourse!, 5);
    expect(base.getTickRates().paper - withScribe.getTickRates().paper).toBeCloseTo(JOBS['scribe']!.consumption.paper!, 5);
  });

  it('a scribe with no discourse produces nothing', () => {
    expect.assertions(1);
    const base = new GameEngine(createTestWorld({
      buildings: ['scriptorium'],
      unlockedBuildings: ['scriptorium'],
      researchedTechs: [...baseTechs, 'manuscript_binding'],
      resources: { discourse: 0, paper: 100 },
    }));
    const withScribe = new GameEngine(createTestWorld({
      buildings: ['scriptorium'],
      unlockedBuildings: ['scriptorium'],
      researchedTechs: [...baseTechs, 'manuscript_binding'],
      workers: { scribe: 1 },
      resources: { discourse: 0, paper: 100 },
    }));

    // No discourse means the scribe cannot work.
    expect(withScribe.getTickRates().manuscript - base.getTickRates().manuscript).toBe(0);
  });

  it('is not researchable before patronage_system', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['writing', 'drama', 'philosophy'],
      resources: { research: 5000 },
    }));

    expect(engine.canResearch('manuscript_binding')).toBe(false);
  });
});
