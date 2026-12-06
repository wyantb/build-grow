import { createSignal } from 'solid-js';
import type { ResourceEnum } from '../data/resources.js';
import { isResourceFocusable } from './useResourceFocus.js';

/**
 * The resource the Jobs tab is currently filtered by, or `null` when the
 * filter is off.
 *
 * This is pure UI state, not gameplay — not part of the engine, not mirrored
 * from world state, and never saved. It lives at module scope so the Jobs
 * tab (the filter `<select>`) and the resource panel (click-to-filter) share
 * one source of truth, mirroring the `useResourceFocus` / `useSettings`
 * pattern. The Jobs `<select>` writes it; clicking a resource row while the
 * Jobs tab is open writes it (toggling off on a second click); navigating
 * away from the Jobs tab clears it.
 *
 * Kept separate from the hover `useResourceFocus` signal: hover is a
 * transient highlight, this is a sticky filter that also hides non-matching
 * rows and the reorder controls.
 */

const [jobResourceFilter, setJobResourceFilter] = createSignal<ResourceEnum | null>(null);

/**
 * True when a resource is a valid Jobs-filter target: everything the hover
 * focus allows (which already excludes `gold` and the abstract influence
 * currencies). `research` is included: its jobs are the chief, the
 * philosopher and the librarian that multiplies it.
 */
export const isJobFilterableResource = (key: ResourceEnum): boolean =>
  isResourceFocusable(key);

/** The resource the Jobs tab is filtered by, or `null` for no filter. */
export const getJobResourceFilter = (): ResourceEnum | null => jobResourceFilter();

/**
 * Set the Jobs filter. Ignored for non-filterable resources so a stray
 * click on `gold` is a no-op. Pass `null` to clear.
 */
export const setJobFilter = (key: ResourceEnum | null): void => {
  if (key !== null && !isJobFilterableResource(key)) {
    return;
  }
  setJobResourceFilter(key);
};

/**
 * Toggle the Jobs filter: set it when a different resource is chosen, clear
 * it when the same resource is chosen again. The resource-panel click uses
 * this so a second click on the active row turns the filter off.
 */
export const toggleJobFilter = (key: ResourceEnum): void => {
  if (!isJobFilterableResource(key)) {
    return;
  }
  setJobResourceFilter((prev) => (prev === key ? null : key));
};

/** Clear the Jobs filter. Used when navigating away from the Jobs tab. */
export const clearJobResourceFilter = (): void => {
  setJobResourceFilter(null);
};
