import { describe, expect, it } from 'vitest';
import {
  JOB_SORT_OPTIONS,
  getJobCategoryFilterOptions,
  getJobValueConsumed,
  getJobValueProduced,
  isJobCategoryFilter,
  isJobSortKey,
  jobMatchesCategory,
  sortJobs,
} from '../jobListing.js';
import type { SortableJob } from '../jobListing.js';
import { RESOURCES } from '../resources.js';
import { TICKS_PER_SECOND } from '../../systems/ticks.js';

const job = (
  id: string,
  workers: number,
  production: SortableJob['production'] = {},
  consumption: SortableJob['consumption'] = {},
): SortableJob => ({ id, workers, production, consumption });

const ids = (jobs: SortableJob[]): string[] => jobs.map((j) => j.id);

describe('jobMatchesCategory', () => {
  it('matches a job by its pill categories', () => {
    expect.assertions(4);
    expect(jobMatchesCategory('lumberjack', 'raw')).toBe(true);
    expect(jobMatchesCategory('lumberjack', 'boost')).toBe(false);
    expect(jobMatchesCategory('brazier_tender', 'boost')).toBe(true);
    expect(jobMatchesCategory('chief', 'scientific')).toBe(true);
  });

  it('matches every manufactured tier under the plain manufactured filter', () => {
    expect.assertions(3);
    expect(jobMatchesCategory('ceramist', 'manufactured')).toBe(true);
    expect(jobMatchesCategory('iron_caster', 'manufactured')).toBe(true);
    expect(jobMatchesCategory('lumberjack', 'manufactured')).toBe(false);
  });

  it('matches a tiered manufactured filter by the job\'s highest tier only', () => {
    expect.assertions(3);
    const clayTier = RESOURCES.clay.tier ?? 0;
    expect(jobMatchesCategory('ceramist', `manufactured:${clayTier}`)).toBe(true);
    expect(jobMatchesCategory('ceramist', `manufactured:${clayTier + 1}`)).toBe(false);
    expect(jobMatchesCategory('lumberjack', `manufactured:${clayTier}`)).toBe(false);
  });

  it('matches a job that spans categories under each of them', () => {
    expect.assertions(2);
    expect(jobMatchesCategory('philosopher', 'scientific')).toBe(true);
    expect(jobMatchesCategory('philosopher', `manufactured:${RESOURCES.discourse.tier}`)).toBe(true);
  });
});

describe('aether and steam filters', () => {
  it('matches jobs by their catalog flags', () => {
    expect.assertions(5);
    expect(jobMatchesCategory('shaman', 'aether')).toBe(true);
    expect(jobMatchesCategory('lumberjack', 'aether')).toBe(false);
    expect(jobMatchesCategory('steam_fitter', 'steam')).toBe(true);
    expect(jobMatchesCategory('steam_engineer', 'steam')).toBe(true);
    expect(jobMatchesCategory('lumberjack', 'steam')).toBe(false);
  });

  it('offers each option only when a flagged job is present, after boost', () => {
    expect.assertions(4);
    expect(getJobCategoryFilterOptions(['lumberjack']).map((o) => o.value)).toEqual(['raw']);
    expect(getJobCategoryFilterOptions(['shaman']).map((o) => o.value)).toContain('aether');
    expect(getJobCategoryFilterOptions(['steam_fitter']).map((o) => o.value)).toContain('steam');
    const values = getJobCategoryFilterOptions(['shaman', 'steam_fitter', 'brazier_tender']).map((o) => o.value);
    expect(values.slice(values.indexOf('boost'), values.indexOf('boost') + 3)).toEqual(['boost', 'aether', 'steam']);
  });

  it('recognises the values as filters', () => {
    expect.assertions(2);
    expect(isJobCategoryFilter('aether')).toBe(true);
    expect(isJobCategoryFilter('steam')).toBe(true);
  });
});

describe('getJobCategoryFilterOptions', () => {
  it('lists only the categories the given jobs belong to, tiers ascending', () => {
    expect.assertions(1);
    const options = getJobCategoryFilterOptions(['lumberjack', 'iron_caster', 'ceramist', 'brazier_tender']);
    expect(options.map((o) => o.value)).toEqual([
      'raw',
      'manufactured',
      'boost',
      `manufactured:${RESOURCES.clay.tier}`,
      `manufactured:${RESOURCES.iron.tier}`,
    ]);
  });

  it('offers science only when a science job is present', () => {
    expect.assertions(2);
    expect(getJobCategoryFilterOptions(['lumberjack']).map((o) => o.value)).toEqual(['raw']);
    expect(getJobCategoryFilterOptions(['lumberjack', 'chief']).map((o) => o.value)).toEqual(['raw', 'scientific']);
  });

  it('is empty when no job carries a category', () => {
    expect.assertions(1);
    expect(getJobCategoryFilterOptions(['merchant'])).toEqual([]);
  });
});

