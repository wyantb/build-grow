/**
 * The swipe logic of the mobile tab drawer: given where a press on the
 * handle began and ended, what should the drawer do.
 */

/** A vertical move shorter than this (CSS pixels) is a tap, not a swipe. */
export const DRAWER_TAP_SLOP = 8;

/** A vertical move at least this long (CSS pixels) is a swipe. */
export const DRAWER_SWIPE_DISTANCE = 40;

/**
 * Whether the drawer is open after a press on the handle that moved `deltaY`
 * pixels (positive is downward): a tap toggles it, a swipe up opens it, a
 * swipe down closes it, and anything in between leaves it as it was.
 */
export const getDrawerOpenAfterPress = (open: boolean, deltaY: number): boolean => {
  if (Math.abs(deltaY) < DRAWER_TAP_SLOP) {return !open;}
  if (deltaY <= -DRAWER_SWIPE_DISTANCE) {return true;}
  if (deltaY >= DRAWER_SWIPE_DISTANCE) {return false;}

  return open;
};
