import { getGameState } from './useGameState.js';
import { getResourceTab } from './useResourceTab.js';
import type { VillageTab } from '../App.js';

/** Every village tab in the order the tab bar draws them. */
export const VILLAGE_TAB_ORDER: readonly VillageTab[] = [
  'resource', 'buildings', 'jobs', 'research', 'citycenter',
  'market', 'diplomacy', 'rebirth', 'settings',
];

/** Which of the gated tabs currently show. */
export type VillageTabGates = {
  /** The dedicated resource tab exists once the player has opened it. */
  resource: boolean;
  /** The market tab appears once a market has been built. */
  market: boolean;
  /** The Diplomacy tab appears once the exploration technology is researched. */
  diplomacy: boolean;
  /** The Time Travel tab appears once the player can time travel. */
  rebirth: boolean;
};

/** The tabs the tab bar shows, left to right. */
export const getVisibleVillageTabsFrom = (gates: VillageTabGates): VillageTab[] =>
  VILLAGE_TAB_ORDER.filter((tab) => {
    switch (tab) {
      case 'resource': return gates.resource;
      case 'market': return gates.market;
      case 'diplomacy': return gates.diplomacy;
      case 'rebirth': return gates.rebirth;
      default: return true;
    }
  });

/** The tabs the tab bar shows right now, read from the game state. */
export const getVisibleVillageTabs = (): VillageTab[] => {
  const gameState = getGameState();

  return getVisibleVillageTabsFrom({
    resource: getResourceTab() !== null,
    market: (gameState.getBuildingCounts()['market'] ?? 0) > 0,
    diplomacy: gameState.isTechnologyResearched('exploration'),
    rebirth: gameState.isRebirthUnlocked(),
  });
};

/**
 * The tab `step` places from `current` in `tabs` (-1 left, 1 right), or null
 * at either end or when `current` is not listed. Does not wrap.
 */
export const getAdjacentTab = (
  tabs: readonly VillageTab[],
  current: VillageTab,
  step: -1 | 1,
): VillageTab | null => {
  const at = tabs.indexOf(current);

  return at === -1 ? null : tabs[at + step] ?? null;
};
