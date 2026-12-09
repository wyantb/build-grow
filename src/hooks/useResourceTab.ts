import { createSignal } from 'solid-js';
import type { ResourceEnum } from '../data/resources.js';
import { isResourceFocusable } from './useResourceFocus.js';

/**
 * The resource the resource tab shows, or `null` before the player has
 * clicked a resource row and the tab does not exist yet.
 *
 * This is pure UI state, not gameplay: not part of the engine, not mirrored
 * from world state, and never saved. It lives at module scope so the
 * resource panel (which opens the tab) and the village tabs (which show it)
 * share one source of truth, mirroring `useResourceFocus`. Clicking another
 * resource retargets the same tab, and clicking the shown resource again
 * removes it.
 */

const [resourceTab, setResourceTab] = createSignal<ResourceEnum | null>(null);

/** The resource the resource tab shows, or `null` when there is no tab. */
export const getResourceTab = (): ResourceEnum | null => resourceTab();

/**
 * Point the resource tab at a resource. Ignored for resources that are not
 * focusable (gold and the influence currencies have no jobs to list), so a
 * click on them is a no-op.
 */
export const openResourceTab = (key: ResourceEnum): void => {
  if (!isResourceFocusable(key)) {
    return;
  }
  setResourceTab(key);
};

/**
 * Toggle the resource tab for a resource: target it when a different
 * resource (or none) is shown, remove the tab when the shown resource is
 * chosen again. Returns true when the tab now shows `key`. Ignored (returns
 * false) for resources that are not focusable.
 */
export const toggleResourceTab = (key: ResourceEnum): boolean => {
  if (!isResourceFocusable(key)) {
    return false;
  }
  if (resourceTab() === key) {
    setResourceTab(null);

    return false;
  }
  setResourceTab(key);

  return true;
};

/** Remove the resource tab. */
export const closeResourceTab = (): void => {
  setResourceTab(null);
};
