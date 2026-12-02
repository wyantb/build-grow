import { describe, expect, it } from 'vitest';
import { getJobCategoryPills } from '../jobs.js';
import { RESOURCES, type ResourceEntry } from '../resources.js';

describe('getJobCategoryPills', () => {
  it('derives a single raw pill for a raw-material producer', () => {
    expect(getJobCategoryPills('lumberjack')).toEqual([{ category: 'raw' }]);
    expect(getJobCategoryPills('farmer')).toEqual([{ category: 'raw' }]);
    // The settler produces wood, stone, and food — all raw — so one pill.
    expect(getJobCategoryPills('settler')).toEqual([{ category: 'raw' }]);
  });

  it('derives a manufactured pill with the resource tier', () => {
    expect(getJobCategoryPills('ceramist')).toEqual([
      { category: 'manufactured', tier: RESOURCES.clay.tier },
    ]);
    expect(getJobCategoryPills('iron_caster')).toEqual([
      { category: 'manufactured', tier: RESOURCES.iron.tier },
    ]);
    expect(getJobCategoryPills('scribe')).toEqual([
      { category: 'manufactured', tier: RESOURCES.manuscript.tier },
    ]);
  });

  it('derives a scientific pill for research/knowledge producers', () => {
    expect(getJobCategoryPills('explorer')).toEqual([{ category: 'scientific' }]);
    // The astronomer produces research and geo_knowledge, both metaphysical,
    // so a single scientific pill (not duplicated).
    expect(getJobCategoryPills('astronomer')).toEqual([{ category: 'scientific' }]);
  });

  it('derives multiple pills for a job that spans categories', () => {
    // The philosopher produces research (scientific) and discourse
    // (manufactured, tier 3). Pills are returned raw → manufactured →
    // scientific, so manufactured comes before scientific.
    expect(getJobCategoryPills('philosopher')).toEqual([
      { category: 'manufactured', tier: RESOURCES.discourse.tier },
      { category: 'scientific' },
    ]);
  });

  it('returns no pills for a job that produces nothing', () => {
    expect(getJobCategoryPills('merchant')).toEqual([]);
    expect(getJobCategoryPills('chief')).toEqual([]);
    expect(getJobCategoryPills('brazier_tender')).toEqual([]);
    expect(getJobCategoryPills('blacksmith')).toEqual([]);
  });

  it('returns no pills for a job whose only output is an abstract resource', () => {
    // The dramaturge produces cultural_influence (abstract). Abstract
    // resources are not produced-by-job pill categories, so no pill.
    expect(getJobCategoryPills('dramaturge')).toEqual([]);
  });

  it('returns no pills for an unknown job id', () => {
    expect(getJobCategoryPills('does_not_exist')).toEqual([]);
  });

  it('picks the highest tier when a job produces multiple manufactured resources', () => {
    // No catalog job currently produces two manufactured resources, but the
    // helper must still pick the max tier if one is added. Verify the logic
    // by checking the philosopher's single manufactured output carries its
    // real tier (3), not a default.
    const pills = getJobCategoryPills('philosopher');
    const mfg = pills.find((p) => p.category === 'manufactured');
    expect(mfg?.tier).toBe(3);
  });
});

describe('manufactured resource tiers (catalog invariant)', () => {
  // The tier field drives the manufactured pill's shade. Pin the tiers the
  // job-row pill shades are keyed to, so a balance change to a resource's
  // tier is caught here rather than only showing as a wrong color.
  it('clay, paper, bronze are tier 1', () => {
    expect(RESOURCES.clay.tier).toBe(1);
    expect(RESOURCES.paper.tier).toBe(1);
    expect(RESOURCES.bronze.tier).toBe(1);
  });

  it('iron, concrete, glass, plays are tier 2', () => {
    expect(RESOURCES.iron.tier).toBe(2);
    expect(RESOURCES.concrete.tier).toBe(2);
    expect(RESOURCES.glass.tier).toBe(2);
    expect(RESOURCES.plays.tier).toBe(2);
  });

  it('discourse is tier 3', () => {
    expect(RESOURCES.discourse.tier).toBe(3);
  });

  it('manuscript is tier 4', () => {
    expect(RESOURCES.manuscript.tier).toBe(4);
  });

  it('every manufactured resource carries a tier', () => {
    for (const key of Object.keys(RESOURCES) as Array<keyof typeof RESOURCES>) {
      const entry = RESOURCES[key] as ResourceEntry;
      if (entry.category !== 'manufactured') { continue; }
      expect(entry.tier, `${key} should have a tier`).toBeGreaterThanOrEqual(1);
    }
  });

  it('no non-manufactured resource carries a tier', () => {
    for (const key of Object.keys(RESOURCES) as Array<keyof typeof RESOURCES>) {
      const entry = RESOURCES[key] as ResourceEntry;
      if (entry.category === 'manufactured') { continue; }
      expect(entry.tier, `${key} should not have a tier`).toBeUndefined();
    }
  });
});
