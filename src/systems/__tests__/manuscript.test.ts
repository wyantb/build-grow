import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { JOBS } from '../../data/jobs.js';
import { createTestWorld } from './testWorld.js';

const baseTechs = ['writing', 'drama', 'philosophy', 'clay_making', 'patronage_system'];

/**
 * The Manuscript chain: manuscript_binding (an Islamic Golden Age tech, prereq
 * patronage_system) unlocks the Scriptorium, whose scribes bind discourse
 * and paper into manuscripts. Discourse comes from the philosopher's second
 * output (see discourse.test.ts). See game_design/buildings.md,
 * game_design/jobs.md, and game_design/resources.md.
 */
describe('the manuscript chain', () => {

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
});
