/**
 * The Faith Power buy catalog.
 *
 * Faith Power is the rebirth-type prestige currency (see
 * `game_design/rebirth.md`). It is earned at rebirth
 * (the friendly-village count) and spent here on permanent upgrades that
 * apply to every future world. Faith buys are only purchased from the
 * rebirth view, outside the world.
 *
 * Two shapes:
 *  - **Simple buys** (Foundation, Hoarding, Scholarship, Yield,
 *    Craftsmanship) are keyed by a plain `id`. The repeatable % buys are
 *    flat-cost-forever (per Brian): the cost never rises with the count
 *    owned.
 *  - **Parameterized buys** (Lineage, City Vault) are keyed by an
 *    `id` carrying a parameter — `lineage:<species>:<stat>` and
 *    `city_vault:<resource>` — so the flat `purchases` ledger can track how
 *    many of each specific buy a player owns. Their cost curves depend on
 *    the parameter and the count already owned.
 */
import type { CappedResource, ResourceEnum } from './resources.js';
import { RESOURCES } from './resources.js';
import { MONUMENTS, getMonumentType } from './monuments.js';
import type { StatName } from './species.js';
import { SPECIES } from './species.js';

export type SimpleFaithBuyId =
  | 'foundation_steel'
  | 'foundation_storage'
  | 'foundation_research_cap'
  | 'foundation_productivity'
  | 'hoarding'
  | 'scholarship'
  | 'yield'
  | 'craftsmanship';

/** Every simple (non-parameterized) buy id. */
export const SIMPLE_FAITH_BUY_IDS: readonly SimpleFaithBuyId[] = [
  'foundation_steel',
  'foundation_storage',
  'foundation_research_cap',
  'foundation_productivity',
  'hoarding',
  'scholarship',
  'yield',
  'craftsmanship',
];

/** A Faith buy, as the catalog holds it. */
export interface FaithBuyEntry {
  id: SimpleFaithBuyId;
  name: string;
  description: string;
  /** Flat Faith Power cost. Repeatable % buys never change with count. */
  cost: number;
  /** Whether the buy may be owned more than once. */
  repeatable: boolean;
  /** A skill the avatar gains the first time this buy is purchased. */
  grantsSkill?: string;
}

export const FAITH_BUYS: Record<SimpleFaithBuyId, FaithBuyEntry> = {
  foundation_steel: {
    id: 'foundation_steel',
    name: 'Foundation - Steel',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Grants the Steel skill. One-time.',
    cost: 1,
    repeatable: false,
    grantsSkill: 'steel',
  },
  foundation_storage: {
    id: 'foundation_storage',
    name: 'Foundation Storage',
    description: '+25% to non-research storage caps. One-time.',
    cost: 1,
    repeatable: false,
  },
  foundation_research_cap: {
    id: 'foundation_research_cap',
    name: 'Foundation Research Cap',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: '+25% to the research storage cap. One-time.',
    cost: 3,
    repeatable: false,
  },
  foundation_productivity: {
    id: 'foundation_productivity',
    name: 'Foundation Productivity',
    description: '+10% to raw and manufactured resource production. One-time.',
    cost: 1,
    repeatable: false,
  },
  // TODO foundation research; productivity should not boost it
  hoarding: {
    id: 'hoarding',
    name: 'Hoarding',
    description: '+5% non-research storage cap per buy. Repeatable, flat cost.',
    cost: 3,
    repeatable: true,
  },
  scholarship: {
    id: 'scholarship',
    name: 'Scholarship',
    description: '+5% research storage cap per buy. Repeatable, flat cost.',
    cost: 5,
    repeatable: true,
  },
  yield: {
    id: 'yield',
    name: 'Yield',
    description: '+5% raw material production per buy. Repeatable, flat cost.',
    cost: 2,
    repeatable: true,
  },
  craftsmanship: {
    id: 'craftsmanship',
    name: 'Craftsmanship',
    description: '+5% manufactured resource production per buy. Repeatable, flat cost.',
    cost: 3,
    repeatable: true,
  },
  // TODO research; yield/craft should not boost it
};

/** The flat addend a single City Vault buy grants to one resource. */
export const CITY_VAULT_FLAT_STORAGE = 200;

/** The Faith Power cost of the n-th City Vault buy for one resource (1-based). */
export const cityVaultCost = (ownedForResource: number): number => 3 * 2 ** (ownedForResource + 1);

/** The stat gain a single Lineage buy grants. */
export const LINEAGE_STAT_GAIN = 2;

/** The Faith Power cost of a Lineage buy for one stat at its current value. */
export const lineageCost = (stat: StatName, currentValue: number): number => {
  // manaSensitivity is 5x the cost of the other core stats.
  const base = stat === 'manaSensitivity' ? 5 : 1;
  // < 100 = 2, 100-199 = 3, 200-299 = 4, ... so floor(value/100) + 2.
  const band = Math.floor(Math.max(0, currentValue) / 100);

  return base * (band + 2);
};

