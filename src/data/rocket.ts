import type { ResourceOptional } from './resources.js';
import { SKILLS } from './skills.js';
import { STORIES } from './story.js';

/**
 * One stage of the rocket: a build in the City Center, bought 1% at a time
 * (`MONUMENT_STEPS` steps) from a bill of resources only. A stage stays locked
 * until the stage before it is finished. See `game_design/rocket.md`.
 */
export interface RocketStage {
  id: string;
  name: string;
  description: string;
  /** The whole stage's bill; one step costs `1 / MONUMENT_STEPS` of it. */
  cost: ResourceOptional;
}

/**
 * The rocket project: five stages in build order, then a launch that spends
 * `launchCost`. The project shows in the City Center once `requiresTechs` are
 * researched.
 */
export const ROCKET = {
  // brian loop6 test benchmark:
  //   ~3 hr 11min
  // counterfactual, w/o diffused aether, aether siphons, or lattice tuner:
  //   ~14.5 hr
  id: 'rocket',
  name: 'Rocket',
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  description: 'A rocket large enough to carry a life off the world, built a stage at a time with no computers to guide it. Each stage must be finished before the next can start.',
  requiresTechs: ['rocketry'],
  /** Held in stock and spent on launch; it takes a row of Oil Tanks to store it. */
  launchCost: { infused_oil: 10_000 } as ResourceOptional,
  launchStoryTriggerId: STORIES.rocketLaunch.id,
  /** The skill the launch grants. */
  launchSkillId: SKILLS.quest_for_power.id,
  stages: [
    {
      id: 'engine',
      name: 'Engine',
      // TODO BRIAN: Claude-written copy, needs a flavor pass.
      description: 'A steam-aether engine, the hardest part of the whole machine. Your people have to learn it as well as build it.',
      cost: {
        steam_parts: 9000,
        infused_steel: 1450,
        infused_oil: 2750,
        research: 2_500_000,
        brass: 2500,
        bronze: 2000,
        steel: 2000,
      },
    },
    {
      id: 'chassis',
      name: 'Chassis',
      // TODO BRIAN: Claude-written copy, needs a flavor pass.
      description: 'The body that holds the engine: mostly metal, with infused steel in the parts that bear the strain.',
      cost: {
        steam_parts: 4800,
        infused_steel: 330,
        research: 300_000,
        steel: 3500,
        iron: 3000,
        brass: 800,
        glass: 600,
      },
    },
    {
      id: 'cockpit',
      name: 'Cockpit',
      // TODO BRIAN: Claude-written copy, needs a flavor pass.
      description: 'A sealed cabin with a seat, a window and food for the journey.',
      cost: {
        steam_parts: 2400,
        infused_steel: 270,
        research: 600_000,
        wood: 3000,
        food: 2000,
        glass: 1000,
        brass: 400,
      },
    },
    {
      id: 'landing_pad',
      name: 'Landing Pad',
      // TODO BRIAN: Claude-written copy, needs a flavor pass.
      description: 'A flat, hard place to stand the rocket on, and to land it on again.',
      cost: {
        steam_parts: 1260,
        research: 300_000,
        concrete: 6000,
        iron: 1200,
      },
    },
    {
      id: 'fuel_tank',
      name: 'Fuel Tank',
      // TODO BRIAN: Claude-written copy, needs a flavor pass.
      description: 'A tank of infused steel built to hold the fuel, with valves and fittings of other metals.',
      cost: {
        steam_parts: 4300,
        infused_steel: 1350,
        infused_oil: 500,
        research: 800_000,
        steel: 2000,
        brass: 500,
        bronze: 800,
      },
    },
  ] as RocketStage[],
};

const stagesById = new Map(ROCKET.stages.map((stage) => [stage.id, stage]));

export const getRocketStage = (id: string): RocketStage | undefined => stagesById.get(id);

/**
 * Give every stage an entry in a world's rocket progress. The UI reads
 * `state.rocket.stages[id]` by key, and a Solid store does not notify a reader
 * of a key that did not exist when it was read.
 */
export function ensureRocketEntries(rocket: { stages: Record<string, { progress: number }> }): void {
  for (const stage of ROCKET.stages) {
    rocket.stages[stage.id] ??= { progress: 0 };
  }
}

/** A world's rocket progress at the start: every stage unbuilt, switched off, not launched. */
export const createInitialRocket = (): { stages: Record<string, { progress: number }>; building: boolean; launched: boolean } => {
  const rocket = { stages: {}, building: false, launched: false };
  ensureRocketEntries(rocket);

  return rocket;
};

/** A copy of a world's rocket progress, so saves and mirrors share no nested objects with the engine. */
export const copyRocket = <T extends { building: boolean; launched: boolean; stages: Record<string, { progress: number }> }>(rocket: T): T => ({
  ...rocket,
  stages: Object.fromEntries(Object.entries(rocket.stages).map(([id, stage]) => [id, { ...stage }])),
});
