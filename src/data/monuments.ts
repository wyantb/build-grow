import type { ResourceOptional } from './resources.js';
import { STORIES } from './story.js';

/** The accrued influences whose rebirth snapshots are tracked. */
export const INFLUENCE_KEYS = ['cultural_influence', 'production_influence', 'scientific_influence', 'aetheric_influence'] as const;
export type InfluenceKey = typeof INFLUENCE_KEYS[number];

/** Rebirths of history kept per influence type, most recent first. */
export const INFLUENCE_HISTORY_DEPTH = 10;

/**
 * The accrual multiplier each friendly village after the first grants, on all
 * new influence (compounding: two such villages give x6.25).
 */
export const VILLAGE_INFLUENCE_MULTIPLIER = 2.5;

/** Friendly villages that grant no village influence multiplier (the first). */
export const VILLAGE_INFLUENCE_FREE_VILLAGES = 1;

/**
 * The village part of the influence accrual multiplier for a friendly-village
 * count: x2.5 per friendly village after the first, compounding.
 */
export const getVillageInfluenceMultiplier = (friendlyVillages: number): number =>
  VILLAGE_INFLUENCE_MULTIPLIER ** Math.max(0, friendlyVillages - VILLAGE_INFLUENCE_FREE_VILLAGES);

/** Log base of the accrual multiplier (the first finished copy). */
export const WI_ACCRUAL_LOG_BASE = 10;

/** Log base of the temple boost (unlocked by the first finished copy and the first level of the monument's Devotion buy). */
export const WI_TEMPLE_BOOST_LOG_BASE = 10;

/** A temple boost slot multiplies one job's production by `1 + log(WI) / WI_TEMPLE_BOOST_DIVISOR` (x1.19 at WI 60k). */
export const WI_TEMPLE_BOOST_DIVISOR = 25;

/**
 * Finished copies of a monument type before its cap bonus can unlock. The cap
 * bonus also needs `WI_CAP_BONUS_DEVOTION_LEVEL` levels of the monument's
 * Devotion Faith buy.
 */
export const WI_CAP_BONUS_UNLOCK_COPIES = 3;

/** Devotion level the cap bonus needs. */
export const WI_CAP_BONUS_DEVOTION_LEVEL = 2;

/**
 * Once a monument's Devotion reaches this level, every finished copy is a
 * temple boost slot: the player assigns it to one job, whose production it
 * multiplies.
 */
export const WI_TEMPLE_BOOST_DEVOTION_LEVEL = 1;

/**
 * Monuments: huge, slowly built structures that live in the City Center.
 *
 * Each copy is built 1% at a time. While a monument's build is toggled on,
 * every tick that the stock covers one 1% step (resources and the monument's
 * influence sink alike) the step is bought. A finished copy grants its
 * bonuses; progress on an unfinished copy grants nothing.
 * See `game_design/monuments.md`.
 */
export interface MonumentType {
  id: string;
  name: string;
  description: string;
  /** Techs that must be researched before the monument can be built. */
  requiresTechs: string[];
  /**
   * The bill for the *first* copy, in resources plus the monument's own
   * influence sink (a World Influence component, deducted like any other
   * cost). Later copies multiply the resources by `getMonumentCostMultiplier`
   * and the influence sink by `getMonumentInfluenceCostMultiplier`.
   */
  baseCost: ResourceOptional;
  /** Flat storage each finished copy adds, per resource. */
  storageBonus?: ResourceOptional;
  /** Extra job slots each finished copy adds, by job id. */
  jobSlots?: Record<string, number>;
  /**
   * The influence this monument themes: its sink, and the one history it
   * reads. The first finished copy unlocks the accrual multiplier (universal).
   * With Devotion level 1, every finished copy is a temple boost slot that
   * multiplies one job the player picks. The third copy, with Devotion level
   * 2, unlocks the cap bonus (influence of its own type only). See
   * `getWiSlotEffects`.
   */
  influenceType: InfluenceKey;
  /**
   * Which loop back this monument reads its influence history from: 1 is
   * WI(1), the latest loop; 2 is WI(2), the loop before it; and so on, up to
   * `INFLUENCE_HISTORY_DEPTH`. With no snapshot that far back it reads 0.
   */
  historyLookback: number;
  /**
   * The monument's own Devotion Faith buy, which gates its temple boost
   * slots and cap bonus. `costs[n]` is the Faith Power price of level n + 1, so the
   * array's length is the top level. Absent: the monument has no Devotion.
   */
  devotion?: { name: string; costs: readonly number[] };
  /** A skill the avatar earns when the first copy of this monument finishes. */
  grantsSkill?: string;
  /** Story fired the first time *any* progress is bought, first ever. */
  firstBuildStoryTriggerId?: string;
  /** Story fired the first time a copy completes, first ever. */
  firstCompleteStoryTriggerId?: string;
}

/**
 * Faith Power is granted when a monument type reaches its 1st and 2nd
 * completed copies and at every even copy after them. Counted per monument
 * type.
 */
export const monumentGrantsFaith = (completedCopies: number): boolean =>
  completedCopies === 1 || (completedCopies > 0 && completedCopies % 2 === 0);

/** The copy count of a monument type at which it next grants Faith Power, after `completedCopies` are finished. */
export const getNextFaithCopy = (completedCopies: number): number => {
  let copy = Math.max(0, completedCopies) + 1;
  while (!monumentGrantsFaith(copy)) {copy += 1;}

  return copy;
};

/**
 * The material cost multiplier of the Nth copy (0-based): `fib * 2` with a
 * cheaper first copy, so 1, 4, 6, 10, 16, 26, 42, 68, 110, ...
 * The influence sink scales by `getMonumentInfluenceCostMultiplier` instead.
 */
