import { createSignal } from 'solid-js';
import { getBreakpoint, MOBILE_MAX_WIDTH, TABLET_MAX_WIDTH } from '../data/settings.js';
import type { Breakpoint } from '../data/settings.js';

/**
 * The viewport breakpoint, from the width alone (never the user agent), kept
 * current as the window resizes. Module-level, so every caller shares one
 * signal and one pair of listeners. Without a `matchMedia` (a test run) it
 * stays `desktop`.
 */
const readBreakpoint = (): Breakpoint => getBreakpoint(window.innerWidth);

const [breakpoint, setBreakpoint] = createSignal<Breakpoint>(
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? readBreakpoint() : 'desktop',
);

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  for (const width of [MOBILE_MAX_WIDTH, TABLET_MAX_WIDTH]) {
    window.matchMedia(`(max-width: ${width}px)`).addEventListener('change', () => setBreakpoint(readBreakpoint()));
  }
}

/** The current viewport breakpoint. Read it inside a tracking scope. */
export const getCurrentBreakpoint = (): Breakpoint => breakpoint();
