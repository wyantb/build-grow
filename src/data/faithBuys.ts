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
 *  - **Simple buys** (Foundation, Hoarding, Scholarship, Insight, Yield,
 *    Craftsmanship) are keyed by a plain `id`. The repeatable % buys are
 *    flat-cost-forever (per Brian): the cost never rises with the count
 *    owned.
 *  - **Parameterized buys** (Lineage, City Vault, Devotion, smith perks,
 *    Single Yield) are keyed by an `id` carrying a parameter —
 *    `lineage:<species>:<stat>`, `city_vault:<resource>`,
 *    `devotion:<monument>`, `smith_perk:<job>` and
 *    `single_yield:<resource>` — so the flat `purchases` ledger can track how
 *    many of each specific buy a player owns. Their cost curves depend on
 *    the parameter and the count already owned.
 */
import type { CappedResource, ResourceEnum } from './resources.js';
import { RESOURCES } from './resources.js';
import { MONUMENTS, getMonumentType } from './monuments.js';
import { JOBS } from './jobs.js';
import { getTechnology } from './technologies.js';
import type { StatName } from './species.js';
import { SPECIES } from './species.js';

/** How many species a world needs before Birth Policy: Preserved is offered. */
export const BIRTH_POLICY_MIN_SPECIES = 3;

export type SimpleFaithBuyId =
  | 'foundation_steel'
  | 'foundation_storage'
  | 'foundation_research_cap'
  | 'foundation_productivity'
  | 'foundation_craftsmanship'
  | 'foundation_shamanism'
  | 'foundation_informed_infusion'
  | 'production_influence'
  | 'capped_influence'
  | 'instinctive_memory'
  | 'building_queue'
  | 'birth_policy_preserved'
  | 'hoarding'
  | 'scholarship'
  | 'insight'
  | 'yield'
  | 'craftsmanship';

/** Every simple (non-parameterized) buy id. */
export const SIMPLE_FAITH_BUY_IDS: readonly SimpleFaithBuyId[] = [
  'foundation_steel',
  'foundation_storage',
  'foundation_research_cap',
  'foundation_productivity',
  'foundation_craftsmanship',
  'foundation_shamanism',
  'foundation_informed_infusion',
  'production_influence',
  'capped_influence',
  'instinctive_memory',
  'building_queue',
  'birth_policy_preserved',
  'hoarding',
  'scholarship',
  'insight',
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
  /** Skills the avatar must know before the buy is offered at all. */
  requiresSkills?: readonly string[];
  /** How many species the player must be able to choose for a time travel before the buy is offered. */
  requiresSpecies?: number;
  /** Buys the avatar must own before this one is offered at all. */
  requiresBuys?: readonly SimpleFaithBuyId[];
  /**
   * A leveled buy: the cost of each successive level, indexed by the count
   * owned. The buy is maxed once the count reaches the array's length, and
   * `cost` is the first level's.
   */
  levelCosts?: readonly number[];
}

