import type { Village } from '../types/worldState.js';
import type { ResourceEnum } from './resources.js';
import { MARKET_RESOURCES } from './market.js';

/**
 * Content a village grants when it turns friendly. See `VillageSchema.unlocks`.
 */
export interface VillageUnlocks {
  techs?: string[];
  jobs?: string[];
  buildings?: string[];
}

/**
 * A resource is tradable at market when (a) the catalog marks it `tradeable`
 * (it is a physical commodity) and (b) a trade partner exists for it. A
 * friendly outsider village is the initial qualifying partner; a Faith Power
 * buy (`trade_partner:<resource>`) can also guarantee one. See
 * `game_design/market.md` (Trade partners).
 *
 * This maps each village to the resources it opens to trade when friendly.
 * Resources not claimed by any village are only tradable via the Faith buy.
 */
const VILLAGE_TRADE_PARTNERS: ReadonlyArray<{
  villageId: string;
  resources: readonly ResourceEnum[];
}> = [
  { villageId: 'village-1', resources: ['wood', 'stone', 'food'] },
  { villageId: 'village-2', resources: ['copper', 'tin', 'bronze', 'clay', 'paper'] },
];

/**
 * The resources a friendly village opens to trade. Returns an empty array for
 * a village id with no trade-partner mapping.
 */
export function getVillageTradeResources(villageId: string): readonly ResourceEnum[] {
  return VILLAGE_TRADE_PARTNERS.find((v) => v.villageId === villageId)?.resources ?? [];
}

/**
 * Every resource some friendly village can open to trade, deduped. Used to
 * seed the union of village-partnered resources.
 */
export const VILLAGE_PARTNERED_RESOURCES: readonly ResourceEnum[] = [
  ...new Set(VILLAGE_TRADE_PARTNERS.flatMap((v) => v.resources)),
].filter((r) => MARKET_RESOURCES.includes(r as (typeof MARKET_RESOURCES)[number]));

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
 * The second village is found by geo-knowledge alone (astronomy grants the
 * geo-knowledge to reach it). *Discovering* it grants the avatar the
 * `inspiring_faith` skill, which opens Monuments research; *befriending* it
 * grants the astronomer job so the Observatory can be staffed. `coal_mining`
 * is no longer a village grant: it is researched after Monuments.
 */
const VILLAGE_DEFS: ReadonlyArray<{
  id: string;
  name: string;
  discoveryThreshold: number;
  friendlyThreshold: number;
  requiresBuilding?: string;
  unlocks?: VillageUnlocks;
  grantsSkill?: string;
}> = [
  { id: 'village-1', name: 'Riverrun', discoveryThreshold: 50, friendlyThreshold: 50 },
  {
    id: 'village-2',
    name: 'Hephaestia',
    discoveryThreshold: 350,
    friendlyThreshold: 400000,
    unlocks: { jobs: ['astronomer'] },
    // Merely discovering this village shows the avatar that its people will
    // work on grand things: the first skill, and the key to Monuments.
    grantsSkill: 'inspiring_faith',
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
