import { RESOURCES } from './resources.js';
import type { ResourceEnum } from './resources.js';
import { JOBS, getJobCategoryPills } from './jobs.js';
import { TICKS_PER_SECOND } from '../systems/ticks.js';

/**
 * How the Jobs tab narrows and orders its list, as pure functions over the
 * job catalog and the jobs' current worker counts.
 */

/**
 * A category the Jobs tab can filter by. These are the job-row pill
 * categories; `manufactured` matches every manufactured job, and
 * `manufactured:N` only the jobs whose highest manufactured tier is N.
 * `aether` and `steam` are not pills: they select the jobs flagged
 * `aetherTech` and `steamtech`.
 */
export type JobCategoryFilter =
  | 'raw'
  | 'scientific'
  | 'boost'
  | 'aether'
  | 'steam'
  | 'manufactured'
  | `manufactured:${number}`;

/** The orders the Jobs tab can list jobs in. `priority` is the player's own order. */
export type JobSortKey =
  | 'priority'
  | 'workers-asc'
  | 'workers-desc'
  | 'produced-asc'
  | 'produced-desc'
  | 'consumed-asc'
  | 'consumed-desc';

/** The sort select's options, in display order. */
export const JOB_SORT_OPTIONS: ReadonlyArray<{ key: JobSortKey; label: string }> = [
  { key: 'priority', label: 'Priority order (default)' },
  { key: 'workers-desc', label: 'Workers (most first)' },
  { key: 'workers-asc', label: 'Workers (fewest first)' },
  { key: 'produced-desc', label: 'Value produced (most first)' },
  { key: 'produced-asc', label: 'Value produced (least first)' },
  { key: 'consumed-desc', label: 'Value consumed (most first)' },
  { key: 'consumed-asc', label: 'Value consumed (least first)' },
];

/** True when a string is a category filter value, as a select reports it. */
export const isJobCategoryFilter = (value: string): value is JobCategoryFilter => {
  if (value === 'raw' || value === 'scientific' || value === 'boost'
    || value === 'aether' || value === 'steam' || value === 'manufactured') {
    return true;
  }
  if (!value.startsWith('manufactured:')) { return false; }
  const tier = Number(value.slice('manufactured:'.length));

  return Number.isInteger(tier) && tier >= 1;
};

/** True when a string names a sort order. */
export const isJobSortKey = (value: string): value is JobSortKey =>
  JOB_SORT_OPTIONS.some((option) => option.key === value);

/** True when a job carries a pill the category filter selects. */
export const jobMatchesCategory = (jobId: string, filter: JobCategoryFilter): boolean => {
  if (filter === 'aether') { return JOBS[jobId]?.aetherTech === true; }
  if (filter === 'steam') { return JOBS[jobId]?.steamtech === true; }

  const pills = getJobCategoryPills(jobId);

  if (filter.startsWith('manufactured:')) {
    const tier = Number(filter.slice('manufactured:'.length));

    return pills.some((pill) => pill.category === 'manufactured' && pill.tier === tier);
  }

  return pills.some((pill) => pill.category === filter);
};

/**
 * The category select's options for the given jobs: only categories at least
 * one of those jobs belongs to, so the list never names a tier the player has
 * not reached. Ordered like the pills: raw, manufactured (all, then each tier),
 * scientific, boost, aether, steam.
 */
export const getJobCategoryFilterOptions = (
  jobIds: readonly string[],
): Array<{ value: JobCategoryFilter; label: string }> => {
  const categories = new Set<string>();
  const tiers = new Set<number>();
  let hasAether = false;
  let hasSteam = false;

  for (const jobId of jobIds) {
    if (JOBS[jobId]?.aetherTech) { hasAether = true; }
    if (JOBS[jobId]?.steamtech) { hasSteam = true; }
    for (const pill of getJobCategoryPills(jobId)) {
      categories.add(pill.category);
      if (pill.category === 'manufactured' && pill.tier !== undefined) {
        tiers.add(pill.tier);
      }
    }
  }

  const options: Array<{ value: JobCategoryFilter; label: string }> = [];
  if (categories.has('raw')) { options.push({ value: 'raw', label: 'Raw' }); }
  if (categories.has('manufactured')) {
    options.push({ value: 'manufactured', label: 'Manufacturing' });
  }
  if (categories.has('scientific')) { options.push({ value: 'scientific', label: 'Science' }); }
  if (categories.has('boost')) { options.push({ value: 'boost', label: 'Boost' }); }
  if (hasAether) { options.push({ value: 'aether', label: 'Aether' }); }
  if (hasSteam) { options.push({ value: 'steam', label: 'Steam' }); }
  if (categories.has('manufactured')) {
    for (const tier of [...tiers].sort((a, b) => a - b)) {
      options.push({ value: `manufactured:${tier}`, label: `Manufacturing T${tier}` });
    }
  }

  return options;
};

/** The slice of a job the sort reads. */
export interface SortableJob {
  id: string;
  workers: number;
  production: Partial<Record<ResourceEnum, number>>;
  consumption: Partial<Record<ResourceEnum, number>>;
}

const valueOf = (
  rates: Partial<Record<ResourceEnum, number>>,
  workers: number,
): number => {
  let total = 0;

  for (const [key, rate] of Object.entries(rates)) {
    if (rate === undefined || rate <= 0) { continue; }
    const entry = RESOURCES[key as ResourceEnum];
    if (!entry) { continue; }
    total += rate * workers * entry.baseFactor;
  }

  return total * TICKS_PER_SECOND;
};

/**
 * What the job's workers produce per second, each resource's rate weighted by
 * its baseFactor so unlike resources compare. Consumption is ignored, and so
 * are boosts and worker stats: the figure is the catalog rate times the
 * worker count.
 */
export const getJobValueProduced = (job: SortableJob): number =>
  valueOf(job.production, job.workers);

/** What the job's workers consume per second, weighted by baseFactor the same way. */
export const getJobValueConsumed = (job: SortableJob): number =>
  valueOf(job.consumption, job.workers);

/**
 * The jobs in the given order, as a new array. `priority` keeps the input
 * order; every other key sorts by its figure, and jobs that tie keep their
 * priority order.
 */
export const sortJobs = <T extends SortableJob>(jobs: readonly T[], key: JobSortKey): T[] => {
  const copy = [...jobs];
  if (key === 'priority') { return copy; }

  const [field, direction] = key.split('-') as ['workers' | 'produced' | 'consumed', 'asc' | 'desc'];
  const figure = (job: T): number => {
    if (field === 'workers') { return job.workers; }

    return field === 'produced' ? getJobValueProduced(job) : getJobValueConsumed(job);
  };
  const sign = direction === 'asc' ? 1 : -1;

  return copy.sort((a, b) => sign * (figure(a) - figure(b)));
};
