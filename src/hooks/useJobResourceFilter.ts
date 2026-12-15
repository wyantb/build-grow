import { createSignal } from 'solid-js';
import type { ResourceEnum } from '../data/resources.js';
import type { JobCategoryFilter, JobSortKey } from '../data/jobListing.js';
import { isResourceFocusable } from './useResourceFocus.js';

/**
 * How the Jobs tab is narrowed and ordered: by one resource, by one category,
 * and by a sort order.
 *
 * This is pure UI state, not gameplay — not part of the engine, not mirrored
 * from world state, and never saved. It lives at module scope, mirroring the
 * `useResourceFocus` / `useSettings` pattern, so it survives switching tabs.
 * Only the Jobs `<select>`s write it.
 *
 * The resource filter and the category filter are exclusive: choosing one
 * clears the other. The sort is independent of both. Leaving the Jobs tab
 * resets all three (`resetJobListView`).
 *
 * Kept separate from the hover `useResourceFocus` signal: hover is a
 * transient highlight, this is a sticky filter that also hides non-matching
 * rows and the reorder controls. Kept separate from `useResourceTab` too:
 * the resource tab has its own target resource.
 */

const [jobResourceFilter, setJobResourceFilter] = createSignal<ResourceEnum | null>(null);
const [jobCategoryFilter, setJobCategoryFilter] = createSignal<JobCategoryFilter | null>(null);
const [jobSort, setJobSortSignal] = createSignal<JobSortKey>('priority');

/**
 * True when a resource is a valid Jobs-filter target: everything the hover
 * focus allows (which already excludes `gold` and the influence
 * currencies). `research` is included: its jobs are the chief, the
 * philosopher and the librarian that multiplies it.
 */
export const isJobFilterableResource = (key: ResourceEnum): boolean =>
  isResourceFocusable(key);

/** The resource the Jobs tab is filtered by, or `null` for no filter. */
export const getJobResourceFilter = (): ResourceEnum | null => jobResourceFilter();

/** The category the Jobs tab is filtered by, or `null` for no filter. */
export const getJobCategoryFilter = (): JobCategoryFilter | null => jobCategoryFilter();

/** The order the Jobs tab lists jobs in. */
export const getJobSort = (): JobSortKey => jobSort();

/**
 * Set the resource filter, clearing the category filter. Ignored for
 * non-filterable resources so a stray click on `gold` is a no-op. Pass `null`
 * to clear.
 */
export const setJobFilter = (key: ResourceEnum | null): void => {
  if (key !== null && !isJobFilterableResource(key)) {
    return;
  }
  setJobResourceFilter(key);
  if (key !== null) { setJobCategoryFilter(null); }
};

/** Set the category filter, clearing the resource filter. Pass `null` to clear. */
export const setJobCategory = (category: JobCategoryFilter | null): void => {
  setJobCategoryFilter(category);
  if (category !== null) { setJobResourceFilter(null); }
};

/** Set the sort order. */
export const setJobSort = (key: JobSortKey): void => {
  setJobSortSignal(key);
};

/**
 * Clear the resource filter, the category filter and the sort. The app calls
 * it when the player leaves the Jobs tab.
 */
export const resetJobListView = (): void => {
  setJobResourceFilter(null);
  setJobCategoryFilter(null);
  setJobSortSignal('priority');
};

/**
 * True when the Jobs list is not shown in the player's own order (a filter
 * is on or the sort is not `priority`), so reordering is off.
 */
export const isJobListRearranged = (): boolean =>
  jobResourceFilter() !== null || jobCategoryFilter() !== null || jobSort() !== 'priority';
