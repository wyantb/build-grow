import type { ResourceOptional } from './resources.js';
import { STORIES } from './story.js';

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
   * Which prior-birth World Influence boost this monument unlocks: 1 gates
   * the WI(1) production boost, 2 the WI(2) one. Each finished copy adds one
   * more of the boost's bonus (see `getProductionBoostState`).
   */
  wiBoostSlot?: 1 | 2;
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
    description: 'A vast temple to metal and the hands that shape it. Each finished copy deepens the production boost your past lives earned, adds research and raw-material storage, and houses more casters.',
    requiresTechs: ['monuments'],
    // TODO update for new numbers
    // Sized from ~25 minutes of net income in a stronger/more dedicated save
    // than brianNearMonu1's predecessor (concrete ~1.8/s, iron ~1.2/s, glass ~1.1/s,
    // production influence ~21/s there).
    baseCost: {
      concrete: 4000,
      iron: 3000,
      // TODO add bronze
      glass: 2000,
      production_influence: 35000,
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
    wiBoostSlot: 1,
    firstBuildStoryTriggerId: STORIES.monumentFirstProgress.id,
    firstCompleteStoryTriggerId: STORIES.monumentFirstComplete.id,
  },
];

const monumentsById = new Map(MONUMENTS.map((m) => [m.id, m]));

export const getMonumentType = (id: string): MonumentType | undefined => monumentsById.get(id);
