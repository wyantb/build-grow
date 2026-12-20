import type { Resource, ResourceOptional } from '../types/worldState.js';
import type { TechnologyId } from './technologies.js';
import { fillResource } from './resources.js';
import { getTechnology } from './technologies.js';
import { BUILDING_FOR_JOB, JOBS_BY_RESOURCE } from './jobs.js';

export type BuildingCategory = 'Residential Block' | 'Commercial Core' | 'Rural Countryside' | 'Mines' | 'Quarries' | 'Metalworks' | 'Steamworks Quarter' | 'Kilns & Masonry' | 'Crafts' | 'Mystic Circle' | 'Cultural District' | 'Research District' | 'Storage';

export interface BuildingType {
  id: string;
  name: string;
  description: string;
  cost: ResourceOptional;
  /** Display category — groups buttons under section headings. */
  category: BuildingCategory;
  /**
   * Technologies that must be researched before this building is visible.
   *
   * Two shapes:
   *  - `TechnologyId[]`: every listed tech must be researched (AND). An
   *    empty array means the building is visible from the start.
   *  - `{ or: TechnologyId[] }`: any one of the listed techs reveals the
   *    building. Use this when several techs are equally valid paths to the
   *    same building (e.g. any bronze-age tool tech reveals the Bronzesmith).
   */
  requiresTechs?: TechnologyId[] | { or: TechnologyId[] };
  /**
   * How much storage this building adds per copy.
   *
   * Keys are resource ids from the RESOURCES catalog; display should read
   * RESOURCES[key].name so new storage types need no UI changes.
   *
   * Absent or zero means the building does not increase storage.
   * The engine sums these across all copies of the building to
   * derive the cap at runtime; the UI reads the same values so
   * tooltips and the city-center panel stay in sync.
   */
  storageBonus?: ResourceOptional;
  /**
   * Tech-gated storage upgrades, applied on top of `storageBonus`.
   *
   * Each entry adds its `bonus` to every copy of the building once
   * `requiresTech` is researched. The engine sums `storageBonus` plus
   * every upgrade whose tech is researched, so existing buildings
   * upgrade instantly when the tech lands — no per-building migration.
   * Used by the shed reinforcement line: bronze reinforcement adds
   * alloy storage, iron reinforcement adds iron storage.
   */
  storageBonusUpgrades?: Array<{ bonus: ResourceOptional; requiresTech: TechnologyId }>;
  /**
   * Tech-gated cost additions, merged into the base `cost` when the
   * matching tech is researched. Each entry's `cost` is added to (not
   * multiplied with) the base cost before the 1.35× per-copy scaling
   * is applied. Used by the shed reinforcement line: once bronze
   * reinforcement is researched, every new shed costs bronze too.
   */
  costUpgrades?: Array<{ cost: ResourceOptional; requiresTech: TechnologyId }>;
  /**
   * How much population housing this building provides per copy from the
   * start. The engine sums these across all copies to derive housing at
   * runtime.
   */
  housingBonus?: number;
  /**
   * Housing each copy provides once `requiresTech` is researched, on top of
   * its base housing (which may be none). Upgrades stack.
   */
  housingBonusUpgrades?: Array<{ housing: number; requiresTech: TechnologyId }>;
  /**
   * Extra job capacity each copy of this building grants on top of the +1
   * it already provides its mapped job.
   *
   * Each entry adds `jobBonus` per copy once `requiresTech` is researched.
   * Mirrors `storageBonusUpgrades`: the engine sums these across every
   * copy at runtime, and researching a tech recalculates capacities
   * immediately. Use this rather than a single-tech gate
   * when more than one tech can raise the same building's job slots.
   */
  jobBonusUpgrades?: Array<{ jobBonus: number; requiresTech: TechnologyId }>;
  /**
   * Job slots each copy of this building grants to jobs other than its own
   * mapped job (job id → slots per copy). The building's own job keeps its
   * `buildingId` link; this only adds capacity elsewhere, so a job can be
   * staffed from a second building without a second home.
   */
  extraJobSlots?: Record<string, number>;
  /**
   * Cost multiplier per existing copy of this building.
   *
   * Absent means the global `COST_SCALE_FACTOR` (1.35) — the rate every
   * building escalates at by default. Override it when a building should
   * escalate faster, e.g. the smith forges whose benefit is front-loaded
   * onto a single worker: a second copy adds nothing but should still be
   * possible, so its cost climbs steeply to discourage building one.
   */
  scaleFactor?: number;
  /**
   * The hard cap on how many copies of this building may exist, before any
   * tech-gated upgrades are applied. Absent means no cap.
   *
   * Used by the shed: only so many can stand before the player must
   * research a reinforcement tech to raise the limit.
   */
  maxBuildings?: number;
  /**
   * Tech-gated raises to `maxBuildings`, applied on top of the base cap.
   *
   * Each entry replaces the cap with its `max` once `requiresTech` is
   * researched, so the engine takes the highest applicable cap. Used by
   * the shed reinforcement line: bronze reinforcement raises the cap to
   * 15, iron reinforcement to 20.
   */
  maxBuildingUpgrades?: Array<{ max: number; requiresTech: TechnologyId }>;
  /**
   * An `infinite` tech whose level is this building's limit: the cap is the
   * larger of `maxBuildings` and the tech's level.
   */
  maxBuildingsFromTechLevel?: TechnologyId;
  /**
   * A building type id: this building may never have more copies than that
   * one. Absent means no such limit.
   */
  maxBuildingsFromBuilding?: string;
}

