import { describe, expect, it } from 'vitest';
import { getResourcePanelOrder, getResourcePanelNeighbour } from '../useResourceTab.js';
import { RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import { RESOURCE_PANEL_GROUPS } from '../../data/resourcePanel.js';

const allVisible = (): boolean => true;

describe('resource panel order', () => {
  it('starts with population, then gold, research, food', () => {
    expect.assertions(1);
    expect(getResourcePanelOrder(allVisible, true).slice(0, 4)).toEqual(['population', 'gold', 'research', 'food']);
  });

  it('lists each resource once, in group order, skipping targets without a tab', () => {
    expect.assertions(2);

    const order = getResourcePanelOrder(allVisible, true);
    const grouped = RESOURCE_PANEL_GROUPS.flat();

    expect(new Set(order).size).toBe(order.length);
    expect(order.filter((key) => key !== 'population')).toEqual(
      grouped.filter((key) => order.includes(key)),
    );
  });

  it('leaves out hidden rows', () => {
    expect.assertions(2);

    const hidden: ResourceEnum = 'research';
    const order = getResourcePanelOrder((key) => key !== hidden, true);

    expect(order).not.toContain(hidden);
    expect(order[2]).toBe('food');
  });

  it('covers every catalog resource that has a tab when all are visible', () => {
    expect.assertions(1);

    const order = getResourcePanelOrder(allVisible, true);
    const listed = RESOURCE_PANEL_GROUPS.flat();

    expect(Object.keys(RESOURCES).filter((key) => listed.includes(key as ResourceEnum))).toEqual(
      expect.arrayContaining(order.filter((key) => key !== 'population')),
    );
  });
});

describe('resource panel neighbour', () => {
  const order = ['population', 'gold', 'food', 'wood'] as const;

  it('steps up and down', () => {
    expect.assertions(2);
    expect(getResourcePanelNeighbour(order, 'food', -1)).toBe('gold');
    expect(getResourcePanelNeighbour(order, 'food', 1)).toBe('wood');
  });

  it('stops at the ends', () => {
    expect.assertions(2);
    expect(getResourcePanelNeighbour(order, 'population', -1)).toBeNull();
    expect(getResourcePanelNeighbour(order, 'wood', 1)).toBeNull();
  });

  it('goes to the first row from the aether or with no tab', () => {
    expect.assertions(3);
    expect(getResourcePanelNeighbour(order, 'aether', 1)).toBe('population');
    expect(getResourcePanelNeighbour(order, null, -1)).toBe('population');
    expect(getResourcePanelNeighbour([], null, 1)).toBeNull();
  });
});
