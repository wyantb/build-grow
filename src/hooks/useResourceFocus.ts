import { createSignal } from 'solid-js';
import type { ResourceEnum } from '../data/resources.js';
import type { ResourceEntry } from '../data/resources.js';
import { INFLUENCE_RESOURCES, RESOURCES } from '../data/resources.js';

/**
 * The resource the player is currently focusing by hovering a resource row,
 * or `null` when nothing is focused.
 *
 * This is pure UI state (a hover affordance), not gameplay — it is not part
 * of the engine, not mirrored from world state, and never saved. It lives at
 * module scope so every tab sees the same value, mirroring the `useSettings`
 * pattern. The resource panel writes it on hover; the Buildings and Jobs
 * tabs read it to highlight rows/cards that produce or store the focused
 * resource.
 */

const [focusedResource, setFocusedResource] = createSignal<ResourceEnum | null>(null);

/**
 * The resources that never participate in the focus highlight.
 *
 * `gold` is the economy, not a produced good; `population` is not a resource
 * at all; the influence resources (cultural / production /
 * scientific / world) are accrued prestige currencies with no per-job
 * producer a row could point at. Everything else — raw materials,
 * manufactured goods, `research`, and `geo_knowledge` (maps) — is focusable.
 */
const NON_FOCUSABLE: ReadonlySet<ResourceEnum> = new Set<ResourceEnum>([
  'gold',
  ...INFLUENCE_RESOURCES,
]);

/** True when hovering this resource should drive the focus highlight. */
export const isResourceFocusable = (key: ResourceEnum): boolean =>
  !NON_FOCUSABLE.has(key) && !(RESOURCES[key] as ResourceEntry).hidden;

/** The currently focused resource, or `null`. Read this from any tab. */
export const getFocusedResource = (): ResourceEnum | null => focusedResource();

/**
 * Set the focused resource. Called by the resource panel on mouse enter;
 * pass `null` (or call `clearResourceFocus`) on mouse leave. Ignored for
 * non-focusable resources so a hover over `gold` or an influence row is a
 * no-op rather than a flicker.
 */
export const focusResource = (key: ResourceEnum | null): void => {
  if (key !== null && !isResourceFocusable(key)) {
    return;
  }
  setFocusedResource(key);
};
/** Clear the focus. Convenience for mouse-leave handlers. */
export const clearResourceFocus = (): void => {
  setFocusedResource(null);
};