export const FAITH_BUYS: Record<SimpleFaithBuyId, FaithBuyEntry> = {
  foundation_steel: {
    id: 'foundation_steel',
    name: 'Foundation - Steel',
    description: 'Unlocks steel technology. One-time.',
    cost: 1,
    repeatable: false,
    grantsSkill: 'steel',
  },
  foundation_storage: {
    id: 'foundation_storage',
    name: 'Foundation - Storage',
    description: '+25% to non-research storage caps. One-time.',
    cost: 3,
    repeatable: false,
  },
  foundation_productivity: {
    id: 'foundation_productivity',
    name: 'Foundation - Productivity',
    description: '+10% to raw and manufactured resource production. One-time.',
    cost: 1,
    repeatable: false,
  },
  foundation_craftsmanship: {
    id: 'foundation_craftsmanship',
    name: 'Foundation - Craftsmanship',
    description: '+5% manufactured resource production. One-time.',
    cost: 2,
    repeatable: false,
  },
  foundation_shamanism: {
    id: 'foundation_shamanism',
    name: 'Foundation - Shamanist Aether Rituals',
    description: 'Grants the Shamanist Aether Rituals skill, which opens the tech of the same name. One-time.',
    cost: 1,
    repeatable: false,
    grantsSkill: 'shamanism',
    requiresSkills: ['mana_instinct'],
  },
  foundation_informed_infusion: {
    id: 'foundation_informed_infusion',
    name: 'Foundation - Informed Infusion',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Grants the Informed Infusion skill, which opens the Influenced Infusions tech. One-time.',
    cost: 1,
    repeatable: false,
    grantsSkill: 'informed_infusion',
    requiresSkills: ['aether_study'],
  },
  foundation_research_cap: {
    id: 'foundation_research_cap',
    name: 'Foundation - Research Cap',
    description: '+25% to the research storage cap. One-time.',
    cost: 8,
    repeatable: false,
  },
  production_influence: {
    id: 'production_influence',
    name: 'Production Influence',
    description: 'Raw and manufactured production generates production influence as it is produced, alongside the resource, in place of requiring each to overflow. One-time.',
    cost: 8,
    repeatable: false,
    requiresSkills: ['faith_production_knowledge'],
  },
  instinctive_memory: {
    id: 'instinctive_memory',
    name: 'QoL: Instinctive Research Memory',
    description: 'Every technology your people have ever mastered requires less of your attention to repeat. Shows past discoveries on the research tab and lets you queue them.',
    cost: 5,
    repeatable: false,
    grantsSkill: 'instinctive_memory',
  },
  building_queue: {
    id: 'building_queue',
    name: 'QoL: Building Managers',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Your people are more self-sufficient; they can be told what to build, and will build it. A building you cannot afford yet goes on a queue and is built as soon as its costs are met.',
    cost: 15,
    repeatable: false,
    grantsSkill: 'building_queue',
  },
  capped_influence: {
    id: 'capped_influence',
    name: 'Capped Influence',
    description: 'Raises the boosted influence bonus of resources at their storage cap by another 25% per level (to 50%, 75%, then 100%).',
    cost: 10,
    repeatable: true,
    requiresSkills: ['faith_production_knowledge'],
    levelCosts: [10, 20, 50],
  },
  birth_policy_preserved: {
    id: 'birth_policy_preserved',
    name: 'Birth Policy: Preserved',
    description: 'New pops are no longer born by chance. Each birth goes to the species furthest below its share of your starting people, so the starting mix repeats at every multiple of the population. One-time.',
    cost: 15,
    repeatable: false,
    requiresSpecies: BIRTH_POLICY_MIN_SPECIES,
  },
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
    cost: 5,
    repeatable: true,
  },
  insight: {
    id: 'insight',
    name: 'Insight',
    description: '+5% research production per buy. Repeatable, flat cost.',
    cost: 7,
    repeatable: true,
  },
};

/** The flat addend a single City Vault buy grants to one resource. */
export const CITY_VAULT_FLAT_STORAGE = 200;

/** The Faith Power cost of the n-th City Vault buy for one resource (1-based). */
export const cityVaultCost = (ownedForResource: number): number => 3 * 2 ** (ownedForResource + 1);

/** The stat gain a single Lineage buy grants. */
export const LINEAGE_STAT_GAIN = 2;

