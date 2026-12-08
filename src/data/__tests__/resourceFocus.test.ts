import { describe, expect, it, beforeEach } from 'vitest';
import { JOBS, JOBS_BY_RESOURCE, jobProducesResource, jobUsesResource } from '../jobs.js';
import {
  BUILDING_TYPES,
  PRODUCER_BUILDINGS_BY_RESOURCE,
  buildingStoresResource,
  buildingRelevantToResource,
} from '../buildings.js';
import type { ResourceEnum } from '../resources.js';
import { isResourceFocusable, focusResource, getFocusedResource, clearResourceFocus } from '../../hooks/useResourceFocus.js';
import {
  isJobFilterableResource,
  getJobResourceFilter,
  setJobFilter,
  toggleJobFilter,
  clearJobResourceFilter,
} from '../../hooks/useJobResourceFilter.js';

const noTechs = new Set<string>();

describe('JOBS_BY_RESOURCE (producer map)', () => {
  it('lists the lumberjack under wood', () => {
    expect.assertions(1);
    expect(JOBS_BY_RESOURCE.get('wood')?.has('lumberjack')).toBe(true);
  });

  it('lists the farmer under food', () => {
    expect.assertions(1);
    expect(JOBS_BY_RESOURCE.get('food')?.has('farmer')).toBe(true);
  });

  it('lists the philosopher under both research and discourse', () => {
    expect.assertions(2);
    expect(JOBS_BY_RESOURCE.get('research')?.has('philosopher')).toBe(true);
    expect(JOBS_BY_RESOURCE.get('discourse')?.has('philosopher')).toBe(true);
  });

  it('lists the chief under research (computed in the engine, special-cased)', () => {
    expect.assertions(2);
    // The chief's research is derived from population in the engine, not a
    // per-tick production rate, so it is special-cased into the map.
    expect(JOBS_BY_RESOURCE.get('research')?.has('chief')).toBe(true);
    expect(jobProducesResource('chief', 'research')).toBe(true);
  });

  it('lists the librarian under research (a multiplier, special-cased)', () => {
    expect.assertions(3);
    expect(JOBS_BY_RESOURCE.get('research')?.has('librarian')).toBe(true);
    expect(jobProducesResource('librarian', 'research')).toBe(true);
    expect(jobUsesResource('librarian', 'research')).toBe(true);
  });

  it('does not list consumption-only jobs under their consumed resource', () => {
    expect.assertions(2);
    // The bronzesmith consumes bronze but produces nothing, so it is not a
    // producer of bronze (or anything).
    expect(JOBS_BY_RESOURCE.get('bronze')?.has('brazier_tender')).toBe(false);
    expect(JOBS_BY_RESOURCE.get('iron')?.has('blacksmith')).toBe(false);
  });

  it('jobProducesResource agrees with the map', () => {
    expect.assertions(4);
    expect(jobProducesResource('lumberjack', 'wood')).toBe(true);
    expect(jobProducesResource('lumberjack', 'food')).toBe(false);
    expect(jobProducesResource('philosopher', 'discourse')).toBe(true);
    expect(jobProducesResource('brazier_tender', 'bronze')).toBe(false);
  });

  it('every entry points at a job with a positive production rate for that resource', () => {
    expect.assertions(34);
    // The chief is the one exception: its research is engine-computed
    // (from population), not a per-tick production rate, so it is
    // special-cased into the map rather than discovered by the rate scan.
    for (const [resKey, jobIds] of JOBS_BY_RESOURCE) {
      for (const jobId of jobIds) {
        if (jobId === 'chief' || JOBS[jobId]?.boosts?.resource === resKey) { continue; }
        const job = JOBS[jobId];
        if (!job) {
          expect.fail(`${jobId} should exist in JOBS`);

          return;
        }
        const rate = job.production[resKey as ResourceEnum] ?? 0;
        expect(rate, `${jobId} should produce ${resKey}`).toBeGreaterThan(0);
      }
    }
  });
});

