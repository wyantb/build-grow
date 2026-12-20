import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { JOBS } from '../../data/jobs.js';
import { createTestWorld } from './testWorld.js';

const CHOSEN = Object.values(JOBS).find((job) => job.canDefault && job.id !== 'unemployed')!.id;
const CANNOT_DEFAULT = Object.values(JOBS).find((job) => !job.canDefault)!.id;

describe('default job on a new loop', () => {
  it('only accepts a job that can be the default', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({ population: 5 }));

    expect(engine.setNewLoopDefaultJob(CANNOT_DEFAULT)).toBe(false);
    expect(engine.setNewLoopDefaultJob(CHOSEN)).toBe(true);
    expect(engine.getSettings().newLoopDefaultJob).toBe(CHOSEN);
  });

  it('puts the people of a hard reset in the chosen job', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({ population: 5 }));
    engine.setNewLoopDefaultJob(CHOSEN);
    engine.resetState();
    const state = engine.getState();

    expect(state.defaultJob).toBe(CHOSEN);
    expect(state.jobs[CHOSEN]!.workers).toBe(state.population);
    expect(state.jobs['unemployed']!.workers).toBe(0);
  });
});
