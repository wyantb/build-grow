import { describe, it, expect } from 'vitest';
import { getJobWarnings } from '../jobWarnings.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { JOB_WARNING_KINDS, isAetherShortageKind, LOW_MANA_SENSITIVITY_THRESHOLD } from '../../data/jobWarnings.js';
import { DEFAULT_SPECIES_ID, SPECIES } from '../../data/species.js';
import { COMPACTION_PROJECT } from '../../data/compaction.js';

const OTHER_SPECIES = SPECIES.find((s) => s.id !== DEFAULT_SPECIES_ID)!.id;
const LOW = LOW_MANA_SENSITIVITY_THRESHOLD - 1;

const world = (sensitivity: number, workers: Record<string, number> = { shaman: 1 }) =>
  createTestWorld({
    population: 5,
    workers,
    species: { [DEFAULT_SPECIES_ID]: { manaSensitivity: sensitivity } },
  });

describe('job warnings: low mana sensitivity', () => {
  it('warns for a staffed aether job whose species is below the threshold', () => {
    expect.assertions(1);
    expect(getJobWarnings(world(LOW))).toEqual([
      { kind: 'low_mana_sensitivity', jobId: 'shaman', speciesId: DEFAULT_SPECIES_ID, value: LOW },
    ]);
  });

  it('does not warn at or above the threshold', () => {
    expect.assertions(2);
    expect(getJobWarnings(world(LOW_MANA_SENSITIVITY_THRESHOLD))).toEqual([]);
    expect(getJobWarnings(world(LOW_MANA_SENSITIVITY_THRESHOLD + 100))).toEqual([]);
  });

  it('does not warn for an unstaffed job', () => {
    expect.assertions(1);
    expect(getJobWarnings(world(LOW, {}))).toEqual([]);
  });

  it('never warns for a job that is not an aether job', () => {
    expect.assertions(2);
    const jobId = Object.values(JOBS).find((j) => !j.aetherTech && j.id !== 'unemployed')!.id;
    expect(JOBS[jobId]?.aetherTech).toBeFalsy();
    expect(getJobWarnings(world(0, { [jobId]: 1 }))).toEqual([]);
  });

  it('warns only for the low species of a mixed staff', () => {
    expect.assertions(2);
    const state = createTestWorld({
      population: 5,
      workers: { shaman: 2 },
      species: {
        [DEFAULT_SPECIES_ID]: { manaSensitivity: LOW },
        [OTHER_SPECIES]: { manaSensitivity: LOW_MANA_SENSITIVITY_THRESHOLD + 50 },
      },
      jobSpecies: { shaman: { [DEFAULT_SPECIES_ID]: 1, [OTHER_SPECIES]: 1 } },
    });
    const warnings = getJobWarnings(state);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.speciesId).toBe(DEFAULT_SPECIES_ID);
  });

  it('flags the shaman job as an aether job in the catalog', () => {
    expect.assertions(1);
    expect(JOBS['shaman']?.aetherTech).toBe(true);
  });
});

describe('job warnings: no food', () => {
  it('warns on the farmer while food is at or below zero, staffed or not', () => {
    expect.assertions(2);
    const starved = createTestWorld({ resources: { food: 0 } });

    expect(getJobWarnings(starved)).toContainEqual({ kind: 'no_food', jobId: 'farmer' });

    starved.resources.food = 10;

    expect(getJobWarnings(starved).some((w) => w.kind === 'no_food')).toBe(false);
  });
});

describe('job warnings: unstaffed project', () => {
  const jobId = COMPACTION_PROJECT.jobId;
  const unstaffed = { kind: 'unstaffed_project', jobId };

  it('warns while the project is on and nobody works its job', () => {
    expect.assertions(2);
    const state = createTestWorld({});

    state.compaction = { completed: 0, progress: 0, building: true };

    expect(getJobWarnings(state)).toContainEqual(unstaffed);

    state.jobs[jobId]!.workers = 1;

    expect(getJobWarnings(state)).not.toContainEqual(unstaffed);
  });

  it('warns for a target set in advance even with the toggle off', () => {
    expect.assertions(1);
    const state = createTestWorld({});

    state.compaction = { completed: 0, progress: 0, building: false, target: 2 };

    expect(getJobWarnings(state)).toContainEqual(unstaffed);
  });

  it('does not warn while the project is off with no target', () => {
    expect.assertions(1);
    const state = createTestWorld({});

    expect(getJobWarnings(state).some((w) => w.kind === 'unstaffed_project')).toBe(false);
  });
});

describe('aether shortage kinds', () => {
  it('flags exactly the kinds that carry aetherShortage', () => {
    const kinds = Object.keys(JOB_WARNING_KINDS) as (keyof typeof JOB_WARNING_KINDS)[];
    expect.assertions(kinds.length + 1);
    for (const kind of kinds) expect(isAetherShortageKind(kind)).toBe('aetherShortage' in JOB_WARNING_KINDS[kind]);
    expect(kinds.some(isAetherShortageKind)).toBe(true);
  });
});