describe('PRODUCER_BUILDINGS_BY_RESOURCE', () => {
  it('lists the lumberjack post under wood', () => {
    expect.assertions(1);
    expect(PRODUCER_BUILDINGS_BY_RESOURCE.get('wood')?.has('lumberjack')).toBe(true);
  });

  it('lists the farm under food', () => {
    expect.assertions(1);
    expect(PRODUCER_BUILDINGS_BY_RESOURCE.get('food')?.has('farm')).toBe(true);
  });

  it('lists the estate under research (via the chief, special-cased)', () => {
    expect.assertions(1);
    // The chief produces research (engine-computed), so the estate — its
    // building — is a producer building for research.
    expect(PRODUCER_BUILDINGS_BY_RESOURCE.get('research')?.has('estate')).toBe(true);
  });

  it('does not list storage-only or jobless buildings', () => {
    expect.assertions(48);
    // The shed stores resources but has no mapped producer job, so it is not
    // a producer building for any resource.
    for (const set of PRODUCER_BUILDINGS_BY_RESOURCE.values()) {
      expect(set.has('shed')).toBe(false);
    }
    // The hut has no job at all.
    for (const set of PRODUCER_BUILDINGS_BY_RESOURCE.values()) {
      expect(set.has('hut')).toBe(false);
    }
  });
});

describe('buildingStoresResource (tech-aware storage)', () => {
  const shed = BUILDING_TYPES.find((b) => b.id === 'shed')!;

  it('the shed stores wood and stone with no tech', () => {
    expect.assertions(2);
    expect(buildingStoresResource(shed, 'wood', noTechs)).toBe(true);
    expect(buildingStoresResource(shed, 'stone', noTechs)).toBe(true);
  });

  it('the shed does not store a resource it has no bonus for', () => {
    expect.assertions(1);
    expect(buildingStoresResource(shed, 'food', noTechs)).toBe(false);
  });
});

describe('buildingRelevantToResource (combined check)', () => {
  const lumberjackPost = BUILDING_TYPES.find((b) => b.id === 'lumberjack')!;
  const shed = BUILDING_TYPES.find((b) => b.id === 'shed')!;
  const hut = BUILDING_TYPES.find((b) => b.id === 'hut')!;

  it('a producer building is relevant to its produced resource', () => {
    expect.assertions(1);
    expect(buildingRelevantToResource(lumberjackPost, 'wood', noTechs)).toBe(true);
  });

  it('a storage building is relevant to its stored resource', () => {
    expect.assertions(1);
    expect(buildingRelevantToResource(shed, 'wood', noTechs)).toBe(true);
  });

  it('an unrelated building is not relevant', () => {
    expect.assertions(2);
    // The hut neither stores nor produces anything.
    expect(buildingRelevantToResource(hut, 'wood', noTechs)).toBe(false);
    expect(buildingRelevantToResource(hut, 'food', noTechs)).toBe(false);
  });

  it('a building is relevant when either clause holds', () => {
    expect.assertions(2);
    // The shed is relevant to wood via storage even though it is not a
    // producer building.
    expect(PRODUCER_BUILDINGS_BY_RESOURCE.get('wood')?.has('shed')).toBe(false);
    expect(buildingRelevantToResource(shed, 'wood', noTechs)).toBe(true);
  });
});

describe('useResourceFocus (eligibility + signal)', () => {
  // The focus signal is module-scoped, so it survives across tests. Reset
  // it before each so a previous test's focus does not bleed in.
  beforeEach(() => {
    clearResourceFocus();
  });

  it('raw materials and manufactured goods are focusable', () => {
    expect.assertions(4);
    expect(isResourceFocusable('wood')).toBe(true);
    expect(isResourceFocusable('food')).toBe(true);
    expect(isResourceFocusable('bronze')).toBe(true);
    expect(isResourceFocusable('manuscript')).toBe(true);
  });

  it('research and maps are focusable', () => {
    expect.assertions(2);
    expect(isResourceFocusable('research')).toBe(true);
    expect(isResourceFocusable('geo_knowledge')).toBe(true);
  });

  it('gold is not focusable', () => {
    expect.assertions(1);
    expect(isResourceFocusable('gold')).toBe(false);
  });

  it('influence resources are not focusable', () => {
    expect.assertions(4);
    expect(isResourceFocusable('cultural_influence')).toBe(false);
    expect(isResourceFocusable('production_influence')).toBe(false);
    expect(isResourceFocusable('scientific_influence')).toBe(false);
    expect(isResourceFocusable('world_influence')).toBe(false);
  });

  it('focusResource sets the focus for a focusable resource', () => {
    expect.assertions(1);
    focusResource('wood');
    expect(getFocusedResource()).toBe('wood');
  });

  it('focusResource is a no-op for a non-focusable resource', () => {
    expect.assertions(2);
    focusResource('gold');
    expect(getFocusedResource()).toBe(null);
    focusResource('wood');
    focusResource('cultural_influence');
    expect(getFocusedResource()).toBe('wood');
  });

  it('clearResourceFocus resets to null', () => {
    expect.assertions(1);
    focusResource('food');
    clearResourceFocus();
    expect(getFocusedResource()).toBe(null);
  });
});

