import { createSignal } from 'solid-js';
import type { ResourceEnum } from '../data/resources.js';
import { isResourceFocusable } from './useResourceFocus.js';

/**
 * The resource the Jobs tab is currently filtered by, or `null` when the
 * filter is off.
 *
 * This is pure UI state, not gameplay — not part of the engine, not mirrored
 * from world state, and never saved. It lives at module scope, mirroring the
 * `useResourceFocus` / `useSettings` pattern, so the filter survives
 * switching tabs. Only the Jobs `<select>` writes it.
 *
 * Kept separate from the hover `useResourceFocus` signal: hover is a
 * transient highlight, this is a sticky filter that also hides non-matching
 * rows and the reorder controls. Kept separate from `useResourceTab` too:
 * the resource tab has its own target resource.
 */

const [jobResourceFilter, setJobResourceFilter] = createSignal<ResourceEnum | null>(null);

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