export const BUILDING_TYPES: BuildingType[] = [
  {
    id: 'hut',
    name: 'Hut',
    description: 'Basic housing for your population; provides additional pop capacity.',
    cost: { wood: 20, stone: 10 },
    costUpgrades: [{ requiresTech: 'urban_rowhomes', cost: { clay: 5 } }],
    housingBonusUpgrades: [{ requiresTech: 'urban_rowhomes', housing: 1 }],
    category: 'Residential Block',
  },
  {
    id: 'shaman_hut',
    name: 'Shaman Hut',
    description: 'A small, functional hut where a shaman sits with the aether. Provides work for a shaman, who draws it from the world pool and empowers those workers in one district.',
    cost: { wood: 10 },
    requiresTechs: ['shamanist_mana_rituals'],
    housingBonus: 1,
    maxBuildings: 1,
    maxBuildingUpgrades: [
      { requiresTech: 'shamanist_expansion_1', max: 2 },
      { requiresTech: 'shamanist_expansion_2', max: 3 },
    ],
    category: 'Residential Block',
  },
  {
    id: 'compactor_hut',
    name: 'Compactor Hut',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A plain hut where a compactor presses influence into something denser. Provides work for a compactor, who builds the compaction project in the City Center.',
    cost: { wood: 10 },
    requiresTechs: ['influence_compaction'],
    housingBonus: 1,
    maxBuildings: 1,
    maxBuildingsFromTechLevel: 'influence_compaction',
    category: 'Mystic Circle',
  },
  {
    id: 'scrying_pavilion',
    name: 'Scrying Pavilion',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A clay-walled pavilion open to the sky, with a glass lens set in the roof. Provides work for a diviner, who draws on the world aether to read the unknown.',
    cost: { wood: 50, stone: 50, clay: 120, glass: 30 },
    requiresTechs: ['diviner_dedication'],
    maxBuildings: 1,
    maxBuildingsFromTechLevel: 'diviner_dedication',
    category: 'Mystic Circle',
  },
  {
    id: 'insula',
    name: 'Insula',
    description: 'A multi-story concrete-and-clay apartment block. Requires concrete to build, and plays to inspire the people. Provides additional pop capacity.',
    cost: { wood: 50, stone: 150, clay: 90, plays: 10, concrete: 20 },
    requiresTechs: ['urbanism'],
    housingBonus: 4,
    category: 'Residential Block',
  },
  {
    id: 'lumberjack',
    name: 'Lumberjack Post',
    description: 'Provides work for lumberjacks; increasing wood production.',
    cost: { wood: 25, stone: 15 },
    category: 'Rural Countryside',
  },
  {
    id: 'quarry',
    name: 'Quarry',
    description: 'Provides work for quarry workers; increasing stone production.',
    cost: { wood: 20, stone: 25 },
    category: 'Quarries',
  },
  {
    id: 'farm',
    name: 'Farm',
    description: 'Provides work for farmers, increasing food production.',
    cost: { wood: 35 },
    category: 'Rural Countryside',
    housingBonusUpgrades: [{ requiresTech: 'farm_houses', housing: 2 }],
    // Farm houses (the same tech that adds farm housing) let a farm support
    // a second farmer.
    jobBonusUpgrades: [
      { jobBonus: 1, requiresTech: 'farm_houses' },
    ],
  },
  {
    id: 'shed',
    name: 'Shed',
    description: 'Stores a small amount of productive resources. Reinforcement techs expand what a shed can hold, raise how many can be built, and add to its build cost.',
    cost: { wood: 50, stone: 35 },
    storageBonus: { wood: 200, stone: 200, clay: 50 },
    storageBonusUpgrades: [
      {
        requiresTech: 'bronze_reinforcement',
        bonus: { wood: 150, stone: 150, clay: 100, copper: 100, tin: 100, paper: 100, bronze: 50 },
      },
      {
        requiresTech: 'iron_reinforcement',
        bonus: { wood: 150, stone: 150, clay: 100, copper: 100, tin: 100, paper: 100, bronze: 50, iron_ore: 100, iron: 50 },
      },
      {
        requiresTech: 'reinforced_concrete_shed',
        bonus: { wood: 50, stone: 50, clay: 50, copper: 50, tin: 50, paper: 50, bronze: 50, iron_ore: 50, iron: 50, concrete: 100, glass: 20 },
      },
      {
        requiresTech: 'infused_warehouses',
        bonus: { wood: 50, stone: 50, clay: 50, copper: 50, tin: 50, paper: 50, bronze: 50, iron_ore: 50, iron: 50, concrete: 100, glass: 30, coal: 100, zinc: 100, lime: 100, sand: 100, steel: 75, brass: 75, steam_parts: 50, infused_steel: 20, manuscript: 25, painting: 5, sculpture: 5, curios: 5 },
      },
    ],
    costUpgrades: [
      { requiresTech: 'bronze_reinforcement', cost: { bronze: 15 } },
      { requiresTech: 'iron_reinforcement', cost: { iron: 15 } },
      { requiresTech: 'reinforced_concrete_shed', cost: { concrete: 15 } },
      { requiresTech: 'infused_warehouses', cost: { infused_steel: 0.5 } },
    ],
    maxBuildings: 10,
    maxBuildingUpgrades: [
      { requiresTech: 'bronze_reinforcement', max: 15 },
      { requiresTech: 'iron_reinforcement', max: 20 },
      { requiresTech: 'reinforced_concrete_shed', max: 25 },
      { requiresTech: 'infused_warehouses', max: 100 },
    ],
    category: 'Rural Countryside',
  },
  {
    id: 'grain_silo',
    name: 'Grain Silo',
    description: 'Stores food for your people.',
    cost: { wood: 40, clay: 10 },
    requiresTechs: ['grain_silo'],
    storageBonus: { food: 500 },
    category: 'Rural Countryside',
  },
  {
    id: 'pottery_studio',
    name: 'Pottery Studio',
    description: 'A workshop for shaping earth into useful clay and fired wares.',
    cost: { wood: 30, stone: 80 },
    requiresTechs: ['clay_making'],
    category: 'Crafts',
  },
  {
    id: 'estate',
    name: 'Estate',
    description: 'A grand hall for the chief to govern, coordinate, and inspire.',
    cost: { wood: 150, stone: 150 },
    requiresTechs: ['hierarchy'],
    category: 'Research District',
    scaleFactor: 2.5,
  },
  {
    id: 'copper_mine',
    name: 'Copper Mine',
    description: 'Digs deep for copper ore. Provides work for copper miners.',
    cost: { wood: 100, stone: 80 },
    requiresTechs: ['mining'],
    category: 'Mines',
  },
  {
    id: 'tin_mine',
    name: 'Tin Mine',
    description: 'Extracts rare tin deposits. Provides work for tin miners.',
    cost: { wood: 120, stone: 100 },
    requiresTechs: ['mining'],
    category: 'Mines',
  },
  {
    id: 'paper_mill',
    name: 'Paper Mill',
    description: 'Processes wood pulp into sheets of paper. Provides work for paper makers.',
    cost: { wood: 60, stone: 40 },
    requiresTechs: ['paper_making'],
    category: 'Crafts',
    jobBonusUpgrades: [
      { jobBonus: 1, requiresTech: 'patronize_paper_makers' },
    ],
  },
  {
    id: 'copper_kiln',
    name: 'Bronze Kiln',
    description: 'A furnace for smelting copper and tin into bronze.',
    cost: { wood: 80, stone: 150, clay: 45 },
    requiresTechs: ['bronze_alloy'],
    category: 'Metalworks',
  },
  {
    id: 'library',
    name: 'Library',
    description: 'A repository of written research. Provides a librarian job and additional research cap.',
    cost: { wood: 100, stone: 100, clay: 20, paper: 20 },
    requiresTechs: ['writing'],
    storageBonus: { research: 125 },
    storageBonusUpgrades: [
      { requiresTech: 'patronize_library', bonus: { research: 100 } },
      { requiresTech: 'manuscript_binding', bonus: { paper: 100, manuscript: 5 } },
    ],
    category: 'Research District',
  },
  {
    id: 'brazier',
    name: 'Bronzesmith',
    description: 'A forge tended by a Bronzesmith, who forms bronze into useful tools. Each active tender boosts matching tool-tech jobs.',
    cost: { wood: 140, stone: 160, bronze: 15, copper: 35, tin: 30 },
    requiresTechs: { or: ['bronze_hoe', 'bronze_axe', 'bronze_chisel', 'bronze_pick'] },
    category: 'Metalworks',
    scaleFactor: 3.75,
  },
  {
    id: 'explorers_guild',
    name: 'Explorer\'s Guild',
    description: 'A base for explorers, who draw maps and uncover the world beyond the village.',
    cost: { wood: 120, stone: 100, paper: 20, bronze: 5 },
    requiresTechs: ['bronze_machete'],
    housingBonusUpgrades: [{ requiresTech: 'professional_explorers', housing: 1 }],
    category: 'Commercial Core',
  },
  {
    id: 'market',
    name: 'Market',
    description: 'Provides 1 merchant job; enabling resource trading. Requires a friendly outsider village to build.',
    cost: { wood: 30, stone: 30, food: 15 },
    requiresTechs: ['trading'],
    category: 'Commercial Core',
  },
  {
    id: 'caravanserai',
    name: 'Caravanserai',
    description: 'A trading house on the caravan route. It has no staff of its own, but it gives every merchant room for one more trade position. Requires a friendly outsider village to build.',
    cost: { wood: 300, stone: 300, clay: 40, paper: 40, bronze: 15 },
    requiresTechs: ['trading'],
    category: 'Commercial Core',
  },
  {
    id: 'theatre',
    name: 'Theatre',
    description: 'A stage for playwrights, who produce plays and cultural influence.',
    cost: { wood: 80, stone: 150, clay: 80, paper: 15, bronze: 5 },
    storageBonus: { plays: 10 },
    requiresTechs: ['drama'],
    jobBonusUpgrades: [
      { jobBonus: 1, requiresTech: 'salon_theatre' },
    ],
    category: 'Cultural District',
  },
  {
    id: 'iron_mine',
    name: 'Iron Mine',
    description: 'Sinks deep shafts for iron ore. Provides work for iron miners.',
    cost: { wood: 160, stone: 130, bronze: 5 },
    requiresTechs: ['iron_mining'],
    category: 'Mines',
  },
  {
    id: 'coal_mine',
    name: 'Coal Mine',
    description: 'Excavates seams of coal beneath the hills. Provides work for coal miners.',
    cost: { wood: 160, stone: 140, iron: 30 },
    requiresTechs: ['coal_mining'],
    category: 'Mines',
  },
  {
    id: 'iron_smelter',
    name: 'Iron Smelter',
    description: 'A dedicated furnace for smelting raw iron ore into workable iron ingots.',
    cost: { wood: 100, stone: 200, clay: 80, bronze: 10 },
    requiresTechs: ['iron_smelting'],
    category: 'Metalworks',
  },
  {
    id: 'limestone_quarry',
    name: 'Limestone Quarry',
    description: 'Sinks shafts into limestone beds. Provides work for lime miners, who cut and burn the stone to quicklime.',
    cost: { wood: 120, stone: 100, iron: 25 },
    requiresTechs: ['masonry'],
    category: 'Quarries',
  },
  {
    id: 'blacksmith',
    name: 'Blacksmith',
    description: 'A forge tended by a Blacksmith, who forms iron into stronger tools. Each active smith boosts matching tool-tech jobs.',
    cost: { wood: 275, stone: 400, iron: 35, bronze: 35, copper: 100, tin: 80 },
    requiresTechs: { or: ['iron_hoe', 'iron_axe', 'iron_chisel', 'iron_pick', 'iron_machete', 'iron_kiln', 'iron_press'] },
    category: 'Metalworks',
    scaleFactor: 3.75,
  },
  {
    id: 'concrete_mixer',
    name: 'Concrete Mixer',
    description: 'Combines burned lime with crushed stone and water to set concrete. Provides work for concrete mixers.',
    cost: { wood: 100, stone: 120, clay: 40 },
    requiresTechs: ['masonry'],
    category: 'Kilns & Masonry',
  },
  {
    id: 'bessemer_converter',
    name: 'Steel Furnace',
    description: 'Built around the Bessemer Converter, a great tilting vessel that blasts air through molten iron and coal to make steel. Provides work for steelworkers.',
    cost: { concrete: 550, iron: 600 },
    requiresTechs: ['steel_production'],
    category: 'Metalworks',
  },
  {
    id: 'steelsmith',
    name: 'Steelsmith',
    description: 'A forge tended by a Steelsmith, who works steel into sturdy, precise tools. Each active smith boosts matching tool-tech jobs.',
    cost: { concrete: 600, iron: 650 },
    requiresTechs: { or: ['steel_hoe', 'steel_axe', 'steel_chisel', 'steel_pick', 'steel_kiln', 'steel_mixer', 'steel_press', 'steel_machete'] },
    category: 'Metalworks',
    scaleFactor: 3.75,
  },
  {
    id: 'zinc_mine',
    name: 'Zinc Mine',
    description: 'Opens scattered zinc deposits. Provides work for zinc miners.',
    cost: { wood: 200, stone: 180, iron: 60 },
    requiresTechs: ['zinc_supply'],
    category: 'Mines',
  },
  {
    id: 'brass_foundry',
    name: 'Brass Foundry',
    description: 'A foundry where copper and zinc are cast into stock brass ingots. Provides work for brass casters.',
    cost: { concrete: 350, iron: 300 },
    requiresTechs: ['zinc_supply'],
    category: 'Steamworks Quarter',
  },
  {
    id: 'steam_works',
    name: 'Steam Works',
    description: 'A production factory that works many metals into steam parts (plates, pipes, valves, gauges, tanks etc). Provides work for steam fitters.',
    // designed sequence for loop6: max 6 buildable
    cost: { concrete: 275, iron: 175, steel: 20, brass: 20 },
    scaleFactor: 2,
    requiresTechs: ['steam_parts'],
    category: 'Steamworks Quarter',
  },
  {
    id: 'steam_engine_house',
    name: 'Steam Engine House',
    description: 'Supports the steam engines and the engineer who tends them. Each active engineer boosts the manufacturers it is configured to power.',
    cost: { concrete: 800, iron: 600, brass: 40 },
    storageBonus: { steam_parts: 100 },
    requiresTechs: ['steam_engine'],
    category: 'Steamworks Quarter',
    scaleFactor: 3.75,
  },
  {
    id: 'steam_drill_derrick',
    name: 'Steam Drill Derrick',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A steam-driven derrick that sinks a drill into the deep. Provides work for oil drillers.',
    cost: { concrete: 650, steel: 150, steam_parts: 25 },
    requiresTechs: ['drill_oil'],
    category: 'Mines',
  },
  {
    id: 'infusion_chamber',
    name: 'Infusion Chamber',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A sealed chamber where oil is steeped in the world aether. Provides work for infusers.',
    // Placeholder cost.
    cost: { concrete: 500, steel: 100, glass: 100 },
    requiresTechs: ['aether_infusion'],
    category: 'Mystic Circle',
  },
  {
    id: 'steel_infusion_hall',
    name: 'Steel Infusion Hall',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A sealed hall where steel is steeped in the world aether. Provides work for a steel infuser. Adds no housing. You may build as many as you have levels of Steel Infuser.',
    // Placeholder cost: the Infusion Chamber's.
    cost: { concrete: 500, steel: 100, glass: 100 },
    requiresTechs: ['steel_infuser'],
    maxBuildings: 1,
    maxBuildingsFromTechLevel: 'steel_infuser',
    category: 'Mystic Circle',
  },
  {
    id: 'infusion_lattice',
    name: 'Infusion Lattice',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A frame of infused steel and glass, strung to the standing of your whole world. Provides work for a lattice tuner, who makes every infuser more productive the greater your World Influence. Adds no housing. You may build as many as you have levels of Influenced Infusions.',
    // Placeholder cost.
    cost: { concrete: 400, infused_steel: 10, glass: 100 },
    requiresTechs: ['influenced_infusions'],
    maxBuildings: 1,
    maxBuildingsFromTechLevel: 'influenced_infusions',
    category: 'Mystic Circle',
  },
  {
    id: 'oil_tank',
    name: 'Oil Tank',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A squat tank of infused steel and concrete that holds a great deal of infused oil.',
    // TODO Placeholder cost and storage: ten tanks add the 1000 infused oil the City Center once held.
    cost: { concrete: 100, infused_steel: 4 },
    storageBonus: { infused_oil: 100 },
    requiresTechs: ['secure_energy_storage'],
    category: 'Rural Countryside',
  },
  {
    id: 'crystallization_hall',
    name: 'Crystallization Hall',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A high hall of glass and brass where the world aether is coaxed to settle as crystals. Provides work for two crystallizers. Adds no housing. You may build as many as you have levels of Aether Crystallization.',
    // Placeholder cost.
    cost: { concrete: 300, brass: 80, glass: 150 },
    requiresTechs: ['aether_crystallization'],
    extraJobSlots: { crystallizer: 1 },
    maxBuildings: 1,
    maxBuildingsFromTechLevel: 'aether_crystallization',
    category: 'Mystic Circle',
  },
  {
    id: 'academia',
    name: 'Academia',
    description: 'The greatest minds of the age debate, and form their own schools for educating the next generation. Also adds research cap.',
    cost: { wood: 200, stone: 600, clay: 400, paper: 200, plays: 50 },
    requiresTechs: ['philosophy'],
    storageBonus: { research: 250, discourse: 50 },
    storageBonusUpgrades: [
      { requiresTech: 'patronize_academia', bonus: { research: 250 } },
    ],
    category: 'Research District',
  },
  {
    id: 'scriptorium',
    name: 'Scriptorium',
    description: 'Scribes bind recorded discourse and paper into durable manuscripts. Provides work for scribes.',
    cost: { wood: 120, stone: 180, clay: 60, paper: 400, discourse: 8 },
    storageBonus: { manuscript: 5 },
    requiresTechs: ['manuscript_binding'],
    category: 'Research District',
  },
  {
    id: 'drama_guild',
    name: 'Drama Guild',
    description: 'The guild, a true pinnacle of classic culture. Who better than the dramaturge to represent our brilliance to ourselves and the world?',
    cost: { wood: 150, stone: 200, clay: 80, paper: 120, plays: 40 },
    requiresTechs: ['drama_guild'],
    storageBonus: { plays: 100, discourse: 50 },
    scaleFactor: 3.75,
    category: 'Cultural District',
  },
  {
    id: 'sand_quarry',
    name: 'Sand Quarry',
    description: 'Digs silica-rich sand from open pits. Provides work for sand miners.',
    cost: { wood: 120, stone: 100 },
    requiresTechs: ['glassblowing'],
    category: 'Quarries',
  },
  {
    id: 'glassworks',
    name: 'Glassworks',
    description: 'A hot furnace where glassblowers melt sand and blow it into glass. Provides work for glassblowers.',
    cost: { wood: 40, stone: 150, concrete: 10, iron: 30 },
    requiresTechs: ['glassblowing'],
    category: 'Kilns & Masonry',
  },
  {
    id: 'observatory',
    name: 'Observatory',
    description: 'A facility for observing and recording the movement of the stars and other astronomic entities. Also adds research cap.',
    cost: { stone: 150, iron: 40, concrete: 30, glass: 40, manuscript: 3, discourse: 5 },
    requiresTechs: ['astronomy'],
    storageBonus: { research: 500 },
    category: 'Research District',
    scaleFactor: 3.75,
  },
  {
    id: 'salon',
    name: 'Salon',
    description: 'A parlor for coffee and friends. Salon hosts know how to get the conversation flowing.',
    cost: { wood: 300, stone: 300, clay: 200, glass: 30, plays: 50 },
    requiresTechs: ['salon'],
    storageBonus: { coffee: 20, discourse: 50 },
    category: 'Cultural District',
  },
  {
    id: 'painter_studio',
    name: 'Painter Studio',
    description: 'A bright studio with a view from the loft. Provides work for one well-fed artist to eat and live.',
    cost: { wood: 400, stone: 250, glass: 20, paper: 150 },
    requiresTechs: ['painting'],
    storageBonus: { painting: 5, plays: 12 },
    housingBonus: 1,
    category: 'Cultural District',
  },
  {
    id: 'sculpture_studio',
    name: 'Sculpture Studio',
    description: 'A simple workshop with a room above it. Provides work for a sculptor, and houses one person.',
    cost: { wood: 250, stone: 500, clay: 250, concrete: 40 },
    requiresTechs: ['sculpture'],
    storageBonus: { sculpture: 5, plays: 12 },
    housingBonus: 1,
    category: 'Cultural District',
  },
  {
    id: 'artisan_workshop',
    name: 'Artisan Workshop',
    description: 'An endearingly disorganized workshop of benches, lathes and a small glass kiln. Provides work for an even-better fed artisan, and houses one person.',
    cost: { wood: 500, stone: 350, glass: 40, bronze: 120, brass: 5 },
    requiresTechs: ['artisans'],
    storageBonus: { curios: 5, plays: 12, brass: 5 },
    housingBonus: 1,
    category: 'Cultural District',
  },
  {
    id: 'research_club',
    name: 'Research Club',
    description: 'Social clubs where a learned society meets. Inspires one gentlewoman to work as a researcher. Also adds research cap.',
    cost: { wood: 400, stone: 500, glass: 40, paper: 300, manuscript: 10 },
    requiresTechs: ['learned_society'],
    storageBonus: { research: 500, discourse: 25 },
    category: 'Research District',
  },
  {
    id: 'research_lab',
    name: 'Research Lab',
    description: 'A lab, colocated with an academia for ideas to cross-pollinate and flourish. Provides work for a research assistant, and adds research cap.',
    cost: { steel: 20, glass: 60, concrete: 150, research: 2500 },
    requiresTechs: ['research_lab'],
    storageBonus: { research: 1000 },
    maxBuildingsFromBuilding: 'academia',
    category: 'Research District',
  },
  {
    id: 'school_supply_depot',
    name: 'School Supply Depot',
    description: 'A warehouse and administration depot that keeps your research cohort well organized. Provides work for a supply administrator and a paper maker.',
    cost: { concrete: 300, glass: 200 },
    requiresTechs: ['school_supply'],
    extraJobSlots: { paper_maker: 1 },
    scaleFactor: 3.75,
    category: 'Crafts',
  },
];