export const getMonumentCostMultiplier = (copyIndex: number): number => {
  if (copyIndex <= 0) {return 1;}
  let a = 1;
  let b = 1;
  // fib(1) = fib(2) = 1; copy 1 is 2 * fib(3).
  for (let i = 3; i <= copyIndex + 2; i++) {
    [a, b] = [b, a + b];
  }

  return 2 * b;
};

/** Each further copy's influence sink is this many times the last one's */
export const MONUMENT_INFLUENCE_COPY_MULTIPLIER = 50;

/** The influence sink's cost multiplier for the Nth copy (0-based): `XXX^N`. */
export const getMonumentInfluenceCostMultiplier = (copyIndex: number): number =>
  MONUMENT_INFLUENCE_COPY_MULTIPLIER ** Math.max(0, copyIndex);

/** Housing each finished copy of any monument adds to the population cap. */
export const MONUMENT_HOUSING = 5;

/** A copy is built in this many equal steps. */
export const MONUMENT_STEPS = 100;

export const MONUMENTS: MonumentType[] = [
  {
    id: 'temple_of_the_grand_forge',
    name: 'Temple of the Grand Forge',
    description: 'Dedicated to the material good in all its forms; to mastery over nature. Each finished temple unlocks and scales additional productive benefits for your people, who rededicate their faith to you. You find it has a greater inspiring effect than you\'d expect.',
    requiresTechs: ['monuments'],
    // Sized from ~25 minutes of net income in a birth1 save played out until most
    // resources were capped (concrete ~3.6/s, iron ~3.2/s, bronze ~3.2/s,
    // glass ~1.1/s).
    baseCost: {
      concrete: 4100,
      iron: 4800,
      bronze: 4800,
      glass: 1600,
      production_influence: 75000,
    },
    storageBonus: {
      research: 2500,
      wood: 1250,
      stone: 1250,
      food: 1250,
      copper: 1250,
      tin: 1250,
      iron_ore: 1250,
      coal: 1250,
      lime: 1250,
      sand: 1250,
      zinc: 1250,
    },
    jobSlots: { bronze_caster: 2, iron_caster: 2 },
    influenceType: 'production_influence',
    historyLookback: 1,
    devotion: { name: 'Forge Devotion', costs: [5, 10] },
    grantsSkill: 'inspiring_faith',
    firstBuildStoryTriggerId: STORIES.monumentFirstProgress.id,
    firstCompleteStoryTriggerId: STORIES.monumentFirstComplete.id,
  },
  {
    id: 'monument_of_the_unknown',
    name: 'Temple of the Unknown',
    description: 'Dedicated to the investigation of the unknown, the curious, the unexpected. Inspires your people to yet again redouble their efforts towards all your works.',
    requiresTechs: ['research_lab'],
    // Sized from ~20 minutes of net income in the brian2VictorianDone debug
    // state (clay ~44.9/s, concrete ~8.9/s, glass ~2.5/s, research ~393/s),
    // with manuscript at an assumed 4.52/s and a scientific influence sink
    // set a little above the Forge's.
    baseCost: {
      clay: 54000,
      concrete: 10700,
      glass: 2900,
      research: 400000,
      manuscript: 5000,
      scientific_influence: 1_000_000,
    },
    storageBonus: {
      research: 6000,
      glass: 500,
      discourse: 1000,
      manuscript: 350,
      steel: 150,
    },
    jobSlots: { philosopher: 1, research_assistant: 1, librarian: 1 },
    influenceType: 'scientific_influence',
    historyLookback: 2,
    devotion: { name: 'Scientific Devotion', costs: [10, 15] },
  },
  {
    id: 'temple_of_the_muse',
    name: 'Temple of the Muse',
    description: 'Dedicated to every art your people have learned: the stage, the canvas, the chisel and the workshop. Inspires them to further exploration of art and beauty writ large.',
    requiresTechs: ['artisans'],
    // The non-influence lines are sized from about 20 minutes of net income
    // (concrete 9.78/s, glass 2.19/s, plays 19.9/s, painting 3.48/s,
    // sculpture 3.47/s, curios 2.23/s), with a cultural influence sink a
    // little above the Unknown's. A 1% step of every capped line fits its
    // storage.
    baseCost: {
      plays: 23500,
      painting: 4000,
      sculpture: 4000,
      concrete: 12500,
      glass: 3250,
      curios: 2500,
      cultural_influence: 10_000_000,
    },
    storageBonus: {
      plays: 500,
      painting: 150,
      sculpture: 150,
      curios: 150,
    },
    jobSlots: { artist: 1, sculptor: 1, artisan: 1 },
    influenceType: 'cultural_influence',
    historyLookback: 3,
    devotion: { name: 'Muse Devotion', costs: [15, 20] },
  },
];

const monumentsById = new Map(MONUMENTS.map((m) => [m.id, m]));

export const getMonumentType = (id: string): MonumentType | undefined => monumentsById.get(id);

/**
 * Give every catalog monument an entry in a world's progress record. The UI
 * reads `state.monuments[id]` by key, and a Solid store does not notify a
 * reader of a key that did not exist when it was read, so each entry must be
 * present from the first mirror on.
 */
export function ensureMonumentEntries(
  monuments: Record<string, { completed: number; progress: number; building: boolean; target?: number | undefined; lastStepTime?: number | undefined }>,
): void {
  for (const type of MONUMENTS) {
    monuments[type.id] ??= { completed: 0, progress: 0, building: false };
  }
}
