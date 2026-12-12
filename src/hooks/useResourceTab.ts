import { createSignal } from 'solid-js';
import { RESOURCES } from '../data/resources.js';
import type { ResourceEnum } from '../data/resources.js';
import { isResourceFocusable } from './useResourceFocus.js';

/**
 * What the resource tab can show: a resource, or the population (not a
 * resource, but it has a row in the resource panel of its own).
 */
export type ResourceTabTarget = ResourceEnum | 'population';

/** The tab and pane title for a target. */
export const getResourceTabName = (target: ResourceTabTarget): string =>
  target === 'population' ? 'Population' : RESOURCES[target].name;

/** True when a target can have a tab: the population, or a focusable resource. */
export const isResourceTabTarget = (target: ResourceTabTarget): boolean =>
  target === 'population' || isResourceFocusable(target);

/**
 * The target the resource tab shows, or `null` before the player has
 * clicked a resource row and the tab does not exist yet.
 *
 * This is pure UI state, not gameplay: not part of the engine, not mirrored
 * from world state, and never saved. It lives at module scope so the
 * resource panel (which opens the tab) and the village tabs (which show it)
 * share one source of truth, mirroring `useResourceFocus`. Clicking another
 * resource (or the population) retargets the same tab, and clicking the shown resource again
 * removes it.
 */

const [resourceTab, setResourceTab] = createSignal<ResourceTabTarget | null>(null);

/** The resource the resource tab shows, or `null` when there is no tab. */
export const getResourceTab = (): ResourceTabTarget | null => resourceTab();

/**
 * Point the resource tab at a resource. Ignored for resources that are not
 * focusable (gold and the influence currencies have no jobs to list), so a
 * click on them is a no-op.
 */
export const openResourceTab = (key: ResourceTabTarget): void => {
  if (!isResourceTabTarget(key)) {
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
export const toggleResourceTab = (key: ResourceTabTarget): boolean => {
  if (!isResourceTabTarget(key)) {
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
