/**
 * Technologies the player can research.
 *
 * Each technology has a research cost and optional prerequisites.
 * Buildings declare which technologies they require via `requiresTechs`,
 * so a technology never needs to know about buildings.
 *
 * Every technology also carries a `period` tag naming the historical era
 * it belongs to. The tags are time-ordered by `TECH_PERIODS` and a tech's
 * period is never earlier than any of its prereqs', so a period is a
 * chapter of the game: the pacing model in `game_design/progression-timing.md`
 * measures how long each chapter takes, and the research panel groups its
 * buttons under period headers.
 */

/**
 * The historical periods a technology can belong to, in the order the
 * player meets them.
 *
 * A period with no techs yet (iron) still has its slot, so new content
 * just fills it in — no new ordering work when the era lands.
 */
export const TECH_PERIODS = {
  neolithic: { name: 'Neolithic', order: 0 },
  bronze: { name: 'Bronze Age', order: 1 },
  late_bronze: { name: 'Late Bronze Age', order: 2 },
  iron: { name: 'Iron Age', order: 3 },
} as const;

export type PeriodId = keyof typeof TECH_PERIODS;

export const TECHNOLOGIES = {
  clay_making: {
    id: 'clay_making',
    name: 'Clay Making',
    description: 'We have learned to shape clay into useful objects.',
    researchCost: 40,
    prereqs: [] as string[],
    period: 'neolithic',
  },
  grain_silo: {
    id: 'grain_silo',
    name: 'Grain Silo',
    description: 'Store food for your people.',
    researchCost: 80,
    prereqs: ['clay_making'],
    period: 'neolithic',
  },
  hierarchy: {
    id: 'hierarchy',
    name: 'Hierarchy',
    description: 'The chief helps keep us organized and harnesses ideas for the greater good.',
    researchCost: 50,
    prereqs: [],
    period: 'neolithic',
  },
  paper_making: {
    id: 'paper_making',
    name: 'Paper Making',
    description: 'Press wood pulp into sheets for writing and record-keeping.',
    researchCost: 95,
    prereqs: [],
    period: 'neolithic',
  },
  mining: {
    id: 'mining',
    name: 'Mining',
    description: 'Dig deeper into the earth to find valuable ores.',
    researchCost: 250,
    prereqs: [],
    period: 'bronze',
  },
  writing: {
    id: 'writing',
    name: 'Writing',
    description: 'Record knowledge on paper. Librarians further multiply research output.',
    researchCost: 150,
    prereqs: ['paper_making'],
    period: 'bronze',
  },
  farm_houses: {
    id: 'farm_houses',
    name: 'Farm Houses',
    description: 'Adds housing to every farm. Learn the joys of a short commute by living at work!',
    researchCost: 350,
    prereqs: [],
    period: 'neolithic',
  },
  bronze_alloy: {
    id: 'bronze_alloy',
    name: 'Bronze Alloy',
    description: 'Combine copper and tin to create a stronger metal.',
    researchCost: 280,
    prereqs: ['mining', 'clay_making'],
    period: 'bronze',
  },
  bronze_reinforcement: {
    id: 'bronze_reinforcement',
    name: 'Bronze Reinforcement',
    description: 'Line sheds with bronze banding. Every shed — those already built and those to come — gains storage for copper, tin, paper and bronze, and holds more wood, stone and clay. New sheds cost bronze to build.',
    researchCost: 128,
    prereqs: ['bronze_alloy'],
    period: 'bronze',
  },
  bronze_hoe: {
    id: 'bronze_hoe',
    name: 'Bronze Hoe',
    description: 'Bronze-tipped hoes make farming more productive. Requires a bronzesmith.',
    researchCost: 450,
    prereqs: ['writing', 'bronze_alloy'],
    period: 'bronze',
  },
  bronze_axe: {
    id: 'bronze_axe',
    name: 'Bronze Axe',
    description: 'Bronze axes fell trees faster. Requires a bronzesmith.',
    researchCost: 500,
    prereqs: ['writing', 'bronze_alloy'],
    period: 'bronze',
  },
  bronze_chisel: {
    id: 'bronze_chisel',
    name: 'Bronze Chisel',
    description: 'Bronze chisels carve stone with ease. Requires a bronzesmith.',
    researchCost: 550,
    prereqs: ['writing', 'bronze_alloy'],
    period: 'bronze',
  },
  bronze_pick: {
    id: 'bronze_pick',
    name: 'Bronze Pick',
    description: 'Bronze picks mine copper and tin more efficiently. Requires a bronzesmith.',
    researchCost: 600,
    prereqs: ['writing', 'bronze_alloy'],
    period: 'bronze',
  },
  exploration: {
    id: 'exploration',
    name: 'Exploration',
    description: 'There may be peoples, or rich resourceful areas, on this planet. Surely, we can find them with some effort.',
    researchCost: 650,
    prereqs: ['hierarchy', 'mining'],
    period: 'late_bronze',
  },
  bronze_machete: {
    id: 'bronze_machete',
    name: 'Bronze Machete',
    description: 'Our explorers will need tools to function effectively.',
    researchCost: 750,
    prereqs: ['exploration'],
    period: 'late_bronze',
  },
  trading: {
    id: 'trading',
    name: 'Trading',
    description: 'Open formal trade with outsider villages. Markets and caravanserais may be built once a village is friendly.',
    researchCost: 845,
    prereqs: ['exploration'],
    period: 'late_bronze',
  },
  drama: {
    id: 'drama',
    name: 'Drama',
    description: 'Stage written works for the people. Playwrights produce plays, the foundation of cultural influence.',
    researchCost: 700,
    prereqs: ['writing'],
    period: 'late_bronze',
  },
  iron_mining: {
    id: 'iron_mining',
    name: 'Iron Mining',
    description: 'Sink deeper shafts to reach iron ore, far below the copper and tin deposits.',
    researchCost: 1000,
    prereqs: ['mining', 'bronze_pick'],
    period: 'iron',
  },
  iron_smelting: {
    id: 'iron_smelting',
    name: 'Iron Smelting',
    description: 'Smelt iron ore in fierce heat to produce workable iron — a tougher metal than bronze.',
    researchCost: 1200,
    prereqs: ['iron_mining', 'bronze_alloy'],
    period: 'iron',
  },
  iron_reinforcement: {
    id: 'iron_reinforcement',
    name: 'Iron Reinforcement',
    description: 'Fit sheds with iron frames. Every shed gains storage for iron ore and iron, and holds still more wood and stone. New sheds cost iron to build.',
    researchCost: 128,
    prereqs: ['iron_smelting'],
    period: 'iron',
  },
  iron_hoe: {
    id: 'iron_hoe',
    name: 'Iron Hoe',
    description: 'Iron-tipped hoes till the soil faster than bronze. Requires a blacksmith.',
    researchCost: 1000,
    prereqs: ['iron_smelting', 'writing'],
    period: 'iron',
  },
  iron_axe: {
    id: 'iron_axe',
    name: 'Iron Axe',
    description: 'Iron axes fell trees faster than bronze. Requires a blacksmith.',
    researchCost: 1100,
    prereqs: ['iron_smelting', 'writing'],
    period: 'iron',
  },
  iron_chisel: {
    id: 'iron_chisel',
    name: 'Iron Chisel',
    description: 'Iron chisels carve stone faster than bronze. Requires a blacksmith.',
    researchCost: 1200,
    prereqs: ['iron_smelting', 'writing'],
    period: 'iron',
  },
  iron_pick: {
    id: 'iron_pick',
    name: 'Iron Pick',
    description: 'Iron picks mine copper, tin, and iron more efficiently. Requires a blacksmith.',
    researchCost: 1300,
    prereqs: ['iron_smelting', 'writing'],
    period: 'iron',
  },
  iron_machete: {
    id: 'iron_machete',
    name: 'Iron Machete',
    description: 'Iron machetes equip explorers as well as bronze, and a blacksmith at work can satisfy the explorer gate. Requires a blacksmith.',
    researchCost: 1450,
    prereqs: ['iron_smelting', 'exploration'],
    period: 'iron',
  },
  iron_kiln: {
    id: 'iron_kiln',
    name: 'Iron Kiln',
    description: 'Iron-reinforced kilns fire clay faster and hotter. Requires a blacksmith.',
    researchCost: 1100,
    prereqs: ['iron_smelting', 'clay_making'],
    period: 'iron',
  },
  iron_press: {
    id: 'iron_press',
    name: 'Iron Press',
    description: 'Iron-geared presses squeeze wood pulp into paper more efficiently. Requires a blacksmith.',
    researchCost: 1150,
    prereqs: ['iron_smelting', 'paper_making'],
    period: 'iron',
  },
  philosophy: {
    id: 'philosophy',
    name: 'Philosophy',
    description: 'Lovers of wisdom gather to debate, and in the process gain true knowledge.',
    researchCost: 1000,
    prereqs: ['writing', 'drama'],
    period: 'iron',
  },
} as const;

export type TechnologyId = keyof typeof TECHNOLOGIES;
export type TechnologyEntry = (typeof TECHNOLOGIES)[TechnologyId];

const technologyEntries = Object.values(TECHNOLOGIES) as TechnologyEntry[];
const technologiesById = new Map(technologyEntries.map((t) => [t.id, t]));

export const getTechnology = (id: TechnologyId | string): TechnologyEntry | undefined => technologiesById.get(id as TechnologyId);