/** The id of any building in the catalog. */
export type BuildingId = typeof BUILDING_TYPES[number]['id'];

const buildingTypesById = new Map<string, BuildingType>(BUILDING_TYPES.map((type) => [type.id, type]));

export const getBuildingType = (id: string): BuildingType | undefined => buildingTypesById.get(id);

/** The category headings in display order. */
export const BUILDING_CATEGORY_ORDER: BuildingCategory[] = [
  'Residential Block',
  'Rural Countryside',
  'Mines',
  'Quarries',
  'Metalworks',
  'Steamworks Quarter',
  'Kilns & Masonry',
  'Crafts',
  'Mystic Circle',
  'Research District',
  'Cultural District',
  'Commercial Core',
  'Storage',
];

/** Cost multiplier per existing building of the same type. */
export const COST_SCALE_FACTOR = 1.35;

/**
 * Return the base cost scaled by `factor^count`, where `factor` defaults to
 * `COST_SCALE_FACTOR`. A building may override the factor (see
 * `BuildingType.scaleFactor`) when its copies should escalate at a different
 * rate — e.g. the smith forges, whose benefit sits on a single worker.
 */
export function getScaledCost(
  cost: ResourceOptional,
  count: number,
  factor: number = COST_SCALE_FACTOR,
): Resource {
  if (count === 0) {
    return fillResource(cost);
  }

  const scale = Math.pow(factor, count);

  // Scale every resource the building's base cost names, so a new resource
  // (iron, plays, etc.) needs no edit here.
  const scaled: ResourceOptional = {};
  for (const [key, value] of Object.entries(cost)) {
    if (value && value > 0) {
      scaled[key as keyof Resource] = Math.ceil(value * scale);
    }
  }

  return fillResource(scaled);
}

