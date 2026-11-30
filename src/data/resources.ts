/**
 * The resource catalog.
 *
 * Every physical resource the engine tracks lives here with its market and
 * rarity metadata. The ResourceSchema in worldState.ts is derived from this
 * map, so adding a resource only requires one entry.
 *
 * INVARIANT (game_design/resources.md): manufactured resources should have
 * a higher baseFactor and baseRarity than the raw materials they come from.
 */

import type { TechnologyId } from './technologies.js';

/** Where a resource comes from. */
export type ResourceCategory = 'rawMaterial' | 'manufactured' | 'metaphysical' | 'abstract';

/** All resources the engine tracks. */
export const RESOURCES = {
  /** The medium of exchange; never traded on the market. */
  gold: {
    capped: false,
    name: 'Gold',
    description: 'The medium of exchange. Spent and earned, never bought or sold.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'metaphysical' as const,
    production: null,
    unlocksTech: null as TechnologyId | null,
  },
  /** Accumulates from per-person research; used to unlock technologies. */
  research: {
    capped: true,
    name: 'Research',
    description: 'Accumulates from everyday discoveries. Used to unlock technologies.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'metaphysical' as const,
    production: null,
    unlocksTech: null as TechnologyId | null,
  },
  /** Grown by farmers; consumed by every person. */
  food: {
    capped: true,
    name: 'Food',
    description: 'Keeps your population fed. A shortage stalls growth.',
    baseFactor: 0.4,
    baseRarity: 1,
    tradeable: true,
    category: 'rawMaterial' as const,
    production: 'farmer',
    unlocksTech: null as TechnologyId | null,
  },
  /** The basic building material, harvested by lumberjacks. */
  wood: {
    capped: true,
    name: 'Wood',
    description: 'The basic building material. Used for construction of many buildings.',
    baseFactor: 0.45,
    baseRarity: 1,
    tradeable: true,
    category: 'rawMaterial' as const,
    production: 'lumberjack',
    unlocksTech: null as TechnologyId | null,
  },
  /** Mined from quarries; the other basic building material. */
  stone: {
    capped: true,
    name: 'Stone',
    description: 'Mined for sturdy buildings, clay, and other earthern projects.',
    baseFactor: 0.65,
    baseRarity: 1,
    tradeable: true,
    category: 'rawMaterial' as const,
    production: 'quarrier',
    unlocksTech: null as TechnologyId | null,
  },
  /** Mined by copper miners; a raw material for bronze. */
  copper: {
    capped: true,
    name: 'Copper',
    description: 'A reddish metal mined from deep deposits. Used in alloys for tools.',
    baseFactor: 2.5,
    baseRarity: 3,
    tradeable: true,
    category: 'rawMaterial' as const,
    production: 'copper_miner',
    unlocksTech: 'mining' as TechnologyId,
  },
  /** Mined by tin miners; a rarer raw material for bronze. */
  tin: {
    capped: true,
    name: 'Tin',
    description: 'A soft, silver-white metal. Rare deposits make it prized. Used in alloys for tools.',
    baseFactor: 3.25,
    baseRarity: 4,
    tradeable: true,
    category: 'rawMaterial' as const,
    production: 'tin_miner',
    unlocksTech: 'mining' as TechnologyId,
  },
  /** Mined from deep deposits; the raw material for iron. */
  iron_ore: {
    capped: true,
    name: 'Iron',
    description: 'A heavy, dark ore dug from deep deposits. Can be cast into ingots for iron toolmaking.',
    baseFactor: 2.75,
    baseRarity: 3,
    tradeable: true,
    category: 'rawMaterial' as const,
    production: 'iron_miner',
    unlocksTech: 'iron_mining' as TechnologyId,
  },
  /** Shaped by ceramists from stone; used for pottery and other wares. */
  clay: {
    capped: true,
    name: 'Clay',
    description: 'Shaped into pottery and other useful wares.',
    baseFactor: 2.1,
    baseRarity: 2,
    tradeable: true,
    category: 'manufactured' as const,
    production: 'ceramist',
    unlocksTech: 'clay_making' as TechnologyId,
  },
  /** Pressed from wood pulp; used for writing and record-keeping. */
  paper: {
    capped: true,
    name: 'Paper',
    description: 'Sheets pressed from processed wood pulp. The foundation of literacy and a strong organizing tool for knowledge.',
    baseFactor: 2.25,
    baseRarity: 3,
    tradeable: true,
    category: 'manufactured' as const,
    production: 'paper_maker',
    unlocksTech: 'paper_making' as TechnologyId,
  },
  /** Cast from copper and tin; a strong alloy for tools and weapons. */
  bronze: {
    capped: true,
    name: 'Bronze Ingot',
    description: 'A strong alloy of copper and tin. Superior to either metal alone, and used for tools.',
    baseFactor: 8.25,
    baseRarity: 5,
    tradeable: true,
    category: 'manufactured' as const,
    production: 'bronze_caster',
    unlocksTech: 'bronze_alloy' as TechnologyId,
  },
  /** Smelted from iron ore; a tough metal for stronger tools. */
  iron: {
    capped: true,
    name: 'Iron Ingot',
    description: 'A tough metal smelted from iron ore. Harder than bronze and the basis for stronger tools.',
    baseFactor: 9.5,
    baseRarity: 5,
    tradeable: true,
    category: 'manufactured' as const,
    production: 'iron_caster',
    unlocksTech: 'iron_smelting' as TechnologyId,
  },
  /** Accumulated by explorers; measures how much of the world is known. */
  geo_knowledge: {
    capped: true,
    name: 'Maps',
    description: 'Surveys of the world around us and nearby resources. Perhaps we\'ll find something interesting.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'metaphysical' as const,
    production: 'explorer',
    unlocksTech: null as TechnologyId | null,
  },
  /** Written by playwrights; the raw material of cultural influence. */
  plays: {
    capped: true,
    name: 'Plays',
    description: 'Written works performed for the people. The foundation of cultural influence.',
    baseFactor: 6.5,
    baseRarity: 3,
    tradeable: true,
    category: 'manufactured' as const,
    production: 'playwright',
    unlocksTech: 'drama' as TechnologyId,
  },
  /**
   * Cultural influence, generated from plays.
   *
   * An abstract resource: it is carried across rebirth and spent on the
   * rebirth screen. It promotes outsider villages to friendly relations.
   */
  cultural_influence: {
    capped: false,
    name: 'Cultural Influence',
    description: 'The reach of your civilization\'s culture. Carried across rebirth; promotes outsider villages to friendly.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'abstract' as const,
    production: null,
    unlocksTech: null as TechnologyId | null,
  },
} as const;

