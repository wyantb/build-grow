/**
 * Mana: the world mana pool, the shamans who draw on it, and the district
 * boost that draw grants. See `game_design/mana.md`.
 *
 * Every tunable number and every catalog (the attunement modes, the
 * districts a boost can land on, the resource → district map) lives here; the
 * per-tick rules live in `systems/manaSystem.ts` and the engine.
 */
import type { BuildingCategory } from './buildings.js';
import { BUILDING_CATEGORY_ORDER, getBuildingType } from './buildings.js';
import { JOBS } from './jobs.js';
import type { ResourceEnum } from './resources.js';
import { RESOURCES } from './resources.js';

/** Seconds of game time between two mana pulses into the world pool. */
export const MANA_PULSE_INTERVAL = 60;

/**
 * Game time (seconds) of a new world's first, early pulse. It fires once per
 * world, only for an avatar who knows `mana_instinct`; the regular pulses stay
 * on their own 60 s grid.
 */
export const MANA_FIRST_PULSE_TIME = 15;

/** The base size of a pulse, before its random factor. */
export const MANA_PULSE_BASE = 60;

/** A pulse is the base times a factor drawn from `[1 - spread, 1 + spread]`. */
export const MANA_PULSE_SPREAD = 0.5;

/** Seconds for the pool to lose half of what it holds. */
export const MANA_HALF_LIFE = 90;

/**
 * Aetheric influence a puller job earns per unit of aether it actually draws
 * from the pool, before the influence accrual multiplier.
 */
export const AETHERIC_INFLUENCE_PER_AETHER = 10;

/**
 * The strength of the district boost:
 * `1 + SHAMAN_BOOST_COEF × log10(1 + capturedPerSecond)`.
 * A placeholder until the boost is balanced.
 */
export const SHAMAN_BOOST_COEF = 1.3;

/**
 * How far ahead a new top district must be of the boosted one before the
 * boost moves, as a fraction: 0.1 means 10% or more.
 */
export const SHAMAN_SWITCH_MARGIN = 0.1;

/**
 * A capped resource in a monument's bill stops steering the attunement once
 * its stock reaches this fraction of its cap (and the stock also covers
 * `SHAMAN_STEP_STOCK_MULTIPLE` steps, see below). At the cap itself it always
 * stops.
 */
export const SHAMAN_NEAR_CAP_FRACTION = 0.85;

/**
 * How many 1% build steps of a resource the stock must cover, besides being
 * near the cap, for that resource to stop steering the attunement.
 */
export const SHAMAN_STEP_STOCK_MULTIPLE = 2;

/**
 * The aether floor a player can leave in the next world, bought with aether
 * crystals on the time travel screen. The floor is never drawn down, but it diffuses over the loop (see
 * `getDiffusedAetherFloor`): pullers draw on the pool plus the diffused floor.
 * Buy `k` (the k-th point of floor) costs `ceil(k / 5)²` crystals, so buys
 * 1-5 cost 1 each, 6-10 cost 4 each, 11-15 cost 9 each and so on. Past buy 35
 * each buy costs a further `1.25^(k - 35)` times that. A floor costs the sum
 * of its buys, rounded up.
 */
export const getAetherFloorCost = (floor: number): number => {
  let total = 0;

  for (let buy = 1; buy <= floor; buy++) {
    total += Math.ceil(buy / 5) ** 2 * (buy > 35 ? 1.25 ** (buy - 35) : 1);
  }

  return Math.ceil(total);
};

/**
 * The aether floor still in the world `gameSeconds` into a loop, for a
 * purchased `floor`. The clock steps once per game hour: `h` is the hour being
 * lived through, so the first second of hour 7 is `h` = 7.
 *
 *  - up to the end of hour 6 (`h` up to 6) the floor holds at `floor`;
 *  - after it, to the end of day 7 (`h` up to 168), it diffuses as
 *    `floor / (1 + 0.0326 × (h - 6))`, about 63% left at 24 h and 16% at 168 h;
 *  - after day 7 it falls in a straight line from the day 7 value to 0 at
 *    hour 336 (day 14), losing the same amount every hour.
 */
export function getDiffusedAetherFloor(floor: number, gameSeconds: number): number {
  if (floor <= 0) {return 0;}

  const hour = Math.ceil(Math.max(0, gameSeconds) / 3600);

  if (hour <= 6) {return floor;}

  if (hour <= 168) {return floor / (1 + 0.0326 * (hour - 6));}

  const daySeven = floor / (1 + 0.0326 * (168 - 6));

  return Math.max(0, daySeven * (336 - hour) / 168);
}

/**
 * Where the floor stands `gameSeconds` into a loop: the purchased floor, what is
 * left of it, the game seconds until it first drops (0 once it has) and until
 * its next hourly step (0 once the floor is gone). `holding` is true through
 * the first 6 hours.
 */
export function getAetherFloorSchedule(floor: number, gameSeconds: number): {
  purchased: number;
  current: number;
  holding: boolean;
  gone: boolean;
  secondsToDiffusion: number;
  secondsToNextStep: number;
} {
  const current = getDiffusedAetherFloor(floor, gameSeconds);
  const hour = Math.ceil(Math.max(0, gameSeconds) / 3600);
  const gone = floor > 0 && current <= 0;
  const holding = floor > 0 && hour <= 6;

  return {
    purchased: floor,
    current,
    holding,
    gone,
    secondsToDiffusion: holding ? 6 * 3600 - gameSeconds : 0,
    secondsToNextStep: gone ? 0 : Math.max(hour, 1) * 3600 - gameSeconds,
  };
}

/** The building categories a shaman boost can never land on. */
type UnboostableCategory = 'Residential Block' | 'Mystic Circle' | 'Storage' | 'Commercial Core';