/**
 * The effective base cost of a building, merging its catalog `cost` with
 * any `costUpgrades` whose tech is researched. The merge happens *before*
 * scaling, so a tech-gated cost addition (e.g. bronze on sheds after
 * bronze reinforcement) scales with the building count like any other
 * cost line.
 *
 * `researchedTechs` is the set of tech ids the player has researched.
 */
export function getBuildingBaseCost(
  type: BuildingType,
  researchedTechs: Set<string>,
): ResourceOptional {
  const merged: ResourceOptional = { ...type.cost };

  if (type.costUpgrades) {
    for (const upgrade of type.costUpgrades) {
      if (researchedTechs.has(upgrade.requiresTech)) {
        for (const [key, value] of Object.entries(upgrade.cost)) {
          if (value && value > 0) {
            const existing = (merged[key as keyof Resource] as number | undefined) ?? 0;
            merged[key as keyof Resource] = existing + value;
          }
        }
      }
    }
  }

  return merged;
}

/**
 * The scaled cost of the next copy of a building, including tech-gated
 * cost additions. Convenience wrapper: merge upgrades, then scale.
 */
export function getBuildingScaledCost(
  type: BuildingType,
  count: number,
  researchedTechs: Set<string>,
): Resource {
  return getScaledCost(getBuildingBaseCost(type, researchedTechs), count, type.scaleFactor);
}

