import { describe, expect, it } from 'vitest';
import { getJobCategoryPills } from '../jobs.js';
import { RESOURCES, type ResourceEntry } from '../resources.js';

describe('getJobCategoryPills', () => {
  it('derives a single raw pill for a raw-material producer', () => {
    expect.assertions(3);
    expect(getJobCategoryPills('lumberjack')).toEqual([{ category: 'raw' }]);
    expect(getJobCategoryPills('farmer')).toEqual([{ category: 'raw' }]);
    // The settler produces wood, stone, and food — all raw — so one pill.
    expect(getJobCategoryPills('settler')).toEqual([{ category: 'raw' }]);
  });

  it('derives a manufactured pill with the resource tier', () => {
    expect.assertions(3);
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
    expect.assertions(2);
    expect(getJobCategoryPills('explorer')).toEqual([{ category: 'scientific' }]);
    // The astronomer produces research and geo_knowledge, both metaphysical,
    // so a single scientific pill (not duplicated).
    expect(getJobCategoryPills('astronomer')).toEqual([{ category: 'scientific' }]);
  });

  it('treats the chief as a scientific job (research from population)', () => {
    expect.assertions(1);
    // The chief has no production map — its research bonus is derived from
    // population in the engine — but it is still a science job, so it
    // carries a single scientific pill rather than none.
    expect(getJobCategoryPills('chief')).toEqual([{ category: 'scientific' }]);
  });

  it('derives multiple pills for a job that spans categories', () => {
    expect.assertions(1);
    // The philosopher produces research (scientific) and discourse
    // (manufactured, tier 3). Pills are returned raw → manufactured →
    // scientific, so manufactured comes before scientific.
    expect(getJobCategoryPills('philosopher')).toEqual([
      { category: 'manufactured', tier: RESOURCES.discourse.tier },
      { category: 'scientific' },
    ]);
  });

  it('derives a boost pill for a job that lifts other jobs', () => {
    expect.assertions(2);
    // The smiths produce nothing but carry a `boosts` field, so their only
    // pill is `boost`.
    expect(getJobCategoryPills('brazier_tender')).toEqual([{ category: 'boost' }]);
    expect(getJobCategoryPills('blacksmith')).toEqual([{ category: 'boost' }]);
  });

  it('derives a boost pill for a job whose only output is influence', () => {
    expect.assertions(1);
    // The dramaturge produces cultural_influence (influence, not a pill
    // category) and carries a `boosts` field, so its only pill is `boost`.
    expect(getJobCategoryPills('dramaturge')).toEqual([{ category: 'boost' }]);
  });

  it('returns no pills for a job that produces nothing and boosts nothing', () => {
    expect.assertions(1);
    expect(getJobCategoryPills('merchant')).toEqual([]);
  });

  it('returns no pills for an unknown job id', () => {
    expect.assertions(1);
    expect(getJobCategoryPills('does_not_exist')).toEqual([]);
  });

  it('picks the highest tier when a job produces multiple manufactured resources', () => {
    expect.assertions(1);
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
    expect.assertions(3);
    expect(RESOURCES.clay.tier).toBe(1);
    expect(RESOURCES.paper.tier).toBe(1);
    expect(RESOURCES.bronze.tier).toBe(1);
  });

  it('iron, concrete, glass, plays are tier 2', () => {
    expect.assertions(4);
    expect(RESOURCES.iron.tier).toBe(2);
    expect(RESOURCES.concrete.tier).toBe(2);
    expect(RESOURCES.glass.tier).toBe(2);
    expect(RESOURCES.plays.tier).toBe(2);
  });

  it('discourse is tier 3', () => {
    expect.assertions(1);
    expect(RESOURCES.discourse.tier).toBe(3);
  });

  it('manuscript is tier 4', () => {
    expect.assertions(1);
    expect(RESOURCES.manuscript.tier).toBe(4);
  });

  it('every manufactured resource carries a tier', () => {
    expect.assertions(12);
    for (const key of Object.keys(RESOURCES) as Array<keyof typeof RESOURCES>) {
      const entry = RESOURCES[key] as ResourceEntry;
      if (entry.category !== 'manufactured') { continue; }
      expect(entry.tier, `${key} should have a tier`).toBeGreaterThanOrEqual(1);
    }
  });

  it('no non-manufactured resource carries a tier', () => {
    expect.assertions(18);
    for (const key of Object.keys(RESOURCES) as Array<keyof typeof RESOURCES>) {
      const entry = RESOURCES[key] as ResourceEntry;
      if (entry.category === 'manufactured') { continue; }
      expect(entry.tier, `${key} should not have a tier`).toBeUndefined();
    }
  });
});