/** The Faith Power cost of a Lineage buy for one stat at its current value. */
export const lineageCost = (stat: StatName, currentValue: number): number => {
  // The aether and faith efficiencies are 5x the cost of the other core stats.
  const base = stat === 'manaSensitivity' || stat === 'faithEfficiency' ? 5 : 1;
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
 * `ceil(baseFactor) * 2`. A harder-to-find resource costs more to secure.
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
 * One smith perk: a tool-forging job and the caster job it can later boost.
 * Each line has a two-step Faith buy, bought in order:
 *  - level 1 makes the smith's per-worker tool improvement compound
 *    (`(1 + rate)^workers` instead of `1 + workers × rate`);
 *  - level 2 grants `skillId`, which opens a tech (`techId`) in future
 *    worlds; researching it applies the smith's boost to `casterJobId`.
 */
export interface SmithPerk {
  /** The tool-forging job (bronzesmith, blacksmith, steelsmith). */
  smithJobId: string;
  /** The metal-making job the level-2 tech lets the smith boost. */
  casterJobId: string;
  /** The line's display name. */
  name: string;
  /** The skill the level-2 buy grants; the line's caster tech requires it. */
  skillId: string;
  /** The tech the level-2 skill opens. */
  techId: string;
  /** Faith Power cost of level 1, then level 2. */
  costs: readonly [number, number];
  /** Skills the avatar must know before any level of this line is offered or bought. */
  requiresSkills: readonly string[];
}

/**
 * The hidden skill that opens every smith perk line. Nothing grants it yet:
 * it is meant for a future challenge.
 */
const SMITH_PERK_REQUIRED_SKILLS: readonly string[] = ['smithing_mastery'];

/** Every smith perk, in era order. */
export const SMITH_PERKS: readonly SmithPerk[] = [
  {
    smithJobId: 'brazier_tender',
    casterJobId: 'bronze_caster',
    name: 'Bronzesmith',
    skillId: 'bronze_forging',
    techId: 'bronze_crucible',
    costs: [5, 15],
    requiresSkills: SMITH_PERK_REQUIRED_SKILLS,
  },
  {
    smithJobId: 'blacksmith',
    casterJobId: 'iron_caster',
    name: 'Blacksmith',
    skillId: 'iron_forging',
    techId: 'iron_bellows',
    costs: [7, 17],
    requiresSkills: SMITH_PERK_REQUIRED_SKILLS,
  },
  {
    smithJobId: 'steelsmith',
    casterJobId: 'steelworker',
    name: 'Steelsmith',
    skillId: 'steel_forging',
    techId: 'steel_converter_lining',
    costs: [9, 19],
    requiresSkills: SMITH_PERK_REQUIRED_SKILLS,
  },
];

/** The top level of every smith perk. */
export const SMITH_PERK_MAX_LEVEL = 2;

/** Encode a smith perk buy key: `smith_perk:<smithJobId>`. The level is its purchase count. */
export const smithPerkBuyKey = (smithJobId: string): string => `smith_perk:${smithJobId}`;

/** The smith perk for a smith job id, if it has one. */
export const getSmithPerk = (smithJobId: string): SmithPerk | undefined =>
  SMITH_PERKS.find((line) => line.smithJobId === smithJobId);

/** The Faith Power cost of a smith perk's next level at `level` owned (0 when maxed out). */
export const smithPerkCost = (smithJobId: string, level: number): number =>
  getSmithPerk(smithJobId)?.costs[level] ?? 0;

/**
 * Single Yield: a leveled buy per raw resource, a +5% production boost to that
 * one resource per level. The key is `single_yield:<resource>` and the level
 * is its purchase count. Owning all of a resource's levels doubles its total
 * boost (1.05, 1.10, then 1.30).
 */
export const singleYieldBuyKey = (resource: ResourceEnum): string => `single_yield:${resource}`;

/** The production bonus one Single Yield level grants before the final doubling. */
export const SINGLE_YIELD_STEP_BONUS = 0.05;

// Flat 1 FP per level (Brian): one resource's boost is narrow next to Yield.
/** The Faith Power cost of each Single Yield level for one resource; every level costs the same flat amount. */
export const SINGLE_YIELD_COSTS: readonly number[] = [1, 1, 1];

/** The top Single Yield level of a resource. */
export const SINGLE_YIELD_MAX_LEVEL = SINGLE_YIELD_COSTS.length;

/** The Faith Power cost of the next Single Yield level at `level` owned (0 when maxed out). */
export const singleYieldCost = (level: number): number => SINGLE_YIELD_COSTS[level] ?? 0;

/** The production multiplier one resource gets from `level` Single Yield buys. */
export const singleYieldMultiplier = (level: number): number => {
  const owned = Math.min(Math.max(level, 0), SINGLE_YIELD_MAX_LEVEL);
  const bonus = owned * SINGLE_YIELD_STEP_BONUS;

  return 1 + (owned >= SINGLE_YIELD_MAX_LEVEL ? bonus * 2 : bonus);
};

/**
 * The raw resources a Single Yield buy may target, in catalog order. The
 * dialog lists the ones the player has ever discovered.
 */
export const SINGLE_YIELD_RESOURCES: readonly ResourceEnum[] = (
  Object.entries(RESOURCES) as [ResourceEnum, { category: string }][]
)
  .filter(([, r]) => r.category === 'rawMaterial')
  .map(([key]) => key);

/**
 * Whether a raw resource has ever been discovered, given the techs
 * researched in any loop: its unlock tech (or reveal tech) is among them, or
 * it needs no tech at all.
 */
export const isResourceEverDiscovered = (
  resource: ResourceEnum,
  discoveredTechs: readonly string[],
): boolean => {
  const entry = RESOURCES[resource] as { unlocksTech: string | null; revealedByTech?: string };
  const techs = [entry.unlocksTech, entry.revealedByTech].filter((id): id is string => !!id);
  if (techs.length === 0) {return true;}

  return techs.some((id) => discoveredTechs.includes(id));
};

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
  /** How many of this buy are owned (the level, for a leveled buy). */
  count: number;
  /** What the buy does, for its tooltip. */
  description: string;
  /** Whether the buy can be owned more than once, so its count is shown from the first. */
  repeatable: boolean;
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
  if (kind === 'smith_perk' && first) {
    return `${getSmithPerk(first)?.name ?? first} Perk`;
  }
  if (kind === 'single_yield' && first) {
    return `Single Yield - ${RESOURCES[first as ResourceEnum]?.name ?? first}`;
  }

  return FAITH_BUYS[key as SimpleFaithBuyId]?.name ?? key;
};

/** What a monument's Devotion buy does. */
export const devotionDescription = (monumentId: string): string => {
  const monument = getMonumentType(monumentId);
  const name = monument?.name ?? 'the monument';
  const influence = (monument?.influenceType ?? 'influence').replace(/_influence$/, '').replace(/_/g, ' ');

  return `Level 1 turns each finished copy of ${name} into a Temple Boost slot, which you assign to one job to multiply its production. `
    + `Level 2 unlocks its capped-storage ${influence} influence bonus (with a third finished copy).`;
};