/**
 * The effective per-copy storage bonus of a building, merging its catalog
 * `storageBonus` with any `storageBonusUpgrades` whose tech is researched.
 * The engine uses this to derive caps; the UI uses it for tooltips so a
 * reinforced shed shows its expanded storage.
 */
export function getEffectiveStorageBonus(
  type: BuildingType,
  researchedTechs: Set<string>,
): ResourceOptional {
  const merged: ResourceOptional = { ...type.storageBonus };

  if (type.storageBonusUpgrades) {
    for (const upgrade of type.storageBonusUpgrades) {
      if (!researchedTechs.has(upgrade.requiresTech)) {continue;}
      for (const [key, value] of Object.entries(upgrade.bonus)) {
        if (value && value > 0) {
          const existing = (merged[key as keyof Resource] as number | undefined) ?? 0;
          merged[key as keyof Resource] = existing + value;
        }
      }
    }
  }

  return merged;
}

/**
 * The maximum number of copies of a building that may exist, given the
 * techs researched. The base `maxBuildings` cap is raised by any
 * `maxBuildingUpgrades` whose tech is researched, taking the highest
 * applicable cap. `maxBuildingsFromBuilding` further limits the cap to the
 * count of that building. Returns `Infinity` when the building has no cap.
 *
 * The engine refuses a build past this cap; the UI shows it in the
 * tooltip and disables the button at the limit.
 */