describe('select value guards', () => {
  it('accepts category filter values and rejects the rest', () => {
    expect.assertions(7);
    expect(isJobCategoryFilter('raw')).toBe(true);
    expect(isJobCategoryFilter('manufactured')).toBe(true);
    expect(isJobCategoryFilter('manufactured:2')).toBe(true);
    expect(isJobCategoryFilter('manufactured:0')).toBe(false);
    expect(isJobCategoryFilter('manufactured:x')).toBe(false);
    expect(isJobCategoryFilter('')).toBe(false);
    expect(isJobCategoryFilter('bogus')).toBe(false);
  });

  it('accepts every listed sort key and rejects the rest', () => {
    expect.assertions(JOB_SORT_OPTIONS.length + 1);
    for (const option of JOB_SORT_OPTIONS) {
      expect(isJobSortKey(option.key)).toBe(true);
    }
    expect(isJobSortKey('bogus')).toBe(false);
  });
});

describe('job value figures', () => {
  it('weights production by baseFactor, worker count and ticks per second', () => {
    expect.assertions(2);
    const wood = job('w', 3, { wood: 0.5 });
    expect(getJobValueProduced(wood)).toBeCloseTo(0.5 * 3 * RESOURCES.wood.baseFactor * TICKS_PER_SECOND);
    expect(getJobValueConsumed(wood)).toBe(0);
  });

  it('ignores consumption when valuing production, and the reverse', () => {
    expect.assertions(2);
    const smith = job('s', 2, {}, { bronze: 0.1 });
    expect(getJobValueProduced(smith)).toBe(0);
    expect(getJobValueConsumed(smith)).toBeCloseTo(0.1 * 2 * RESOURCES.bronze.baseFactor * TICKS_PER_SECOND);
  });

  it('is zero with no workers', () => {
    expect.assertions(2);
    const idle = job('i', 0, { wood: 1 }, { food: 1 });
    expect(getJobValueProduced(idle)).toBe(0);
    expect(getJobValueConsumed(idle)).toBe(0);
  });
});

describe('sortJobs', () => {
  it('keeps the input order for priority, without touching the input', () => {
    expect.assertions(2);
    const input = [job('a', 1), job('b', 3), job('c', 2)];
    expect(ids(sortJobs(input, 'priority'))).toEqual(['a', 'b', 'c']);
    expect(ids(input)).toEqual(['a', 'b', 'c']);
  });

  it('sorts by workers in both directions, ties keeping priority order', () => {
    expect.assertions(3);
    const input = [job('a', 2), job('b', 3), job('c', 2), job('d', 1)];
    expect(ids(sortJobs(input, 'workers-desc'))).toEqual(['b', 'a', 'c', 'd']);
    expect(ids(sortJobs(input, 'workers-asc'))).toEqual(['d', 'a', 'c', 'b']);
    expect(ids(input)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('sorts by value produced, so a pricier resource outranks a cheaper one', () => {
    expect.assertions(3);
    expect(RESOURCES.iron.baseFactor).toBeGreaterThan(RESOURCES.wood.baseFactor);
    const input = [job('wood', 1, { wood: 1 }), job('iron', 1, { iron: 1 })];
    expect(ids(sortJobs(input, 'produced-desc'))).toEqual(['iron', 'wood']);
    expect(ids(sortJobs(input, 'produced-asc'))).toEqual(['wood', 'iron']);
  });

  it('sorts by value consumed', () => {
    expect.assertions(3);
    expect(RESOURCES.iron.baseFactor).toBeGreaterThan(RESOURCES.wood.baseFactor);
    const input = [job('wood', 1, {}, { wood: 1 }), job('iron', 1, {}, { iron: 1 })];
    expect(ids(sortJobs(input, 'consumed-desc'))).toEqual(['iron', 'wood']);
    expect(ids(sortJobs(input, 'consumed-asc'))).toEqual(['wood', 'iron']);
  });

  it('weighs the worker count into the value figure', () => {
    expect.assertions(1);
    const input = [job('few', 1, { wood: 1 }), job('many', 4, { wood: 1 })];
    expect(ids(sortJobs(input, 'produced-desc'))).toEqual(['many', 'few']);
  });
});