/** What one step of a smith perk does (step 1 or 2). */
export const smithPerkStepDescription = (line: SmithPerk, step: 1 | 2): string => {
  if (step === 1) {
    return `Each ${line.name}'s tool improvement multiplies per worker instead of adding.`;
  }
  const casterName = JOBS[line.casterJobId]?.name ?? line.casterJobId;
  const techName = getTechnology(line.techId)?.name ?? line.techId;

  return `Unlocks ${techName}, which boosts the ${casterName} like the ${line.name}'s tools.`;
};

/** What a ledger key's buy does, for the purchases tab's tooltip. */
export const faithPurchaseDescription = (key: string, count: number): string => {
  const [kind, first, second] = key.split(':');
  if (kind === 'lineage') {
    return `+${LINEAGE_STAT_GAIN} to ${second ?? 'a stat'} for ${SPECIES.find((s) => s.id === first)?.name ?? first} in every future loop.`;
  }
  if (kind === 'city_vault' && first) {
    return `+${CITY_VAULT_FLAT_STORAGE} flat storage for ${RESOURCES[first as ResourceEnum]?.name ?? first} in the city center.`;
  }
  if (kind === 'trade_partner' && first) {
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    return `${RESOURCES[first as ResourceEnum]?.name ?? first} can be traded at market without a friendly village.`;
  }
  if (key === EXTRA_TRADE_ROUTES_BUY_ID) {
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    return 'Raises the copy cap of both the Market and the Caravanserai by one per buy.';
  }
  if (kind === 'devotion' && first) {
    return devotionDescription(first);
  }
  if (kind === 'smith_perk' && first) {
    const line = getSmithPerk(first);
    if (!line) return '';
    const steps = [smithPerkStepDescription(line, 1)];
    if (count >= SMITH_PERK_MAX_LEVEL) steps.push(smithPerkStepDescription(line, 2));

    return steps.join(' ');
  }
  if (kind === 'single_yield' && first) {
    return `+${SINGLE_YIELD_STEP_BONUS * 100}% ${RESOURCES[first as ResourceEnum]?.name ?? first} production per buy; the final buy doubles the whole boost.`;
  }

  return FAITH_BUYS[key as SimpleFaithBuyId]?.description ?? '';
};

/** Whether a ledger key's buy can be owned more than once (its count shows from the first). */
export const isRepeatableFaithPurchase = (key: string): boolean => {
  const kind = key.split(':')[0];
  if (kind === 'trade_partner') return false;
  if (kind === 'lineage' || kind === 'city_vault' || kind === 'devotion' || kind === 'smith_perk' || kind === 'single_yield') return true;
  if (key === EXTRA_TRADE_ROUTES_BUY_ID) return true;

  return FAITH_BUYS[key as SimpleFaithBuyId]?.repeatable ?? false;
};

/** The influence bonus every resource at its storage cap earns from the start. */
export const CAPPED_INFLUENCE_BASE_BONUS = 0.25;

/** The extra bonus each Capped Influence level adds. */
export const CAPPED_INFLUENCE_LEVEL_BONUS = 0.25;

/** The Faith Power cost of a simple buy's next purchase at `owned` bought (0 when maxed out). */
export const simpleFaithBuyCost = (id: SimpleFaithBuyId, owned: number): number => {
  const entry = FAITH_BUYS[id];
  if (!entry.levelCosts) {return entry.cost;}

  return entry.levelCosts[owned] ?? 0;
};

/** Whether a simple buy has no further purchase to make at `owned` bought. */
export const isSimpleFaithBuyMaxed = (id: SimpleFaithBuyId, owned: number): boolean => {
  const entry = FAITH_BUYS[id];
  if (entry.levelCosts) {return owned >= entry.levelCosts.length;}

  return !entry.repeatable && owned > 0;
};

/**
 * Simple buys that live on the Lineage tab instead of the Upgrades tab.
 */
export const LINEAGE_TAB_BUY_IDS: readonly SimpleFaithBuyId[] = ['birth_policy_preserved'];

/** The tabs of the Faith Power screen, in display order. */
export const FAITH_TAB_IDS = ['upgrades', 'devotion', 'smithing', 'lineage', 'vault', 'trade'] as const;

export type FaithTabId = typeof FAITH_TAB_IDS[number];

/** The id of the Single Yield row among a tab's options. */
export const SINGLE_YIELD_OPTION_ID = 'single_yield';

/** The id of one Lineage stat among a tab's options (the same for every species). */
export const lineageOptionId = (stat: StatName): string => `lineage:${stat}`;
