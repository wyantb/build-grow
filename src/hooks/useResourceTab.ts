import { createSignal } from 'solid-js';
import { RESOURCES } from '../data/resources.js';
import { POPULATION_ICON, UI_ICONS } from '../data/icons.js';
import type { ResourceEnum } from '../data/resources.js';
import { isResourceFocusable } from './useResourceFocus.js';
import type { MarketResource } from '../data/market.js';
import { RESOURCE_PANEL_GROUPS, INFLUENCE_PANEL_RESOURCES } from '../data/resourcePanel.js';

/**
 * What the resource tab can show: a resource, the population (not a
 * resource, but it has a row in the resource panel of its own), or the world
 * aether (a pool, not a resource; its counter in the resource panel heading
 * opens the tab), or the influences (one grid cell stands for all of them; the
 * tab lists them with the World Influence). Gold is included: its tab lists the merchant buildings, the
 * merchant job and the active trades.
 */
export type ResourceTabTarget = ResourceEnum | 'population' | 'aether' | 'influence';

/** The tab and pane title for a target. */
export const getResourceTabName = (target: ResourceTabTarget): string =>
  target === 'population' ? 'Population' : target === 'aether' ? 'Aether' : target === 'influence' ? 'Influence' : RESOURCES[target].name;

/** The icon that stands for a target's tab. */
export const getResourceTabIcon = (target: ResourceTabTarget): string =>
  target === 'population' ? POPULATION_ICON : target === 'aether' ? UI_ICONS.aether : target === 'influence' ? RESOURCES.world_influence.icon : RESOURCES[target].icon;

/** True when a target can have a tab: the population, the aether, gold, or a focusable resource. */
export const isResourceTabTarget = (target: ResourceTabTarget): boolean =>
  target === 'population' || target === 'aether' || target === 'influence' || target === 'gold' || isResourceFocusable(target);

/**
 * The target the resource tab shows, or `null` before the player has
 * clicked a resource row and the tab does not exist yet.
 *
 * This is pure UI state, not gameplay: not part of the engine, not mirrored
 * from world state, and never saved. It lives at module scope so the
 * resource panel (which opens the tab) and the village tabs (which show it)
 * share one source of truth, mirroring `useResourceFocus`. Clicking another
 * resource (or the population) retargets the same tab. Once created the tab
 * stays for the rest of the browser session, so its history is never lost.
 */

const [resourceTab, setResourceTab] = createSignal<ResourceTabTarget | null>(null);

/**
 * The trades that were active when the gold tab was opened. They stay listed
 * until the tab is retargeted, even if their orders are cleared.
 */
const [pinnedTrades, setPinnedTrades] = createSignal<readonly MarketResource[]>([]);

/** The trades pinned by the gold tab; empty when it is not showing. */
export const getPinnedTrades = (): readonly MarketResource[] => pinnedTrades();

/** Pin the trades active now. The resource panel calls this when it opens the gold tab. */
export const pinTrades = (resources: readonly MarketResource[]): void => {
  setPinnedTrades([...resources]);
};

/** The most targets the back/forward history keeps. */
export const RESOURCE_TAB_HISTORY_LIMIT = 50;

/**
 * Every target the resource tab has shown since it was opened, oldest first,
 * and the index of the one it shows now. Session-only UI state, like the tab
 * itself, and kept until the page closes. Retargeting while back in the
 * history drops the later entries.
 */
const [history, setHistory] = createSignal<readonly ResourceTabTarget[]>([]);
const [historyIndex, setHistoryIndex] = createSignal(-1);

/** Show `key` as a new history entry, dropping any forward entries. */
const pushHistory = (key: ResourceTabTarget): void => {
  if (history()[historyIndex()] === key) {
    return;
  }

  const kept = [...history().slice(0, historyIndex() + 1), key].slice(-RESOURCE_TAB_HISTORY_LIMIT);

  setHistory(kept);
  setHistoryIndex(kept.length - 1);
};

/** The tab's history, oldest first. */
export const getResourceTabHistory = (): readonly ResourceTabTarget[] => history();

/** The index in the history of the target the tab shows, or -1 with no tab. */
export const getResourceTabIndex = (): number => historyIndex();

/** True when there is an earlier target to jump back to. */
export const canJumpBack = (): boolean => resourceTab() !== null && historyIndex() > 0;

/** True when there is a later target to jump forward to. */
export const canJumpForward = (): boolean =>
  resourceTab() !== null && historyIndex() < history().length - 1;

const jumpTo = (index: number): void => {
  const key = history()[index];

  if (key === undefined) {
    return;
  }
  if (key !== 'gold') {
    setPinnedTrades([]);
  }
  setHistoryIndex(index);
  setResourceTab(key);
};

/** Show the previously viewed target. Returns true when the tab moved. */
export const jumpBack = (): boolean => {
  if (!canJumpBack()) {
    return false;
  }
  jumpTo(historyIndex() - 1);

  return true;
};

/** Show the target viewed after this one, if the player jumped back. Returns true when the tab moved. */
export const jumpForward = (): boolean => {
  if (!canJumpForward()) {
    return false;
  }
  jumpTo(historyIndex() + 1);

  return true;
};

/** The resource the resource tab shows, or `null` when there is no tab. */
export const getResourceTab = (): ResourceTabTarget | null => resourceTab();

/**
 * Point the resource tab at a resource, creating it on the first call. The
 * tab is never removed once it exists, so showing the resource it already
 * shows changes nothing. Ignored for resources that are not focusable (the
 * influence currencies have no jobs to list). Returns true when the tab now
 * shows `key`.
 */
export const openResourceTab = (key: ResourceTabTarget): boolean => {
  if (!isResourceTabTarget(key)) {
    return false;
  }
  if (key !== 'gold') {
    setPinnedTrades([]);
  }
  pushHistory(key);
  setResourceTab(key);

  return true;
};

/** Remove the resource tab and forget its history. Tests use it to start clean. */
export function resetResourceTab(): void {
  setPinnedTrades([]);
  setHistory([]);
  setHistoryIndex(-1);
  setResourceTab(null);
}

/**
 * The targets the resource panel lists, top to bottom: the population row,
 * then each visible row of each group. Rows that cannot have a tab (the
 * influences) are left out, so the result is what up/down navigation walks.
 * `showInfluence` mirrors the panel's gate on the influence group.
 */
export const getResourcePanelOrder = (
  isVisible: (key: ResourceEnum) => boolean,
  showInfluence: boolean,
): ResourceTabTarget[] => {
  const order: ResourceTabTarget[] = ['population'];

  for (const group of RESOURCE_PANEL_GROUPS) {
    if (group === INFLUENCE_PANEL_RESOURCES && !showInfluence) { continue; }
    for (const key of group) {
      if (isVisible(key) && isResourceTabTarget(key)) { order.push(key); }
    }
  }

  return order;
};

/**
 * The neighbour of `current` in `order`, `step` rows away (-1 up, 1 down).
 * Stops at the ends. A current target outside the list (the aether, or no
 * tab yet) goes to the first row. Null when there is nowhere to go.
 */
export const getResourcePanelNeighbour = (
  order: readonly ResourceTabTarget[],
  current: ResourceTabTarget | null,
  step: -1 | 1,
): ResourceTabTarget | null => {
  const at = current === null ? -1 : order.indexOf(current);

  if (at === -1) { return order[0] ?? null; }

  return order[at + step] ?? null;
};
