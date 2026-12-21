import { EMPTY_RESOURCE_BASE } from './resources.js';
import type { Resource } from './resources.js';
import type { BuildingId } from './buildings.js';

/**
 * The base values for a new world.
 *
 * A world's state starts as a copy of these values; mechanics that change
 * them (a city center upgrade, spending resources) edit the state, so these
 * are the base values and not the live ones.
 */
export const STARTING_WORLD: {
  /** Resources on hand. */
  resources: Resource;
  /** Humans in the starting roster, and in the rebirth pool. */
  population: number;
  /** Buildings buildable from the start. */
  unlockedBuildings: BuildingId[];
  /**
   * The city center is a virtual building that is always present.
   */
  cityCenter: { housing: number; storage: Resource };
} = {
  resources: { ...EMPTY_RESOURCE_BASE, wood: 250, stone: 250, food: 500 },
  population: 5,
  unlockedBuildings: ['hut', 'lumberjack', 'quarry', 'farm', 'shed'],
  cityCenter: {
    /** How many people the city center houses. */
    housing: 5,
    /** Base storage capacity for every capped resource. */
    storage: {
      ...EMPTY_RESOURCE_BASE,
      wood: 750,
      stone: 750,
      food: 500,
      research: 200,
      clay: 250,
      copper: 400,
      tin: 350,
      bronze: 150,
      iron_ore: 400,
      iron: 150,
      coal: 150,
      steel: 150,
      zinc: 200,
      brass: 100,
      steam_parts: 100,
      lime: 350,
      sand: 350,
      concrete: 150,
      glass: 120,
      paper: 200,
      plays: 100,
      discourse: 100,
      manuscript: 80,
      coffee: 100,
      oil: 500,
      infused_oil: 500,
      infused_steel: 150,
      painting: 10,
      sculpture: 10,
      curios: 10,
    },
  },
};
