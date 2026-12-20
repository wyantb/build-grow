import type { Village } from '../types/worldState.js';
import { RESOURCES } from './resources.js';
import type { ResourceEnum, ResourceOptional } from './resources.js';
import { formatNumber } from '../utils/formatNumber.js';
import { MARKET_RESOURCES } from './market.js';
import { STORIES } from './story.js';

/**
 * Content a village grants when it turns friendly. See `VillageSchema.unlocks`.
 */
export interface VillageUnlocks {
  techs?: string[];
  buildings?: string[];
}

/**
 * Permanent bonuses a friendly village pays out. See
 * `VillageSchema.friendlyBoost`.
 */
export interface VillageFriendlyBoost {
  rebirthSpecies?: Record<string, number>;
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
  { villageId: 'village-2', resources: ['copper', 'tin', 'bronze', 'coffee'] },
  { villageId: 'village-3', resources: ['paper'] },
  { villageId: 'village-4', resources: ['clay', 'glass'] },
  { villageId: 'village-5', resources: ['iron_ore', 'iron', 'zinc'] },
  { villageId: 'village-6', resources: ['coal', 'lime', 'sand', 'steel', 'brass'] },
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

const EXPLORE_MORE_HINT = 'Hmm, maybe we could explore more.';
const FAITH_POWERED_HINT = 'Hmm, maybe we need some aether-powered exploration to find more.';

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
 * `faith_instinct` skill, which opens Monuments research. Befriending it
 * opens its trade, including coffee. `coal_mining` is researched after Monuments, behind
 * the `inspiring_faith` skill a finished monument grants.
 *
 * The third village is found by geo-knowledge alone. *Befriending* it grants
 * the `mana_instinct` skill.
 *
 * The fourth village is found by geo-knowledge alone. *Befriending* it grants
 * the `faith_production_knowledge` skill and offers its gnomes on the time
 * travel screen.
 *
 * The fifth village is found by geo-knowledge at four times the fourth
 * village's threshold, and only once the diviners have built up
 * `300` of divination time. *Befriending* it grants the `mana_knowledge` skill.
 *
 * The sixth village is found by geo-knowledge at twice the fifth village's
 * threshold, and only once `600` of divination time is held. It turns friendly
 * only while `5` infused oil is held. *Befriending* it grants the
 * `aether_study` skill.
 */
const VILLAGE_DEFS: ReadonlyArray<{
  id: string;
  name: string;
  discoveryThreshold: number;
  friendlyThreshold: number;
  /** The faint line the Diplomacy tab shows while this is the next village to find. It hints at what finds it without spelling it out. */
  discoveryHint: string;
  requiresBuilding?: string;
  requiresResources?: ResourceOptional;
  /** Resources that must be held (not spent) for the village to turn friendly. */
  friendlyRequiresResources?: ResourceOptional;
  unlocks?: VillageUnlocks;
  grantsSkill?: string;
  friendlyGrantsSkill?: string;
  discoveryStoryId?: string;
  friendlyStoryId?: string;
  /** A beat fired once ever when the village turns friendly in the second life (one rebirth done). */
  secondLifeFriendlyStoryId?: string;
  friendlyBoost?: VillageFriendlyBoost;
}> = [
  {
    id: 'village-1',
    name: 'Riverrun',
    discoveryThreshold: 50,
    discoveryHint: EXPLORE_MORE_HINT,
    friendlyThreshold: 50,
    discoveryStoryId: STORIES.village1.id,
    friendlyStoryId: STORIES.village1Friendly.id,
    secondLifeFriendlyStoryId: STORIES.village1FriendlySecondLife.id,
    // Befriending the first village makes its elves available on the rebirth
    // screen: one per rebirth.
    friendlyBoost: { rebirthSpecies: { elf: 1 } },
  },
  {
    id: 'village-2',
    name: 'Hephaestia',
    discoveryThreshold: 350,
    discoveryHint: EXPLORE_MORE_HINT,
    friendlyThreshold: 400000,
    // Merely discovering this village makes the avatar wonder whether faith
    // is real: the first skill, and the key to Monuments research.
    grantsSkill: 'faith_instinct',
    discoveryStoryId: STORIES.village2.id,
    friendlyStoryId: STORIES.village2Friendly.id,
  },
  {
    id: 'village-3',
    name: 'Ásgarth',
    // assumes a decent chunk of astronomer time put into finding them
    discoveryThreshold: 10000,
    discoveryHint: EXPLORE_MORE_HINT,
    // Sized so loop 2 still befriends it near its end once village 2's x2.5
    // influence multiplier applies (see the village influence multiplier).
    friendlyThreshold: 16_000_000,
    discoveryStoryId: STORIES.village3.id,
    // Befriending (not merely finding) this village is what teaches the
    // avatar about mana.
    friendlyGrantsSkill: 'mana_instinct',
    friendlyStoryId: STORIES.village3Friendly.id,
  },
  {
    id: 'village-4',
    // Per-Thoth: Thoth is the god of the moon, wisdom, knowledge, time,
    // writing, science, magic, art and judgement.
    name: 'Per-Thoth',
    discoveryThreshold: 60000,
    discoveryHint: EXPLORE_MORE_HINT,
    // Sized so loop 3 reaches it near its end (about 2h10m), under villages 2
    // and 3's x6.25 and the painting/sculpture influence factors of 35 and 50
    friendlyThreshold: 250_000_000,
    discoveryStoryId: STORIES.village4.id,
    // Befriending this village makes its gnomes available on the rebirth
    // screen and teaches the avatar how production feeds faith.
    friendlyGrantsSkill: 'faith_production_knowledge',
    friendlyStoryId: STORIES.village4Friendly.id,
    friendlyBoost: { rebirthSpecies: { gnome: 1 } },
  },
  {
    id: 'village-5',
    // Srivijaya: the maritime kingdom of Sumatra, a seat of Buddhist
    // scholarship and a crossroads of the sea trade, whose rulers were said
    // to command unseen powers of the sea and sky.
    // Aside: In the modern world, has great species diversity
    name: 'Srivijaya',
    // 3x-ish village 4, then rounded off. (should hit normal/consistent exponential after this?)
    discoveryThreshold: 200000,
    discoveryHint: FAITH_POWERED_HINT,
    // Divination time must be present (held, not spent) to find it.
    requiresResources: { divination_time: 300 },
    // 15x village 4.
    friendlyThreshold: 3_750_000_000,
    discoveryStoryId: STORIES.village5.id,
    // Befriending this village teaches the avatar how aether moves through a
    // people.
    friendlyGrantsSkill: 'mana_knowledge',
    friendlyStoryId: STORIES.village5Friendly.id,
  },
  {
    id: 'village-6',
    name: 'Atlantis',
    discoveryThreshold: 400000,
    discoveryHint: FAITH_POWERED_HINT,
    requiresResources: { divination_time: 600 },
    // Infused oil must be present (held, not spent) to befriend it.
    // ~10min of production w/ _no_ aether boosts, powering 1div 2infusers
    friendlyRequiresResources: { infused_oil: 5 },
    // 15x village 5.
    friendlyThreshold: 56_250_000_000,
    discoveryStoryId: STORIES.village6.id,
    // Befriending this village teaches the avatar how aether is worked into
    // hardened, infused materials.
    friendlyGrantsSkill: 'aether_study',
    friendlyStoryId: STORIES.village6Friendly.id,
  },
];

/**
 * Fresh village list for a new world. Every village starts undiscovered.
 *
 * Returns deep copies so callers (the initial state, a save migration, a
 * hard reset) each get their own objects and never share references with
 * this module-level definition.
 */
export function createInitialVillages(): Village[] {
  return VILLAGE_DEFS.map((v) => ({
    ...v,
    requiresResources: v.requiresResources && { ...v.requiresResources },
    friendlyRequiresResources: v.friendlyRequiresResources && { ...v.friendlyRequiresResources },
    friendlyBoost: v.friendlyBoost && {
      rebirthSpecies: v.friendlyBoost.rebirthSpecies && { ...v.friendlyBoost.rebirthSpecies },
    },
    status: 'undiscovered' as const,
  }));
}

/**
 * The condition for a village to turn friendly, as the Diplomacy tab words it:
 * the influence threshold, plus any resources that must be held (not spent).
 */
export function describeFriendlyCondition(
  village: Pick<Village, 'friendlyThreshold' | 'friendlyRequiresResources'>,
): string {
  const held = Object.entries(village.friendlyRequiresResources ?? {})
    .map(([key, amount]) => `${formatNumber(amount)} ${RESOURCES[key as ResourceEnum]?.name ?? key}`);
  const influence = `${formatNumber(village.friendlyThreshold)} cultural or scientific influence`;

  return held.length > 0 ? `${influence}, while holding ${held.join(', ')}` : influence;
}
