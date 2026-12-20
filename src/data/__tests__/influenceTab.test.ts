import { afterEach, describe, expect, it } from 'vitest';
import {
  getResourceTab, getResourceTabName, isResourceTabTarget, openResourceTab, resetResourceTab,
} from '../../hooks/useResourceTab.js';

describe('the influence resource tab', () => {
  afterEach(() => resetResourceTab());

  it('is a tab target that opens and carries its own name', () => {
    expect.assertions(4);

    expect(isResourceTabTarget('influence')).toBe(true);
    expect(getResourceTabName('influence')).toBe('Influence');
    expect(openResourceTab('influence')).toBe(true);
    expect(getResourceTab()).toBe('influence');
  });

  it('is not offered for an influence component, which has no tab of its own', () => {
    expect.assertions(1);

    expect(isResourceTabTarget('cultural_influence')).toBe(false);
  });
});