/** Encode a Lineage buy key: `lineage:<species>:<stat>`. */
export const lineageBuyKey = (speciesId: string, stat: StatName): string =>
  `lineage:${speciesId}:${stat}`;

/** Encode a City Vault buy key: `city_vault:<resource>`. */
export const cityVaultBuyKey = (resource: CappedResource | ResourceEnum): string =>
  `city_vault:${resource}`;

/**
 * Encode a Trade Partner buy key: `trade_partner:<resource>`. Owning this
 * guarantees a trade partner for one resource, so it is tradable at market
 * without a friendly village. One-time per resource.
 */
export const tradePartnerBuyKey = (resource: ResourceEnum): string =>
  `trade_partner:${resource}`;

/**
 * The Faith Power cost to guarantee a trade partner for one resource:
 * `ceil(baseFactor) * 2`. A dearer resource costs more to secure.
 */
export const tradePartnerCost = (resource: ResourceEnum): number =>
  Math.ceil(RESOURCES[resource].baseFactor) * 2;

/**
 * The repeatable Faith buy that raises the per-type copy cap of both the
 * Market and the Caravanserai by one apiece ("extra trade routes"). Its
 * cost scales steeply with the count owned.
 */
export const EXTRA_TRADE_ROUTES_BUY_ID = 'extra_trade_routes' as const;

/** The Faith Power cost of the n-th Extra Trade Routes buy (1-based). */
export const extraTradeRoutesCost = (owned: number): number => 5 * 2 ** (owned + 1);

/**
 * Encode a Devotion buy key: `devotion:<monumentId>`. Each monument that
 * defines `devotion` has its own buy, which gates that monument's production
 * boost (level 1) and cap bonus (level 2). The level is the count owned, at
 * most the monument's top level.
 */
export const devotionBuyKey = (monumentId: string): string => `devotion:${monumentId}`;

/** Every monument id that has a Devotion buy, in catalog order. */
export const DEVOTION_MONUMENT_IDS: readonly string[] = MONUMENTS
  .filter((m) => m.devotion)
  .map((m) => m.id);

/** The display name of a monument's Devotion buy (empty when it has none). */
export const devotionName = (monumentId: string): string =>
  getMonumentType(monumentId)?.devotion?.name ?? '';

/** The top Devotion level of a monument (0 when it has none). */
export const devotionMaxLevel = (monumentId: string): number =>
  getMonumentType(monumentId)?.devotion?.costs.length ?? 0;

/** The Faith Power cost of the next level at `level` owned (0 when maxed out). */
export const devotionCost = (monumentId: string, level: number): number =>
  getMonumentType(monumentId)?.devotion?.costs[level] ?? 0;

/**
 * The capped resources a City Vault buy may target. Every capped resource
 * the catalog knows about is eligible; gold is uncapped so it is excluded
 * by the `capped` flag rather than a hand-written list.
 */
export const CITY_VAULT_ELIGIBLE_RESOURCES: readonly CappedResource[] = (
  Object.entries(RESOURCES) as [ResourceEnum, { capped?: boolean }][]
)
  .filter(([, r]) => r.capped)
  .map(([key]) => key as CappedResource);

/**
 * The tradable resources a Trade Partner buy may target: every resource the
 * catalog marks `tradeable` (a physical commodity). Derived from the catalog
 * rather than hand-written, so a new tradable resource is targetable for free.
 */
export const TRADE_PARTNER_ELIGIBLE_RESOURCES: readonly ResourceEnum[] = (
  Object.entries(RESOURCES) as [ResourceEnum, { tradeable?: boolean }][]
)
  .filter(([, r]) => r.tradeable)
  .map(([key]) => key);

/** One owned Faith purchase, as the dialog's purchases tab lists it. */
export interface FaithPurchase {
  /** The ledger key (`prestige.purchases`). */
  key: string;
  name: string;
  /** How many of this buy are owned. */
  count: number;
}

/** The display name of a ledger key. */
export const faithPurchaseName = (key: string): string => {
  const [kind, first, second] = key.split(':');
  if (kind === 'lineage') {
    const species = SPECIES.find((s) => s.id === first)?.name ?? first;

    return `Lineage - ${species} ${second}`;
  }
  if (kind === 'city_vault' && first) {
    return `City Vault - ${RESOURCES[first as ResourceEnum]?.name ?? first}`;
  }
  if (kind === 'trade_partner' && first) {
    return `Trade Partner - ${RESOURCES[first as ResourceEnum]?.name ?? first}`;
  }
  if (key === EXTRA_TRADE_ROUTES_BUY_ID) {
    return 'Extra Trade Routes';
  }
  if (kind === 'devotion' && first) {
    return devotionName(first) || key;
  }

  return FAITH_BUYS[key as SimpleFaithBuyId]?.name ?? key;
};
