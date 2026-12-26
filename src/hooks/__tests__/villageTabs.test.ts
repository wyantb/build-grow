import { describe, expect, it } from 'vitest';
import { RESOURCE_VIEW_MODES, isGridMode } from '../../data/settings.js';
import { getAdjacentTab, getVisibleVillageTabsFrom, isResourceTabHidden, VILLAGE_TAB_ORDER } from '../useVillageTabs.js';

const none = { resource: false, market: false, diplomacy: false, rebirth: false };

describe('visible village tabs', () => {
  it('hides every gated tab by default', () => {
    expect.assertions(1);
    expect(getVisibleVillageTabsFrom(none)).toEqual(['buildings', 'jobs', 'research', 'citycenter', 'settings']);
  });

  it('shows every tab in order when all gates are open', () => {
    expect.assertions(1);
    expect(getVisibleVillageTabsFrom({ resource: true, queue: true, market: true, diplomacy: true, rebirth: true }))
      .toEqual(VILLAGE_TAB_ORDER);
  });

  it('puts the resource tab first', () => {
    expect.assertions(1);
    expect(getVisibleVillageTabsFrom({ ...none, resource: true })[0]).toBe('resource');
  });
});

describe('adjacent tab', () => {
  const tabs = getVisibleVillageTabsFrom({ ...none, market: true });

  it('moves left and right', () => {
    expect.assertions(2);
    expect(getAdjacentTab(tabs, 'jobs', -1)).toBe('buildings');
    expect(getAdjacentTab(tabs, 'jobs', 1)).toBe('research');
  });

  it('skips hidden tabs', () => {
    expect.assertions(2);
    expect(getAdjacentTab(tabs, 'market', 1)).toBe('settings');
    expect(getAdjacentTab(tabs, 'settings', -1)).toBe('market');
  });

  it('does not wrap at the ends', () => {
    expect.assertions(2);
    expect(getAdjacentTab(tabs, 'buildings', -1)).toBeNull();
    expect(getAdjacentTab(tabs, 'settings', 1)).toBeNull();
  });

  it('is null for a tab that is not visible', () => {
    expect.assertions(1);
    expect(getAdjacentTab(tabs, 'diplomacy', 1)).toBeNull();
  });
});

describe('resource tab hidden', () => {
  it('hides only on mobile with a grid view', () => {
    expect.assertions(RESOURCE_VIEW_MODES.length * 2);
    for (const mode of RESOURCE_VIEW_MODES) {
      expect(isResourceTabHidden('mobile', mode)).toBe(isGridMode(mode));
      expect(isResourceTabHidden('desktop', mode)).toBe(false);
    }
  });
});
