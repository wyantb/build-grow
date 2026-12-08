import { describe, expect, it } from 'vitest';
import { JOBS } from '../../data/jobs.js';
import { RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';

/**
 * Catalog-wide value invariants. These read the job and resource catalogs
 * directly — they do not spin up an engine — so a balance change that
 * breaks the economy's value ratios fails here before it reaches the
 * simulation.
 *
 * `baseFactor` is a resource's gold-per-unit market price. A job that
 * turns raw materials into manufactured goods must be worth more than it
 * eats: the baseFactor-weighted value of its manufactured output must beat
 * the baseFactor-weighted value of its consumption by at least the market's
 * 50% buy spread. A job whose sole output is cultural influence (an
 * influence, rebirth-carried resource) must clear a higher bar, since it
 * produces no saleable stock at all.
 */

const valueOf = (amounts: Partial<Record<ResourceEnum, number>>): number =>
  Object.entries(amounts).reduce((sum, [key, amount]) => {
    const resource = RESOURCES[key as ResourceEnum];
    if (!resource || amount === undefined) {return sum;}

    return sum + amount * resource.baseFactor;
  }, 0);

const isInfluence = (key: ResourceEnum): boolean => RESOURCES[key]?.category === 'influence';

const manufacturedOutputValue = (job: typeof JOBS[string]): number =>
  Object.entries(job.production ?? {}).reduce((sum, [key, amount]) => {
    if (amount === undefined || isInfluence(key as ResourceEnum)) {return sum;}
    const resource = RESOURCES[key as ResourceEnum];
    if (!resource || resource.category !== 'manufactured') {return sum;}

    return sum + amount * resource.baseFactor;
  }, 0);

const consumedValue = (job: typeof JOBS[string]): number => valueOf(job.consumption ?? {});

describe('catalog value invariants', () => {
  it('a manufactured-good job produces at least 1.5× its consumed value', () => {
    expect.assertions(1);
    const failures: string[] = [];

    for (const [id, job] of Object.entries(JOBS)) {
      const manufactured = manufacturedOutputValue(job);
      if (manufactured <= 0) {continue;}

      const consumed = consumedValue(job);
      if (consumed === 0) {continue;}

      const ratio = manufactured / consumed;
      if (ratio < 1.5) {
        failures.push(`  ${id}: ${ratio.toFixed(3)} (need >= 1.500)`);
      }
    }

    expect(failures, `Jobs below the 1.5× manufactured-value floor:\n${failures.join('\n')}`).toEqual([]);
  });

  it('a cultural-influence-only job produces at least 1.75× its consumed value', () => {
    expect.assertions(1);
    const failures: string[] = [];

    for (const [id, job] of Object.entries(JOBS)) {
      const outputs = Object.keys(job.production ?? {});
      const onlyInfluence = outputs.length > 0 && outputs.every((k) => isInfluence(k as ResourceEnum));
      if (!onlyInfluence) {continue;}

      const influence = Object.entries(job.production ?? {})
        .filter(([key]) => key === 'cultural_influence')
        .reduce((sum, [, amount]) => sum + (amount ?? 0), 0);
      const consumed = consumedValue(job);
      if (consumed === 0) {continue;}

      const ratio = influence / consumed;
      if (ratio < 1.75) {
        failures.push(`  ${id}: ${ratio.toFixed(3)} (need >= 1.750)`);
      }
    }

    expect(failures, `Jobs below the 1.75× cultural-influence floor:\n${failures.join('\n')}`).toEqual([]);
  });

  it('the dramaturge produces cultural_influence at least 2× its consumed value', () => {
    expect.assertions(1);
    // The baseFactor convention (see tech_debt.md) sets the dramaturge's
    // rate at the consumed value doubled, since influence is a terminal,
    // rebirth-carried resource. That is a floor: a job may be overvalued,
    // but never take a serious haircut on what it consumes.
    const job = JOBS['dramaturge']!;
    const influence = job.production!.cultural_influence!;
    const consumed = consumedValue(job);
    expect(influence).toBeGreaterThanOrEqual(2 * consumed);
  });
});
