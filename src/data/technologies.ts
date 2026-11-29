/**
 * Technologies the player can research.
 *
 * Each technology has a research cost and optional prerequisites.
 * Buildings declare which technologies they require via `requiresTechs`,
 * so a technology never needs to know about buildings.
 */

export const TECHNOLOGIES = {
  clay_making: {
    id: 'clay_making',
    name: 'Clay Making',
    description: 'We have learned to shape clay into useful objects.',
    researchCost: 40,
    prereqs: [] as string[],
  },
  grain_silo: {
    id: 'grain_silo',
    name: 'Grain Silo',
    description: 'Store food for your people.',
    researchCost: 80,
    prereqs: ['clay_making'],
  },
  hierarchy: {
    id: 'hierarchy',
    name: 'Hierarchy',
    description: 'The chief helps keep us organized and harnesses ideas for the greater good.',
    researchCost: 50,
    prereqs: [],
  },
  paper_making: {
    id: 'paper_making',
    name: 'Paper Making',
    description: 'Press wood pulp into sheets for writing and record-keeping.',
    researchCost: 95,
    prereqs: [],
  },
  mining: {
    id: 'mining',
    name: 'Mining',
    description: 'Dig deeper into the earth to find valuable ores.',
    researchCost: 250,
    prereqs: [],
  },
  writing: {
    id: 'writing',
    name: 'Writing',
    description: 'Record knowledge on paper. Librarians further multiply research output.',
    researchCost: 150,
    prereqs: ['paper_making'],
  },
  farm_houses: {
    id: 'farm_houses',
    name: 'Farm Houses',
    description: 'Adds housing to every farm. Learn the joys of a short commute by living at work!',
    researchCost: 350,
    prereqs: [],
  },
  bronze_alloy: {
    id: 'bronze_alloy',
    name: 'Bronze Alloy',
    description: 'Combine copper and tin to create a stronger metal.',
    researchCost: 280,
    prereqs: ['mining', 'clay_making'],
  },
  bronze_hoe: {
    id: 'bronze_hoe',
    name: 'Bronze Hoe',
    description: 'Bronze-tipped hoes make farming more productive. Requires a brazier.',
    researchCost: 450,
    prereqs: ['writing', 'bronze_alloy'],
  },
  bronze_axe: {
    id: 'bronze_axe',
    name: 'Bronze Axe',
    description: 'Bronze axes fell trees faster. Requires a brazier.',
    researchCost: 500,
    prereqs: ['writing', 'bronze_alloy'],
  },
  bronze_chisel: {
    id: 'bronze_chisel',
    name: 'Bronze Chisel',
    description: 'Bronze chisels carve stone with ease. Requires a brazier.',
    researchCost: 550,
    prereqs: ['writing', 'bronze_alloy'],
  },
  bronze_pick: {
    id: 'bronze_pick',
    name: 'Bronze Pick',
    description: 'Bronze picks mine copper and tin more efficiently. Requires a brazier.',
    researchCost: 600,
    prereqs: ['writing', 'bronze_alloy'],
  },
  exploration: {
    id: 'exploration',
    name: 'Exploration',
    description: 'There may be peoples, or rich resourceful areas, on this planet. Surely, we can find them with some effort.',
    researchCost: 650,
    prereqs: ['hierarchy', 'mining'],
  },
  bronze_machete: {
    id: 'bronze_machete',
    name: 'Bronze Machete',
    description: 'Our explorers will need tools to function effectively.',
    researchCost: 750,
    prereqs: ['exploration'],
  },
  trading: {
    id: 'trading',
    name: 'Trading',
    description: 'Open formal trade with outsider villages. Markets and caravanserais may be built once a village is friendly.',
    researchCost: 845,
    prereqs: ['exploration'],
  },
  drama: {
    id: 'drama',
    name: 'Drama',
    description: 'Stage written works for the people. Playwrights produce plays, the foundation of cultural influence.',
    researchCost: 700,
    prereqs: ['writing'],
  },
} as const;

export type TechnologyId = keyof typeof TECHNOLOGIES;
export type TechnologyEntry = (typeof TECHNOLOGIES)[TechnologyId];

const technologyEntries = Object.values(TECHNOLOGIES) as TechnologyEntry[];
const technologiesById = new Map(technologyEntries.map((t) => [t.id, t]));

export const getTechnology = (id: TechnologyId | string): TechnologyEntry | undefined => technologiesById.get(id as TechnologyId);
