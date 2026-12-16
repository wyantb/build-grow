import { beforeEach, describe, expect, it } from 'vitest';
import {
  resetResourceTab, getResourceTab, getResourceTabHistory, getResourceTabIndex,
  jumpBack, jumpForward, openResourceTab, canJumpBack, canJumpForward, getResourceTabName,
} from '../useResourceTab.js';

describe('resource tab history', () => {
  beforeEach(() => {
    resetResourceTab();
  });

  it('records viewed resources and the current index', () => {
    expect.assertions(3);
    openResourceTab('population');
    openResourceTab('gold');
    expect(getResourceTabHistory()).toEqual(['population', 'gold']);
    expect(getResourceTabIndex()).toBe(1);
    expect(getResourceTab()).toBe('gold');
  });

  it('jumps back and forward', () => {
    expect.assertions(6);
    openResourceTab('population');
    openResourceTab('gold');
    expect(jumpBack()).toBe(true);
    expect(getResourceTab()).toBe('population');
    expect(canJumpBack()).toBe(false);
    expect(canJumpForward()).toBe(true);
    expect(jumpForward()).toBe(true);
    expect(getResourceTab()).toBe('gold');
  });

  it('does nothing at the ends', () => {
    expect.assertions(2);
    openResourceTab('gold');
    expect(jumpBack()).toBe(false);
    expect(jumpForward()).toBe(false);
  });

  it('drops later entries when opening a resource after jumping back', () => {
    expect.assertions(2);
    openResourceTab('population');
    openResourceTab('gold');
    jumpBack();
    openResourceTab('gold');
    expect(getResourceTabHistory()).toEqual(['population', 'gold']);
    expect(canJumpForward()).toBe(false);
  });

  it('caps the history', () => {
    expect.assertions(1);
    for (let i = 0; i < 120; i += 1) {
      openResourceTab(i % 2 === 0 ? 'population' : 'gold');
    }
    expect(getResourceTabHistory().length).toBe(50);
  });

  it('keeps the history when the shown resource is opened again', () => {
    expect.assertions(3);
    openResourceTab('population');
    openResourceTab('gold');
    openResourceTab('gold');
    expect(getResourceTab()).toBe('gold');
    expect(getResourceTabHistory()).toEqual(['population', 'gold']);
    expect(getResourceTabIndex()).toBe(1);
  });

  it('opens the aether tab and jumps between it and a resource', () => {
    expect.assertions(5);
    expect(openResourceTab('aether')).toBe(true);
    openResourceTab('gold');
    expect(getResourceTabHistory()).toEqual(['aether', 'gold']);
    expect(jumpBack()).toBe(true);
    expect(getResourceTab()).toBe('aether');
    expect(getResourceTabName('aether')).toBe('Aether');
  });
});
