import { describe, expect, it } from 'vitest';
import { DRAWER_SWIPE_DISTANCE, DRAWER_TAP_SLOP, getDrawerOpenAfterPress } from '../drawerSwipe.js';

describe('getDrawerOpenAfterPress', () => {
  it('toggles on a tap', () => {
    expect.assertions(2);

    expect(getDrawerOpenAfterPress(false, DRAWER_TAP_SLOP - 1)).toBe(true);
    expect(getDrawerOpenAfterPress(true, 0)).toBe(false);
  });

  it('opens on a swipe up and closes on a swipe down', () => {
    expect.assertions(4);

    expect(getDrawerOpenAfterPress(false, -DRAWER_SWIPE_DISTANCE)).toBe(true);
    expect(getDrawerOpenAfterPress(true, -DRAWER_SWIPE_DISTANCE)).toBe(true);
    expect(getDrawerOpenAfterPress(true, DRAWER_SWIPE_DISTANCE)).toBe(false);
    expect(getDrawerOpenAfterPress(false, DRAWER_SWIPE_DISTANCE)).toBe(false);
  });

  it('leaves the drawer alone on a short drag', () => {
    expect.assertions(2);

    expect(getDrawerOpenAfterPress(true, DRAWER_SWIPE_DISTANCE - 1)).toBe(true);
    expect(getDrawerOpenAfterPress(false, -(DRAWER_SWIPE_DISTANCE - 1))).toBe(false);
  });
});