/** A district the shamans can boost: a building category on the Buildings tab. */
export type BoostableDistrict = Exclude<BuildingCategory, UnboostableCategory>;

const UNBOOSTABLE_CATEGORIES: readonly BuildingCategory[] = ['Residential Block', 'Mystic Circle', 'Storage', 'Commercial Core'];

/** Every district a boost can land on, in display order. */
export const BOOSTABLE_DISTRICTS: readonly BoostableDistrict[] = BUILDING_CATEGORY_ORDER.filter(
  (category): category is BoostableDistrict => !UNBOOSTABLE_CATEGORIES.includes(category),
);

export const isBoostableDistrict = (value: unknown): value is BoostableDistrict =>
  (BOOSTABLE_DISTRICTS as readonly unknown[]).includes(value);

/**
 * The district a stored value names. Saves that name a district by the
 * building category it replaced load into its successor.
 */
export function parseBoostableDistrict(value: unknown): BoostableDistrict | undefined {
  if (value === 'Factory District') {return 'Metalworks';}

  if (value === 'Outskirts') {return 'Mines';}

  return isBoostableDistrict(value) ? value : undefined;
}

/** The boostable district of a building, or undefined when its category can never be boosted. */
export function getBuildingDistrict(buildingId: string): BoostableDistrict | undefined {
  const category = getBuildingType(buildingId)?.category;

  return isBoostableDistrict(category) ? category : undefined;
}

/** The district the shamans boost when no monument is being built, by default. */
export const DEFAULT_FALLBACK_DISTRICT: BoostableDistrict = 'Metalworks';

/**
 * How the shamans pick the monument whose bill steers the boost.
 *
 *  - `monuments`: every monument being built (`all`), or the cheapest or the
 *    most expensive one by the value of its bill (`cheapest`, `priciest`).
 *  - `basis`: the bill is read whole (`total`) or as what is still unpaid
 *    (`remaining`).
 */
export interface ShamanAttunementMode {
  id: string;
  label: string;
  monuments: 'all' | 'cheapest' | 'priciest';
  basis: 'total' | 'remaining';
}

export const SHAMAN_ATTUNEMENT_MODES = [
  { id: 'all_remaining', label: 'Follow all monuments being built (remaining cost)', monuments: 'all', basis: 'remaining' },
  { id: 'cheapest_total', label: 'Follow the cheapest monument (total cost)', monuments: 'cheapest', basis: 'total' },
  { id: 'cheapest_remaining', label: 'Follow the cheapest monument (remaining cost)', monuments: 'cheapest', basis: 'remaining' },
  { id: 'priciest_total', label: 'Follow the most expensive monument (total cost)', monuments: 'priciest', basis: 'total' },
  { id: 'priciest_remaining', label: 'Follow the most expensive monument (remaining cost)', monuments: 'priciest', basis: 'remaining' },
] as const satisfies readonly ShamanAttunementMode[];

export type ShamanAttunementModeId = typeof SHAMAN_ATTUNEMENT_MODES[number]['id'];

export const DEFAULT_ATTUNEMENT_MODE: ShamanAttunementModeId = 'all_remaining';

export const isAttunementMode = (value: unknown): value is ShamanAttunementModeId =>
  SHAMAN_ATTUNEMENT_MODES.some((mode) => mode.id === value);

export const getAttunementMode = (id: string): ShamanAttunementMode =>
  SHAMAN_ATTUNEMENT_MODES.find((mode) => mode.id === id) ?? SHAMAN_ATTUNEMENT_MODES[0];

/** The player's shaman settings, stored on the world. */
export interface ShamanAttunement {
  mode: ShamanAttunementModeId;
  /** The district boosted while no monument is being built. */
  fallbackDistrict: BoostableDistrict;
  /**
   * The fallback district to start the next loop with. When set, a new loop
   * resets `fallbackDistrict` to this value, so a mid-loop switch (e.g. to
   * Steamworks) does not carry into the next run. `undefined` keeps the live
   * `fallbackDistrict`, the prior behavior.
   */
  nextLoopFallbackDistrict?: BoostableDistrict | undefined;
}

export const defaultShamanAttunement = (): ShamanAttunement => ({
  mode: DEFAULT_ATTUNEMENT_MODE,
  fallbackDistrict: DEFAULT_FALLBACK_DISTRICT,
});

/**
 * The boostable district of every job: the district of the building that
 * houses it. Jobs with no building, or in a district that can't be boosted,
 * have none.
 */
export const JOB_DISTRICT: Readonly<Record<string, BoostableDistrict>> = Object.fromEntries(
  Object.entries(JOBS).flatMap(([jobId, job]) => {
    const district = job.buildingId ? getBuildingDistrict(job.buildingId) : undefined;

    return district ? [[jobId, district]] : [];
  }),
);

/**
 * The districts that produce each resource, derived from the job catalog: a
 * resource maps to the category of every building whose job produces it. Only
 * boostable districts are listed, and a resource no job makes is absent.
 */
export const RESOURCE_DISTRICTS: ReadonlyMap<ResourceEnum, readonly BoostableDistrict[]> = (() => {
  const map = new Map<ResourceEnum, Set<BoostableDistrict>>();

  for (const [jobId, job] of Object.entries(JOBS)) {
    const district = JOB_DISTRICT[jobId];

    if (!district) {continue;}

    for (const key of Object.keys(RESOURCES) as ResourceEnum[]) {
      if ((job.production[key] ?? 0) <= 0) {continue;}

      const districts = map.get(key) ?? new Set<BoostableDistrict>();

      districts.add(district);
      map.set(key, districts);
    }
  }

  return new Map([...map].map(([key, districts]) => [key, [...districts]]));
})();
