import { describe, expect, it } from 'vitest';
import { JOBS } from '../../data/jobs.js';
import { TECHNOLOGIES } from '../../data/technologies.js';

/**
 * Jobs name techs as plain strings (boosts, consumptive boosts, upgrades), so
 * a renamed or mistyped tech id would otherwise fail silently.
 */
const referencedTechs = (job: typeof JOBS[string]): string[] => [
  ...Object.keys(job.boosts?.byTech ?? {}),
  ...Object.keys(job.consumptiveBoost?.byTech ?? {}),
  ...(job.techUpgrades ?? []).map((upgrade) => upgrade.requiresTech),
];

describe('job tech references', () => {
  it('only names techs that exist', () => {
    expect.assertions(1);

    const unknown = Object.values(JOBS).flatMap((job) =>
      referencedTechs(job)
        .filter((techId) => !(techId in TECHNOLOGIES))
        .map((techId) => `${job.id}: ${techId}`));

    expect(unknown).toEqual([]);
  });
});