export function getBuildingCap(
  type: BuildingType,
  researchedTechs: Set<string>,
  buildingCounts: Record<string, number> = {},
  techLevels: Record<string, number> = {},
): number {
  const buildingLimit = type.maxBuildingsFromBuilding === undefined
    ? Number.POSITIVE_INFINITY
    : buildingCounts[type.maxBuildingsFromBuilding] ?? 0;

  if (type.maxBuildings === undefined) {
    return buildingLimit;
  }

  let cap = type.maxBuildings;

  if (type.maxBuildingUpgrades) {
    for (const upgrade of type.maxBuildingUpgrades) {
      if (!researchedTechs.has(upgrade.requiresTech)) {continue;}
      if (upgrade.max > cap) {
        cap = upgrade.max;
      }
    }
  }

  if (type.maxBuildingsFromTechLevel !== undefined) {
    const tech = type.maxBuildingsFromTechLevel;
    const level = techLevels[tech] ?? (researchedTechs.has(tech) ? 1 : 0);

    cap = Math.max(cap, level);
  }

  return Math.min(cap, buildingLimit);
}

/**
 * The per-copy extra job capacity a building grants, summed across every
 * `jobBonusUpgrades` entry whose tech is researched. The engine uses this
 * to derive job capacities; researching a tech recalculates immediately.
 */
