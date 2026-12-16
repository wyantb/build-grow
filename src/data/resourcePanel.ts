import {
  RAW_MATERIAL_RESOURCES, MANUFACTURED_RESOURCES, METAPHYSICAL_RESOURCES, INFLUENCE_RESOURCES,
} from './resources.js';
import type { ResourceEnum } from './resources.js';

/**
 * The resource panel's row groups, top to bottom. The panel draws a divider
 * between groups and the resource tab's up/down keys walk the same order, so
 * both read it from here. The population row sits above the first group.
 */

/** Gold and research are the economy; food is sustenance. */
export const STANDARD_PANEL_RESOURCES: readonly ResourceEnum[] = ['gold', 'research', 'food'];

/** Raw materials, minus food (listed with the standard rows). */
export const RAW_PANEL_RESOURCES: readonly ResourceEnum[] = RAW_MATERIAL_RESOURCES.filter(
  (key) => !STANDARD_PANEL_RESOURCES.includes(key),
);

export const MANUFACTURED_PANEL_RESOURCES: readonly ResourceEnum[] = MANUFACTURED_RESOURCES;

/** Metaphysical resources, minus gold and research (listed with the standard rows). */
export const METAPHYSICAL_PANEL_RESOURCES: readonly ResourceEnum[] = METAPHYSICAL_RESOURCES.filter(
  (key) => !STANDARD_PANEL_RESOURCES.includes(key),
);

/** Influence resources; shown only once the Faith instinct skill is known. */
export const INFLUENCE_PANEL_RESOURCES: readonly ResourceEnum[] = INFLUENCE_RESOURCES;

/** Every group in panel order, influence last. */
export const RESOURCE_PANEL_GROUPS: readonly (readonly ResourceEnum[])[] = [
  STANDARD_PANEL_RESOURCES,
  RAW_PANEL_RESOURCES,
  MANUFACTURED_PANEL_RESOURCES,
  METAPHYSICAL_PANEL_RESOURCES,
  INFLUENCE_PANEL_RESOURCES,
];