describe('jobUsesResource (producer OR consumer)', () => {
  it('is true for a producer job and its produced resource', () => {
    expect.assertions(2);
    expect(jobUsesResource('lumberjack', 'wood')).toBe(true);
    expect(jobUsesResource('farmer', 'food')).toBe(true);
  });

  it('is true for a consumer job and its consumed resource', () => {
    expect.assertions(2);
    // The brazier_tender burns bronze but produces nothing; it still
    // *uses* bronze, so the Jobs filter surfaces it alongside the
    // bronzesmith that makes the bronze.
    expect(jobUsesResource('brazier_tender', 'bronze')).toBe(true);
    expect(jobUsesResource('blacksmith', 'iron')).toBe(true);
  });

  it('is false when a job neither produces nor consumes the resource', () => {
    expect.assertions(2);
    expect(jobUsesResource('lumberjack', 'food')).toBe(false);
    expect(jobUsesResource('brazier_tender', 'wood')).toBe(false);
  });

  it('agrees with jobProducesResource for production', () => {
    expect.assertions(2);
    // jobUsesResource is a superset of jobProducesResource: every producer
    // is a user, but consumers are users too.
    expect(jobUsesResource('philosopher', 'discourse')).toBe(true);
    expect(jobUsesResource('chief', 'research')).toBe(true);
  });
});

describe('useJobResourceFilter (Jobs-tab filter signal)', () => {
  // Module-scoped signal: reset before each test so a prior filter does
  // not bleed across.
  beforeEach(() => {
    clearJobResourceFilter();
  });

  it('gold and the influence currencies are not filterable', () => {
    expect.assertions(3);
    expect(isJobFilterableResource('gold')).toBe(false);
    expect(isJobFilterableResource('cultural_influence')).toBe(false);
    expect(isJobFilterableResource('world_influence')).toBe(false);
  });

  it('research is a Jobs filter target', () => {
    expect.assertions(1);
    expect(isJobFilterableResource('research')).toBe(true);
  });

  it('raw and manufactured resources are filterable', () => {
    expect.assertions(2);
    expect(isJobFilterableResource('wood')).toBe(true);
    expect(isJobFilterableResource('bronze')).toBe(true);
  });

  it('setJobFilter sets the filter for a filterable resource', () => {
    expect.assertions(1);
    setJobFilter('wood');
    expect(getJobResourceFilter()).toBe('wood');
  });

  it('setJobFilter ignores a non-filterable resource', () => {
    expect.assertions(2);
    setJobFilter('gold');
    expect(getJobResourceFilter()).toBe(null);
    setJobFilter('wood');
    setJobFilter('cultural_influence');
    expect(getJobResourceFilter()).toBe('wood');
  });

  it('setJobFilter(null) clears the filter', () => {
    expect.assertions(1);
    setJobFilter('food');
    setJobFilter(null);
    expect(getJobResourceFilter()).toBe(null);
  });

  it('toggleJobFilter sets a fresh resource', () => {
    expect.assertions(1);
    toggleJobFilter('wood');
    expect(getJobResourceFilter()).toBe('wood');
  });

  it('toggleJobFilter clears when toggling the active resource', () => {
    expect.assertions(1);
    setJobFilter('wood');
    toggleJobFilter('wood');
    expect(getJobResourceFilter()).toBe(null);
  });

  it('toggleJobFilter swaps to a different resource', () => {
    expect.assertions(1);
    setJobFilter('wood');
    toggleJobFilter('stone');
    expect(getJobResourceFilter()).toBe('stone');
  });

  it('toggleJobFilter ignores a non-filterable resource', () => {
    expect.assertions(1);
    toggleJobFilter('gold');
    expect(getJobResourceFilter()).toBe(null);
  });

  it('clearJobResourceFilter resets to null', () => {
    expect.assertions(1);
    setJobFilter('food');
    clearJobResourceFilter();
    expect(getJobResourceFilter()).toBe(null);
  });
});
