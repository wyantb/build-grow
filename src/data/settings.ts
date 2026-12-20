/**
 * Bounds and defaults for the world-bound settings (`WorldState.settings`).
 */

export const DEFAULT_TOOLTIP_DELAY = 250;
export const MIN_TOOLTIP_DELAY = 0;
export const MAX_TOOLTIP_DELAY = 2000;

/** Round a tooltip delay in milliseconds into the allowed range. */
export const clampTooltipDelay = (value: number): number => {
  if (!Number.isFinite(value)) {
    return DEFAULT_TOOLTIP_DELAY;
  }

  return Math.min(MAX_TOOLTIP_DELAY, Math.max(MIN_TOOLTIP_DELAY, Math.round(value)));
};

/**
 * The viewport breakpoints the layout reacts to. The active breakpoint comes
 * from the viewport width alone, never from the user agent. `mobile` is
 * widths up to `MOBILE_MAX_WIDTH`, `tablet` is wider than that up to
 * `TABLET_MAX_WIDTH`, and `desktop` is everything wider.
 *
 * The mobile width is also the `max-width` of the page's stacked-column media
 * query in `main.css`; a test keeps the two in step.
 */
export const BREAKPOINTS = ['mobile', 'tablet', 'desktop'] as const;
export type Breakpoint = (typeof BREAKPOINTS)[number];

/** The widest viewport, in CSS pixels, that counts as mobile. */
export const MOBILE_MAX_WIDTH = 768;

/** The widest viewport, in CSS pixels, that counts as tablet. */
export const TABLET_MAX_WIDTH = 1100;

/** The breakpoint a viewport width falls in. */
export const getBreakpoint = (width: number): Breakpoint =>
  width <= MOBILE_MAX_WIDTH ? 'mobile' : width <= TABLET_MAX_WIDTH ? 'tablet' : 'desktop';

/**
 * How the resources are shown: as the list or the grid, in the side panel
 * beside the tabs or in a block above them. Any mode works at any breakpoint.
 */
export const RESOURCE_VIEW_MODES = ['grid-above-tabs', 'list-in-sidepanel', 'grid-in-sidepanel', 'list-above-tabs'] as const;
export type ResourceViewMode = (typeof RESOURCE_VIEW_MODES)[number];

/** The mode each breakpoint uses until the player picks another. */
export const DEFAULT_RESOURCE_VIEWS: Record<Breakpoint, ResourceViewMode> = {
  mobile: 'grid-above-tabs',
  tablet: 'list-in-sidepanel',
  desktop: 'list-in-sidepanel',
};

/** The settings label of each mode. */
// TODO BRIAN: Claude-written copy, needs a flavor pass.
export const RESOURCE_VIEW_LABELS: Record<ResourceViewMode, string> = {
  'grid-above-tabs': 'Resource Grid above Tabs',
  'list-in-sidepanel': 'Resource List in Sidepanel',
  'grid-in-sidepanel': 'Resource Grid in Sidepanel',
  'list-above-tabs': 'Resource List above Tabs',
};

/** True when a string names a resource view mode. */
export const isResourceViewMode = (value: string): value is ResourceViewMode =>
  (RESOURCE_VIEW_MODES as readonly string[]).includes(value);

/** True when a mode is one of the two grid views. */
export const isGridMode = (mode: ResourceViewMode): boolean => mode.startsWith('grid');

/** True when a mode puts the resources above the tabs rather than beside them. */
export const isAboveTabsMode = (mode: ResourceViewMode): boolean => mode.endsWith('above-tabs');

/**
 * The ways the resource grid colors its cells, cycled by the grid's header
 * button: by the sign and size of the rate, by how full the storage is, and
 * by the time until the storage is full or empty.
 */
export const GRID_SCHEMES = ['rate', 'fill', 'time'] as const;
export type GridScheme = (typeof GRID_SCHEMES)[number];

export const DEFAULT_GRID_SCHEME: GridScheme = 'rate';

/** The grid scheme after `scheme`, wrapping around. */
export const nextGridScheme = (scheme: GridScheme): GridScheme =>
  GRID_SCHEMES[(GRID_SCHEMES.indexOf(scheme) + 1) % GRID_SCHEMES.length] ?? DEFAULT_GRID_SCHEME;

/** The grid header button's label for each scheme. */
// TODO BRIAN: Claude-written copy, needs a flavor pass.
export const GRID_SCHEME_LABELS: Record<GridScheme, string> = {
  rate: 'Rate',
  fill: 'Fill',
  time: 'Time',
};

/** The job new people go to in a new loop until the player picks another. */
export const DEFAULT_NEW_LOOP_DEFAULT_JOB = 'unemployed';

/**
 * The typeface of the interface. `hyperlegible` is the bundled Atkinson
 * Hyperlegible Next, falling back to the `classic` stack (Segoe UI, Tahoma,
 * Geneva, Verdana); `system` is the operating system's interface font
 * (`system-ui`); `browser` is the bare `sans-serif` family, which follows the
 * font the player chose in their browser's preferences. It is applied as a
 * `data-font` attribute on the body, which the stylesheet reads.
 */
export const FONT_CHOICES = ['hyperlegible', 'classic', 'system', 'browser'] as const;
export type FontChoice = (typeof FONT_CHOICES)[number];

export const DEFAULT_FONT_CHOICE: FontChoice = 'hyperlegible';

/** The settings label of each font. */
// TODO BRIAN: Claude-written copy, needs a flavor pass.
export const FONT_CHOICE_LABELS: Record<FontChoice, string> = {
  hyperlegible: 'Atkinson Hyperlegible Next',
  classic: 'Classic (Segoe UI, Tahoma, Verdana)',
  system: 'System UI (your operating system\'s font)',
  browser: 'Browser default (your browser\'s font setting)',
};

/** True when a string names a font choice. */
export const isFontChoice = (value: string): value is FontChoice =>
  (FONT_CHOICES as readonly string[]).includes(value);

/**
 * The colors that mean positive and negative. `standard` is green and red;
 * `colorblind` is blue and orange, for red/green color blindness. The
 * palette is applied as a `data-palette` attribute on the body, which the
 * stylesheet reads through `--positive`, `--negative` and `--warning`.
 */
export const COLOR_PALETTES = ['standard', 'colorblind'] as const;
export type ColorPalette = (typeof COLOR_PALETTES)[number];

export const DEFAULT_COLOR_PALETTE: ColorPalette = 'standard';

/** The settings label of each palette. */
// TODO BRIAN: Claude-written copy, needs a flavor pass.
export const COLOR_PALETTE_LABELS: Record<ColorPalette, string> = {
  standard: 'Standard (green and red)',
  colorblind: 'Colorblind-safe (blue and orange)',
};

/** True when a string names a color palette. */
export const isColorPalette = (value: string): value is ColorPalette =>
  (COLOR_PALETTES as readonly string[]).includes(value);
