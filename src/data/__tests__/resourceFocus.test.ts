import { describe, expect, it, beforeEach } from 'vitest';
import { JOBS, JOBS_BY_RESOURCE, jobProducesResource, jobUsesResource, getResourceTabEntries, getGoldTabEntries, getAetherTabEntries, getAvailableJobIds } from '../jobs.js';
import {
  BUILDING_TYPES,
  PRODUCER_BUILDINGS_BY_RESOURCE,
  buildingStoresResource,
  buildingRelevantToResource,
  buildingProvidesHousing,
} from '../buildings.js';
import type { ResourceEnum } from '../resources.js';
import { isResourceFocusable, focusResource, getFocusedResource, clearResourceFocus } from '../../hooks/useResourceFocus.js';
import {
  isJobFilterableResource,
  getJobResourceFilter,
  setJobFilter,
} from '../../hooks/useJobResourceFilter.js';
import { getResourceTab, openResourceTab, resetResourceTab, pinTrades, getPinnedTrades } from '../../hooks/useResourceTab.js';
import { MARKET_RESOURCES, getListedTrades } from '../market.js';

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
    expect.assertions(44);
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
    expect.assertions(66);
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

describe('affectsResources', () => {
  it.each(['supply_administrator', 'diviner'])('lists %s for every resource it affects', (jobId) => {
    expect.assertions(1 + 3 * (JOBS[jobId]!.affectsResources?.length ?? 0));
    const affected = JOBS[jobId]!.affectsResources ?? [];

    expect(affected.length).toBeGreaterThan(0);
    for (const key of affected) {
      expect(jobUsesResource(jobId, key)).toBe(true);
      expect(getResourceTabEntries(key, [jobId]).jobIds).toEqual([jobId]);
      expect(getResourceTabEntries(key, []).buildingIds.has(JOBS[jobId]!.buildingId!)).toBe(true);
    }
  });

  it('lists the diviner on the maps tab', () => {
    expect.assertions(1);
    expect(JOBS['diviner']!.affectsResources).toContain('geo_knowledge');
  });

  it('leaves a job without the field unaffected', () => {
    expect.assertions(3);
    expect(JOBS['lumberjack']!.affectsResources).toBeUndefined();
    expect(jobUsesResource('lumberjack', 'paper')).toBe(false);
    expect(getResourceTabEntries('paper', ['lumberjack']).jobIds).toEqual([]);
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
    setJobFilter(null);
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
});

describe('useResourceTab (resource tab signal)', () => {
  // Module-scoped signal: reset before each test.
  beforeEach(() => {
    resetResourceTab();
  });

  it('has no resource before one is opened', () => {
    expect.assertions(1);
    expect(getResourceTab()).toBe(null);
  });

  it('openResourceTab targets a focusable resource', () => {
    expect.assertions(1);
    openResourceTab('wood');
    expect(getResourceTab()).toBe('wood');
  });

  it('openResourceTab retargets the tab to another resource', () => {
    expect.assertions(1);
    openResourceTab('wood');
    openResourceTab('stone');
    expect(getResourceTab()).toBe('stone');
  });

  it('openResourceTab ignores a non-focusable resource', () => {
    expect.assertions(2);
    openResourceTab('cultural_influence');
    expect(getResourceTab()).toBe(null);
    openResourceTab('wood');
    openResourceTab('cultural_influence');
    expect(getResourceTab()).toBe('wood');
  });

  it('resetResourceTab removes the target', () => {
    expect.assertions(1);
    openResourceTab('food');
    resetResourceTab();
    expect(getResourceTab()).toBe(null);
  });

  it('opening the resource the tab already shows keeps the tab', () => {
    expect.assertions(3);
    expect(openResourceTab('wood')).toBe(true);
    expect(openResourceTab('wood')).toBe(true);
    expect(getResourceTab()).toBe('wood');
  });

  it('population can have a tab like a resource', () => {
    expect.assertions(2);
    expect(openResourceTab('population')).toBe(true);
    expect(getResourceTab()).toBe('population');
  });

  it('does not touch the Jobs-tab filter', () => {
    expect.assertions(2);
    setJobFilter('stone');
    openResourceTab('wood');
    expect(getJobResourceFilter()).toBe('stone');
    expect(getResourceTab()).toBe('wood');
    setJobFilter(null);
  });
});

describe('getResourceTabEntries (jobs and the buildings housing them)', () => {
  const allJobIds = Object.keys(JOBS);

  it('lists exactly the jobs that use the resource, in the order given', () => {
    expect.assertions(1);
    const { jobIds } = getResourceTabEntries('wood', allJobIds);
    expect(jobIds).toEqual(allJobIds.filter((id) => jobUsesResource(id, 'wood')));
  });

  it('lists the lumberjack post for wood', () => {
    expect.assertions(1);
    const { buildingIds } = getResourceTabEntries('wood', allJobIds);
    expect(buildingIds.has('lumberjack')).toBe(true);
  });

  it('lists the building of a consumer job too', () => {
    expect.assertions(2);
    const consumer = allJobIds.find(
      (id) => !jobProducesResource(id, 'bronze') && jobUsesResource(id, 'bronze'),
    );
    expect(consumer).toBeDefined();
    const { buildingIds } = getResourceTabEntries('bronze', allJobIds);
    expect(buildingIds.has(JOBS[consumer ?? '']?.buildingId ?? ('' as never))).toBe(true);
  });

  it('names only buildings that house a listed job', () => {
    expect.assertions(1);
    const { jobIds, buildingIds } = getResourceTabEntries('food', allJobIds);
    const housing = new Set(jobIds.map((id) => JOBS[id]?.buildingId));
    expect([...buildingIds].every((id) => housing.has(id))).toBe(true);
  });

  it('leaves out jobs that are not in the visible list', () => {
    expect.assertions(2);
    const visible = getAvailableJobIds({}, allJobIds);
    const { jobIds } = getResourceTabEntries('wood', visible);
    expect(jobIds.every((id) => visible.includes(id))).toBe(true);
    expect(getResourceTabEntries('wood', []).jobIds).toEqual([]);
  });

  it('lists a building whose job is not visible yet, by the job it would add', () => {
    expect.assertions(3);
    const unbuilt = getAvailableJobIds({}, allJobIds);
    const { jobIds, buildingIds } = getResourceTabEntries('iron_ore', unbuilt);
    expect(buildingIds.has('iron_mine')).toBe(true);
    expect(jobIds.some((id) => JOBS[id]?.buildingId === 'iron_mine')).toBe(false);
    expect(getResourceTabEntries('iron_ore', []).buildingIds.has('iron_mine')).toBe(true);
  });
});

describe('buildingProvidesHousing', () => {
  const type = (id: string) => BUILDING_TYPES.find((t) => t.id === id)!;

  it('huts always provide housing', () => {
    expect.assertions(1);
    expect(buildingProvidesHousing(type('hut'), noTechs)).toBe(true);
  });

  it('a building with an ungated housing bonus provides housing', () => {
    expect.assertions(1);
    expect(buildingProvidesHousing(type('shaman_hut'), noTechs)).toBe(true);
  });

  it('a tech-gated housing building qualifies only once the tech is researched', () => {
    expect.assertions(2);
    expect(buildingProvidesHousing(type('farm'), noTechs)).toBe(false);
    expect(buildingProvidesHousing(type('farm'), new Set(['farm_houses']))).toBe(true);
  });

  it('a building with no housing does not qualify', () => {
    expect.assertions(1);
    expect(buildingProvidesHousing(type('lumberjack'), new Set(['farm_houses']))).toBe(false);
  });
});

describe('gold tab', () => {
  beforeEach(() => {
    resetResourceTab();
  });

  it('gold can have a tab but is still not focusable', () => {
    expect.assertions(3);
    expect(isResourceFocusable('gold')).toBe(false);
    expect(openResourceTab('gold')).toBe(true);
    expect(getResourceTab()).toBe('gold');
  });

  it('lists the merchant building, the caravanserai and the merchant job', () => {
    expect.assertions(3);
    const entries = getGoldTabEntries(['lumberjack', 'merchant']);

    expect(entries.jobIds).toEqual(['merchant']);
    expect(entries.buildingIds.has('market')).toBe(true);
    expect(entries.buildingIds.has('caravanserai')).toBe(true);
  });

  it('pinned trades stay listed after their orders are cleared, and new orders are added', () => {
    expect.assertions(3);
    const [first, second] = MARKET_RESOURCES;

    expect(first).toBeDefined();
    expect(getListedTrades([first!], { buys: {}, sells: {} })).toEqual([first]);
    expect(getListedTrades([first!], { buys: { [second!]: 1 }, sells: {} })).toEqual([first, second]);
  });

  it('pins are dropped when the tab is reset or retargeted', () => {
    expect.assertions(3);
    pinTrades([MARKET_RESOURCES[0]!]);
    expect(getPinnedTrades()).toHaveLength(1);
    openResourceTab('wood');
    expect(getPinnedTrades()).toHaveLength(0);
    pinTrades([MARKET_RESOURCES[0]!]);
    resetResourceTab();
    expect(getPinnedTrades()).toHaveLength(0);
  });
});

describe('producer and consumer jobs on a resource tab', () => {
  const allJobs = Object.keys(JOBS);

  it('lists a job in both sections when it produces and boosts, and consumes', () => {
    expect.assertions(4);
    const paper = getResourceTabEntries('paper', allJobs);
    expect(paper.producerJobIds).toContain('supply_administrator');
    expect(paper.consumerJobIds).toContain('supply_administrator');
    expect(paper.producerJobIds).toContain('paper_maker');
    expect(paper.consumerJobIds).not.toContain('paper_maker');
  });

  it('lists a booster that consumes nothing of the resource as a producer only', () => {
    expect.assertions(2);
    const maps = getResourceTabEntries('geo_knowledge', allJobs);
    expect(maps.producerJobIds).toContain('diviner');
    expect(maps.consumerJobIds).toEqual([]);
  });

  it('lists the merchant as the gold producer', () => {
    expect.assertions(2);
    const gold = getGoldTabEntries(allJobs);
    expect(gold.producerJobIds).toEqual(['merchant']);
    expect(gold.consumerJobIds).toEqual([]);
  });

  it('lists every aether job as a consumer of the pool', () => {
    expect.assertions(2);
    const aether = getAetherTabEntries(allJobs);
    expect(aether.producerJobIds).toEqual([]);
    expect(aether.consumerJobIds).toEqual(allJobs.filter((id) => JOBS[id]!.aetherTech));
  });

  it('leaves a section empty when no job fits it', () => {
    expect.assertions(2);
    const food = getResourceTabEntries('food', allJobs);
    expect(food.producerJobIds.length).toBeGreaterThan(0);
    expect(food.consumerJobIds).toEqual([]);
  });
});