export function getEffectiveJobBonus(
  type: BuildingType,
  researchedTechs: Set<string>,
): number {
  let bonus = 0;
  if (type.jobBonusUpgrades) {
    for (const upgrade of type.jobBonusUpgrades) {
      if (!researchedTechs.has(upgrade.requiresTech)) {continue;}
      bonus += upgrade.jobBonus;
    }
  }

  return bonus;
}

/**
 * The job slots the buildings in the world grant to a job through
 * `extraJobSlots`, summed across every copy of every building.
 */
export function getExtraJobSlots(
  buildingCounts: Record<string, number>,
  jobId: string,
): number {
  let slots = 0;
  for (const type of BUILDING_TYPES) {
    const perCopy = type.extraJobSlots?.[jobId];
    if (!perCopy) {continue;}
    slots += (buildingCounts[type.id] ?? 0) * perCopy;
  }

  return slots;
}

/** The ids of every job some building grants extra slots to. */
export const EXTRA_SLOT_JOB_IDS: ReadonlySet<string> = new Set(
  BUILDING_TYPES.flatMap((type) => Object.keys(type.extraJobSlots ?? {})),
);

/**
 * The display name of a building, reflecting the highest reinforcement
 * tier whose tech is researched. A shed becomes a Bronze Shed once
 * bronze reinforcement is researched, and an Iron Shed once iron
 * reinforcement lands on top; Infused Warehouses makes it a Warehouse.
 * A hut becomes a Rowhome with Urban Rowhomes. Every other building
 * returns its catalog name unchanged.
 */
