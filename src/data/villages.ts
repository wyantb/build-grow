import type { Village } from '../types/worldState.js';

/**
 * Content a village grants when it turns friendly. See `VillageSchema.unlocks`.
 */
export interface VillageUnlocks {
  techs?: string[];
  jobs?: string[];
  buildings?: string[];
}

/**
 * The outsider villages on the world map.
 *
 * Villages are ordered by their geo-knowledge discovery threshold. A new
 * world starts with all of them `undiscovered`; as geo-knowledge accumulates
 * each one flips to `discovered` when its threshold is crossed (and its
 * `requiresBuilding`, if any, is met), and to `friendly` when its
 * cultural-influence threshold is crossed.
 *
 * Thresholds scale up so the player finds villages steadily at first and
 * then more slowly — the first village is the prompter's confirmed 50
 * geo-knowledge / 50 cultural influence.
 *
 * The second village is gated behind the Observatory (its
 * `requiresBuilding`): geo-knowledge alone cannot reveal it until the
 * classical capstone is built. Befriending it grants the astronomer job
 * (so the Observatory can actually be staffed) and the `coal_mining` tech
 * (a proto-steel-age fuel). Per `rebirth-redesign-plan.md` Pillar E, the
 * chain is: the building grants the village, the village grants the job.
 */
const VILLAGE_DEFS: ReadonlyArray<{
  id: string;
  name: string;
  discoveryThreshold: number;
  friendlyThreshold: number;
  requiresBuilding?: string;
  unlocks?: VillageUnlocks;
}> = [
  { id: 'village-1', name: 'Riverrun', discoveryThreshold: 50, friendlyThreshold: 50 },
  {
    id: 'village-2',
    name: 'Hephaestia',
    discoveryThreshold: 350,
    friendlyThreshold: 40000,
    requiresBuilding: 'observatory',
    unlocks: { jobs: ['astronomer'], techs: ['coal_mining'] },
  },
  // { id: 'village-3', name: 'Far Haven', discoveryThreshold: 1200, friendlyThreshold: 1550 },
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
