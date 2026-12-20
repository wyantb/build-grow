import { RESOURCES } from './resources.js';

/**
 * The icons the game draws, from the game-icons.net set (see About & Credits).
 * An icon id is `<author folder>/<icon name>`, the path of an SVG under
 * `src/assets/icons/` without the extension. Resource icons are the `icon`
 * prop of each `RESOURCES` entry; the ones below belong to grid cells that
 * are not resources.
 */

/** The population cell of the resource grid. */
export const POPULATION_ICON = 'delapouite/village';

/** The Faith Power cell of the resource grid. */
export const FAITH_POWER_ICON = 'lorc/prayer';

/** The icons of the interface: header buttons, warnings and the drag handle. */
export const UI_ICONS = {
  warning: 'lorc/hazard-sign',
  configure: 'lorc/spanner',
  dragHandle: 'delapouite/move',
  aether: 'lorc/globe',
  themeLight: 'lorc/sun',
  themeDark: 'lorc/moon',
  play: 'guard13007/play-button',
  pause: 'guard13007/pause-button',
  avatar: 'delapouite/person',
  story: 'lorc/open-book',
  speed: 'lorc/stopwatch',
} as const;

/** Every icon id the game draws, each once. */
export const ALL_ICON_IDS: readonly string[] = [
  ...new Set([
    ...Object.values(RESOURCES).map((entry) => entry.icon),
    POPULATION_ICON,
    FAITH_POWER_ICON,
    ...Object.values(UI_ICONS),
  ]),
];

/** The author folder of an icon id. */
export const getIconAuthorFolder = (icon: string): string => icon.split('/')[0] ?? '';

/** The distinct author folders of the icons the game draws, in first-used order. */
export const getIconAuthorFolders = (): string[] => [...new Set(ALL_ICON_IDS.map(getIconAuthorFolder))];
