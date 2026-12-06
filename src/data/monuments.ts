import type { ResourceOptional } from './resources.js';
import { STORIES } from './story.js';

/** The three accrued influences whose rebirth snapshots are tracked. */
export const INFLUENCE_KEYS = ['cultural_influence', 'production_influence', 'scientific_influence'] as const;
export type InfluenceKey = typeof INFLUENCE_KEYS[number];

/** Rebirths of history kept per influence type, most recent first. */
export const INFLUENCE_HISTORY_DEPTH = 5;

/** Accrual-multiplier log base per monument slot (slot 1 is index 0). */
export const WI_ACCRUAL_LOG_BASES = [10, 10, 10, 10, 10] as const;

/** Production-boost log base per monument slot (slot 1 is index 0). */
export const WI_PRODUCTION_LOG_BASES = [10, 10, 10, 10, 10] as const;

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
   * cost). Later copies multiply it by `getMonumentCostMultiplier`.
   */
  baseCost: ResourceOptional;
  /** Flat storage each finished copy adds, per resource. */
  storageBonus?: ResourceOptional;
  /** Extra job slots each finished copy adds, by job id. */
  jobSlots?: Record<string, number>;
  /**
   * The influence this monument themes: its sink, and the one history it
   * reads. Its effects are universal: they apply to every influence.
   */
  influenceType: InfluenceKey;
  /**
   * The monument's slot (1-5). It picks the log bases: slot N uses
   * `WI_ACCRUAL_LOG_BASES[N-1]` and `WI_PRODUCTION_LOG_BASES[N-1]`. The first
   * finished copy unlocks the accrual multiplier; the second unlocks the
   * production boost (see `getWiSlotEffects`).
   */
  wiSlot: 1 | 2 | 3 | 4 | 5;
  /** Story fired the first time *any* progress is bought, first ever. */
  firstBuildStoryTriggerId?: string;
  /** Story fired the first time a copy completes, first ever. */
  firstCompleteStoryTriggerId?: string;
}

/**
 * Faith Power is granted when a monument type reaches its 1st completed copy
 * and every 5th after it (5th, 10th, 15th, ...). Counted per monument type.
 */
export const monumentGrantsFaith = (completedCopies: number): boolean =>
  completedCopies === 1 || (completedCopies > 0 && completedCopies % 5 === 0);

/**
 * The cost multiplier of the Nth copy (0-based): `fib * 2` with a cheaper
 * first copy, so 1, 4, 6, 10, 16, 26, 42, 68, 110, ...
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
      research: 1250,
      wood: 1250,
      stone: 1250,
      food: 1250,
      copper: 1250,
      tin: 1250,
      iron_ore: 1250,
      lime: 1250,
      sand: 1250,
    },
    jobSlots: { bronze_caster: 2, iron_caster: 2 },
    influenceType: 'production_influence',
    wiSlot: 1,
    firstBuildStoryTriggerId: STORIES.monumentFirstProgress.id,
    firstCompleteStoryTriggerId: STORIES.monumentFirstComplete.id,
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
  monuments: Record<string, { completed: number; progress: number; building: boolean; lastStepTime?: number | undefined }>,
): void {
  for (const type of MONUMENTS) {
    monuments[type.id] ??= { completed: 0, progress: 0, building: false };
  }
}
