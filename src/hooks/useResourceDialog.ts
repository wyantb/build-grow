import { createSignal } from 'solid-js';
import { getGameState } from './useGameState.js';
import { getCurrentBreakpoint } from './useBreakpoint.js';
import { isResourceTabTarget, openResourceTab, pinTrades } from './useResourceTab.js';
import type { ResourceTabTarget } from './useResourceTab.js';
import { getOrderedResources } from '../data/market.js';
import type { VillageTab } from '../App.js';

/**
 * Whether the resource tab's content is open as a dialog. On a mobile
 * viewport a tap on a resource shows the resource tab's content in a dialog
 * over the page instead of switching tabs. Pure UI state, never saved.
 */
const [dialogOpen, setDialogOpen] = createSignal(false);

export const isResourceDialogOpen = (): boolean => dialogOpen();
export const closeResourceDialog = (): void => {
  setDialogOpen(false);
};

/**
 * Show a resource the way a click on its row or grid cell does: point the
 * resource tab at it (pinning the active trades for gold), then bring the
 * player to it. On a mobile viewport that opens the dialog; otherwise it
 * switches to the resource tab. Targets with no tab (the influences) are
 * ignored.
 */
export const activateResource = (
  target: ResourceTabTarget,
  openTab: (tab: VillageTab) => void,
): void => {
  if (!isResourceTabTarget(target)) {return;}
  if (!openResourceTab(target)) {return;}
  if (target === 'gold') {
    pinTrades(getOrderedResources(getGameState().getMarketOrders()));
  }
  if (getCurrentBreakpoint() === 'mobile') {
    setDialogOpen(true);
  } else {
    openTab('resource');
  }
};