export type ResourceEnum = keyof typeof RESOURCES;
export type ResourceEntry = (typeof RESOURCES)[ResourceEnum];

export const RESOURCE_DISPLAY_ORDER: ResourceEnum[] = Object.keys(RESOURCES) as ResourceEnum[];

/** Represents a tally of 0 for all resources */
export const EMPTY_RESOURCE_BASE: Resource = Object.fromEntries(Object.keys(RESOURCES).map(k => [k, 0])) as Resource;

/**
 * The resource shape used by the engine.
 *
 * Every key in RESOURCES maps to a number, so this stays in sync with the
 * catalog automatically.
 */
/** Resources that have a storage cap (and a capped display in the UI). */
export type CappedResource = 'wood' | 'stone' | 'food' | 'research' | 'clay' | 'copper' | 'tin' | 'bronze' | 'iron_ore' | 'iron' | 'paper' | 'geo_knowledge' | 'plays';

/** Runtime array of capped resource keys, derived from the RESOURCES catalog. */
export const CAPPED_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.capped)
  .map(([key]) => key) as CappedResource[];

// TODO add compile-time test if there's a capped resource mismatch

export type Resource = { [K in ResourceEnum]: number };
/** A resource record where omitted fields default to 0 at runtime. */
export type ResourceOptional = Partial<Record<ResourceEnum, number>>;

/** Fill a partial resource object with 0 for every missing key. */
export function fillResource(partial: ResourceOptional): Resource {
  const result = {} as Resource;
  for (const key of Object.keys(RESOURCES) as ResourceEnum[] as ResourceEnum[]) {
    result[key] = partial[key] ?? 0;
  }

  return result;
}

/** The tradable resources (those that can be bought or sold at market). */
export const MARKET_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.tradeable)
  .map(([key]) => key);

/** Raw materials: harvested or gathered directly from the world. */
export const RAW_MATERIAL_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.category === 'rawMaterial')
  .map(([key]) => key);

/** Manufactured resources: crafted from raw materials. */
export const MANUFACTURED_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.category === 'manufactured')
  .map(([key]) => key);

/** Metaphysical resources, such as research or faith */
export const METAPHYSICAL_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.category === 'metaphysical')
  .map(([key]) => key);

/** Abstract resources: carried across rebirth and spent on the rebirth screen. */
export const ABSTRACT_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.category === 'abstract')
  .map(([key]) => key);
