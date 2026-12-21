import { EMPTY_RESOURCE_BASE } from './resources.js';
import type { Resource } from './resources.js';

/**
 * The city center's capacities when a world starts.
 *
 * The city center is a virtual building that is always present. A world's
 * `cityCenter` state starts as a copy of these values, and mechanics that
 * improve the city center bump the state's numbers directly, so these are the
 * base values and not the live ones.
 */
export const CITY_CENTER: { housing: number; storage: Resource } = {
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
    infused_oil: 50,
    infused_steel: 150,
    painting: 10,
    sculpture: 10,
    curios: 10,
  },
};
