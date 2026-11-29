import type { Village } from '../types/worldState.js';

/**
 * The outsider villages on the world map.
 *
 * Villages are ordered by their geo-knowledge discovery threshold. A new
 * world starts with all of them `undiscovered`; as geo-knowledge accumulates
 * each one flips to `discovered` when its threshold is crossed, and to
 * `friendly` when its cultural-influence threshold is crossed.
 *
 * Thresholds scale up so the player finds villages steadily at first and
 * then more slowly — the first village is the prompter's confirmed 50
 * geo-knowledge / 50 cultural influence.
 */
const VILLAGE_DEFS: ReadonlyArray<{
  id: string;
  name: string;
  discoveryThreshold: number;
  friendlyThreshold: number;
}> = [
  { id: 'village-1', name: 'Oak Hollow', discoveryThreshold: 50, friendlyThreshold: 50 },
  { id: 'village-2', name: 'Rivermouth', discoveryThreshold: 150, friendlyThreshold: 120 },
  { id: 'village-3', name: 'Stone Ridge', discoveryThreshold: 350, friendlyThreshold: 250 },
  { id: 'village-4', name: 'Pine Reach', discoveryThreshold: 700, friendlyThreshold: 450 },
  { id: 'village-5', name: 'Far Haven', discoveryThreshold: 1200, friendlyThreshold: 750 },
];

/**
 * Fresh village list for a new world. Every village starts undiscovered.
 *
 * Returns deep copies so callers (the initial state, a save migration, a
 * hard reset) each get their own objects and never share references with
 * this module-level definition.
 */
export function createInitialVillages(): Village[] {
  return VILLAGE_DEFS.map((v) => ({ ...v, status: 'undiscovered' as const }));
}
