import type { ResourceTabTarget } from '../hooks/useResourceTab.js';

/** Keys that open the resource tab on a fixed target. */
export const JUMP_KEY_TARGETS: Readonly<Partial<Record<string, ResourceTabTarget>>> = {
  r: 'research',
  a: 'aether',
  q: 'population',
};

/** Keys that move to the village tab on the left (-1) or right (1). */
export const TAB_KEY_DIRECTIONS: Readonly<Partial<Record<string, -1 | 1>>> = {
  d: -1,
  f: 1,
};

/** Keys that step the resource tab up (-1) or down (1) the resource panel. */
export const STEP_KEY_DIRECTIONS: Readonly<Partial<Record<string, -1 | 1>>> = {
  w: -1,
  s: 1,
};

/** Keys that jump through the resource tab's history; shift reverses the direction. */
export const HISTORY_KEY = 'b';

/** One line of the Controls tab. */
export type Keybinding = {
  /** The key labels a player presses, as shown. Letter keys are lower case. */
  keys: readonly string[];
  description: string;
};

/**
 * Every keyboard shortcut a player can use, in the order the Controls tab
 * lists them. The letter keys of the handler maps above must each appear in
 * `keys` here.
 */
export const KEYBINDINGS: readonly Keybinding[] = [
  { keys: ['Space'], description: 'Pause or resume the game.' },
  { keys: [HISTORY_KEY, `shift+${HISTORY_KEY}`], description: 'Jump back or forward through the resources you have viewed in the focused resource tab. From any other tab, the first press returns you to the focused resource tab.' },
  { keys: ['r'], description: 'Open the focused resource tab on Research.' },
  { keys: ['a'], description: 'Open the focused resource tab on Aether, once the aether counter is showing.' },
  { keys: ['q'], description: 'Open the focused resource tab on Population.' },
  { keys: ['w', 's'], description: 'Move the focused resource tab to the resource above or below the current one in the resource panel.' },
  { keys: ['c'], description: 'Open the City Center tab.' },
  { keys: ['d', 'f'], description: 'Move to the tab on the left or right.' },
  { keys: ['Esc'], description: 'Close the open dialog or menu.' },
];