export function getBuildingDisplayName(
  type: BuildingType,
  researchedTechs: Set<string>,
): string {
  if (type.id === 'hut' && researchedTechs.has('urban_rowhomes')) {
    return 'Rowhome';
  }
  if (type.id === 'shed' && researchedTechs.has('infused_warehouses')) {
    return 'Warehouse';
  }
  if (!type.storageBonusUpgrades || type.storageBonusUpgrades.length === 0) {
    return type.name;
  }
  if (type.id !== 'shed') {
    return type.name;
  }

  let name = type.name;
  for (const upgrade of type.storageBonusUpgrades) {
    if (!researchedTechs.has(upgrade.requiresTech)) {continue;}
    const tech = getTechnology(upgrade.requiresTech);
    if (!tech) {continue;}
    // "Bronze Reinforcement" → "Bronze", prefixing the base name.
    const tier = tech.name.split(' ')[0];
    name = `${tier} ${type.name}`;
  }

  return name;
}

/**
 * The housing one copy of a building adds through its researched
 * `housingBonusUpgrades`, on top of its base `housingBonus`.
 */
export const getHousingUpgradeBonus = (
  type: BuildingType,
  researchedTechs: Set<string>,
): number => (type.housingBonusUpgrades ?? [])
  .filter((u) => researchedTechs.has(u.requiresTech))
  .reduce((sum, u) => sum + u.housing, 0);

/**
 * True when a building currently provides population housing: huts always,
 * and any other building with a base `housingBonus` or a researched
 * `housingBonusUpgrades` entry. Mirrors the sources `getHousingBreakdownState`
 * sums.
 */
export const buildingProvidesHousing = (
  type: BuildingType,
  researchedTechs: Set<string>,
): boolean => {
  if (type.id === 'hut') {
    return true;
  }

  return (type.housingBonus ?? 0) + getHousingUpgradeBonus(type, researchedTechs) > 0;
};

/**
 * The buildings whose mapped job *produces* a given resource, keyed by
 * resource id.
 *
 * Derived from `JOBS_BY_RESOURCE` (the job → resource producer map in
 * `jobs.ts`), so it inherits that map's special cases — most notably the
 * chief, whose research is engine-computed rather than a per-tick
 * production rate. A building is listed under a resource when its mapped
 * job is in `JOBS_BY_RESOURCE` for that resource.
 *
 * Buildings with no mapped job (housing, storage, the market, the
 * caravanserai) appear in no set here — their relevance to a resource
 * comes from storage, handled separately by `buildingStoresResource`.
 * Consumption-only jobs do not contribute, per the producers-only focus
 * design.
 *
 * Built once at module load; job production rates are catalog constants.
 */
export const PRODUCER_BUILDINGS_BY_RESOURCE: ReadonlyMap<string, ReadonlySet<BuildingId>> = (() => {
  const map = new Map<string, Set<BuildingId>>();
  for (const [resKey, jobIds] of JOBS_BY_RESOURCE) {
    const buildingIds = new Set<BuildingId>();
    for (const jobId of jobIds) {
      const buildingId = BUILDING_FOR_JOB[jobId];
      if (buildingId) {
        buildingIds.add(buildingId);
      }
    }
    if (buildingIds.size > 0) {
      map.set(resKey, buildingIds);
    }
  }

  return map;
})();

/**
 * True when a building adds storage for the given resource, accounting for
 * tech-gated storage upgrades. Storage relevance is tech-dependent (a shed
 * only stores bronze/iron once its reinforcement tech is researched), so
 * this takes the researched-tech set rather than being a static map.
 */
export const buildingStoresResource = (
  type: BuildingType,
  key: string,
  researchedTechs: Set<string>,
): boolean => {
  const bonus = getEffectiveStorageBonus(type, researchedTechs);
  const value = bonus[key as keyof Resource] as number | undefined;

  return value !== undefined && value > 0;
};

/**
 * True when a building is relevant to a focused resource — it either stores
 * the resource (tech-aware) or its mapped job produces it. The combined
 * check the Buildings tab uses to decide whether to highlight a button.
 *
 * `researchedTechs` is only consulted for the storage clause; the
 * producer clause is static and tech-independent.
 */
export const buildingRelevantToResource = (
  type: BuildingType,
  key: string,
  researchedTechs: Set<string>,
): boolean =>
  buildingStoresResource(type, key, researchedTechs)
  || (PRODUCER_BUILDINGS_BY_RESOURCE.get(key)?.has(type.id as BuildingId) ?? false);
