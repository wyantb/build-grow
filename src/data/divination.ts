/**
 * Divination: the diviners who draw on the world aether to read the unknown.
 * Ids, costs and thresholds live here; the pull rules are in
 * `systems/manaSystem.ts`. See `game_design/mana.md`.
 */

/** The tech that unlocks the diviner's building and job. Infinite: each level allows one more building. */
export const DIVINER_TECH_ID = 'diviner_dedication';

/** The building a diviner works in. */
export const DIVINER_BUILDING_ID = 'scrying_pavilion';

/** The job of the staffed diviners. */
export const DIVINER_JOB_ID = 'diviner';

/** The equipment a world must wear before the Diviner Dedication tech shows. */
export const DIVINER_EQUIPMENT_ID = 'proto_diviners_staff';

/** The first level's research cost. */
export const DIVINER_TECH_BASE_COST = 10_000;

/** The first level's scientific influence cost. */
export const DIVINER_TECH_INFLUENCE_COST = 20_000_000;

/** Each further level costs this many times the one before it, in research and in influence. */
export const DIVINER_TECH_COST_MULTIPLIER = 2.5;

/**
 * The share of the pool one neutral diviner pulls each second. Higher than a
 * shaman's (`MANA_PULL_RATE`).
 */
export const DIVINER_PULL_RATE = 0.004;

/**
 * The aether per second each staffed diviner must capture, on average, for
 * the diviners to work. Below it the diviners are starved: they boost nothing
 * and a village that needs a working diviner stays hidden.
 */
export const DIVINER_AETHER_NEED = 0.1;

/** The divination time (seconds of divining) village 5 needs present before it can be found. */
export const VILLAGE_5_DIVINATION_TIME = 300;

/**
 * The two divinations a diviner can be set to. They are techs only the
 * Diviner Dedication tech grants, so the diviner's wrench lists them like any
 * configurable booster's targets.
 */
export const DIVINATION_HEAVENS_TECH_ID = 'divination_heavens';
export const DIVINATION_DEEP_TECH_ID = 'divination_deep';
