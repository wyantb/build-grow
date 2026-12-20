import type { Job, ResourceOptional } from '../types/worldState.js';
import { RESOURCES, type ResourceEnum } from './resources.js';
import { getUnitsPerTrade } from './market.js';
import type { BuildingId } from './buildings.js';
import type { JobStats } from '../systems/stats.js';
import { REQUIRED_STAT_MINIMUM } from './jobWarnings.js';

// Per-tick production rates (engine runs at 5 ticks/sec)
// Settler: 0.2 food/s → 0.04/tick
// Lumberjack: 5 wood/s → 1.0/tick
// Quarrier: 4 stone/s → 0.8/tick

const ZERO: ResourceOptional = {};

type JobCatalogEntry = Omit<Job, 'workers' | 'species' | 'production' | 'consumption'> & {
  /** The building that unlocks this job, or null for jobs that need no building. */
  buildingId: BuildingId | null;
  production: ResourceOptional;
  consumption: ResourceOptional;
  /**
   * Marks a job tied to the world's aether. Its row shows the aether
   * particle effect in a pill-sized slot beside the category pills, and a
   * species with low aether efficiency staffing it raises a job warning.
   */
  aetherTech?: boolean;
  /**
   * Marks a job a Temple Boost slot cannot be assigned to, though it produces
   * something. Either its output is set by the aether it captures, not by the
   * work of its people (the shaman, the diviner, the infusers, the
   * crystallizer), or its real role is boosting other jobs and its own
   * output is incidental (the dramaturge).
   */
  noTempleBoost?: boolean;
  /** Marks a steam-age job; the Jobs tab's Steam category filter selects it. */
  steamtech?: boolean;
  /** Marks a faith or influence job; its row shows the divine light effect beside the category pills. */
  divinetech?: boolean;
  /**
   * Rate changes the job gains once a tech is researched: production is
   * multiplied and consumption is added, each applied on top of the catalog
   * rates. The engine rebuilds the job's rates from the catalog whenever the
   * researched techs change.
   */
  techUpgrades?: Array<{
    requiresTech: string;
    /** Multiplies every production rate of the job. */
    productionMultiplier?: number;
    /** Added to the job's per-worker consumption. */
    consumption?: ResourceOptional;
  }>;
  /**
   * Resources the job affects without producing or consuming them (the
   * supply administrator lifts paper and research output through its
   * boosts). The resource tabs and the Jobs-tab resource filter treat the
   * job as using each of them.
   */
  affectsResources?: ResourceEnum[];
  /**
   * Marks a `boosts.byTech` job whose player chooses which of its researched
   * techs it empowers, with the wrench button on its job row. Only the chosen
   * techs' boosts are granted, and the job's consumption grows with how many
   * are chosen: economies of scale, so each extra target costs
   * `consumptionPerExtraTarget` of the base consumption rather than a whole
   * extra copy. N chosen targets scale the consumption by
   * `1 + consumptionPerExtraTarget × (N - 1)`. A job such a booster powers
   * also consumes more, by the booster's `consumptiveBoost` rates (see
   * `getJobToolBoost`'s `configurableOnly`).
   */
  targetConfig?: {
    consumptionPerExtraTarget: number;
  };
  /**
   * The consumption a configurable booster adds to the jobs it powers, in the
   * shape of `boosts.byTech`: per tech, per target job, the per-worker
   * additive rate. N workers scale a target's consumption by
   * `1 + N × rate` (summed over its enabled, researched techs). Kept apart
   * from the output rate so a target can produce slightly more than it
   * consumes extra.
   */
  consumptiveBoost?: {
    byTech: Record<string, Record<string, number>>;
  };
  /**
   * Booster jobs (ids) that must each be active and powering this job, or it
   * does nothing: the engine gives it a zero production multiplier. A booster
   * powers a job when it is working and has a researched, switched-on target
   * tech that lists the job (a rate of 0 lists a job without boosting it).
   * The oil driller needs both a steam engineer and a diviner. When the
   * diviner is a required booster, how much aether reaches the diviners also
   * scales the job's production (see `getDivinerEfficiencyState`).
   */
  poweredBy?: string[];
  /**
   * Marks a job whose production scales with its own aether efficiency (see
   * `getAetherEfficiencyState`, from its `aetherNeed`): the infuser. The diviner's efficiency, by
   * contrast, only scales the jobs it powers.
   */
  aetherScaled?: boolean;
  /**
   * Marks a job that pulls aether and works only while each worker captures
   * enough of it: `need` is the capture it needs per worker per second (times
   * its aether pull multiplier). Its yield scales above that, from
   * `minEfficiency` at the need rising linearly to 1 at `fullMultiple` times
   * the need.
   */
  aetherNeed?: { need: number; minEfficiency: number; fullMultiple: number };
  /**
   * Marks a job that pulls aether from the world pool: the share of the pool
   * one neutral worker pulls each second. Pullers draw in job priority order.
   */
  aetherPull?: number;
  /**
   * Marks a job whose production is proportional to the aether each worker
   * captures per second: the crystallizer. Its `production` is what one worker
   * yields per tick for each aether it captures per second.
   */
  aetherProportional?: boolean;
  /**
   * A productivity multiplier this job grants to other jobs, or a rate
   * multiplier it grants to a resource, while it has active workers
   * (workers that can afford their consumption).
   *
   * Omitted when the job grants no boost. The engine reads this dynamically,
   * so a new granting job is just another catalog entry — no engine edits
   * needed. The catalog base lives here; a player-earned rebirth bonus is
   * held separately so catalog balance changes still apply to old saves.
   *
   * A job boosts in one of two modes:
   *  - `byTech`: boosts the productivity of the listed jobs, once per
   *    matching researched tech (the bronzesmith's bronze tools).
   *  - `resource`: boosts a resource's overall rate by a flat per-worker
   *    multiplier (the librarian's research multiplier).
   * Both modes share `perWorker` and the canAfford gate: a granter that
   * cannot pay for its consumption grants nothing and consumes nothing
   * this tick, exactly like every other consuming job.
   */
  boosts?: {
    /**
     * Per-worker multiplier granted for each applicable boost: additive by
     * default, compounding once the granter's smith perk Faith buy is owned.
     */
    perWorker: number;
    /**
     * Mode A: tech id → the job ids that tech's boost applies to. Each
     * target may be a plain job id (uses `perWorker`) or a `jobId → rate`
     * map (per-target rate, overrides `perWorker` for that target).
     */
    byTech?: Record<string, Array<string> | Record<string, number>>;
    /** Mode B: the resource whose overall rate this boosts. */
    resource?: ResourceEnum;
    /**
     * Replaces `perWorker` with a rate that follows the current World
     * Influence: each worker adds `worldInfluenceCoef × log10(World
     * Influence)` to the granter's boost (0 below 1 World Influence).
     */
    worldInfluenceCoef?: number;
  };
};

export const JOBS: Record<string, JobCatalogEntry> = {
  unemployed: {
    id: 'unemployed',
    name: 'Unemployed',
    description: 'Workers with no role yet. From harvesting, they\'ll hopefully manage to feed themselves.',
    capacity: 0, // uncapped
    canDefault: true,
    buildingId: null,
    production: { food: 0.025 },
    consumption: ZERO,
  },
  settler: {
    id: 'settler',
    name: 'Settler',
    description: 'Generalist workers who gather basic resources. Outcompeted by specialized roles.',
    capacity: 0, // uncapped
    canDefault: true,
    buildingId: null,
    // Per tick (5 ticks/sec): 0.5/5=0.1 wood, 0.2/5=0.04 stone, 0.1/5=0.02 food
    production: { wood: 0.1, stone: 0.04, food: 0.01 },
    consumption: ZERO,
  },
  lumberjack: {
    id: 'lumberjack',
    name: 'Lumberjack',
    description: 'Cuts wood from nearby forests.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'lumberjack',
    // 5 wood/s → 1.0/tick
    production: { wood: 1.0 },
    consumption: ZERO,
  },
  quarrier: {
    id: 'quarrier',
    name: 'Quarrier',
    description: 'Mines stone from quarries.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'quarry',
    // 4 stone/s → 0.8/tick
    production: { stone: 0.8 },
    consumption: ZERO,
  },
  farmer: {
    id: 'farmer',
    name: 'Farmer',
    description: 'Grows food on farmland to feed the population.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'farm',
    // 2.5 × old DEFAULT_CONSUMPTION (0.025) = 0.0625 food/tick
    production: { food: 0.08 },
    consumption: ZERO,
  },
  merchant: {
    id: 'merchant',
    name: 'Merchant',
    description: 'Trades goods at the market. Each merchant carries one buy and one sell trade per tick.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'market',
    production: ZERO,
    consumption: ZERO,
  },
  ceramist: {
    id: 'ceramist',
    name: 'Ceramist',
    description: 'Shapes clay into useful wares. Each ceramist makes sheds 5% more spacious.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'pottery_studio',
    production: { clay: 0.2 },
    consumption: { stone: 0.6 },
  },
  chief: {
    id: 'chief',
    name: 'Chief',
    description: 'Keeps the settlement organized and harnesses ideas for the greater good.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'estate',
    production: ZERO,
    consumption: ZERO,
  },
  shaman: {
    id: 'shaman',
    name: 'Shaman',
    description: 'Somehow attunes to the aether, drawing it from the ambient world pool. Their ongoing ritual benefits all the workers of one district; they feel drawn to empower your monument construction above all other projects.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'shaman_hut',
    aetherPull: 0.00325,
    production: { research: 0.15 },
    consumption: ZERO,
    aetherTech: true,
    noTempleBoost: true,
  },
  'compactor': {
    id: 'compactor',
    name: 'Compactor',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Presses the influence your people have made into something denser. Works the compaction project in the City Center, faster the more faith efficient they are.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'compactor_hut',
    production: {},
    consumption: ZERO,
    divinetech: true,
  },
  'diviner': {
    id: 'diviner',
    name: 'Diviner',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Draws on the world aether to read what is hidden. Works only while enough aether reaches them. Choose what they divine with the wrench; each diviner adds to the boost.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'scrying_pavilion',
    // Higher than a shaman's.
    aetherPull: 0.0045,
    // Below its need the diviners are starved: they boost nothing and produce
    // no divination time. A job a diviner powers (the oil driller) scales by the
    // same curve.
    aetherNeed: { need: 0.17, minEfficiency: 0.25, fullMultiple: 3 },
    // 0.2 divination time/tick → 1 second of divining per second worked.
    production: { divination_time: 0.2 },
    consumption: ZERO,
    aetherTech: true,
    noTempleBoost: true,
    // The heavens boost explorers, who draw the maps.
    affectsResources: ['geo_knowledge'],
    targetConfig: { consumptionPerExtraTarget: 0.9 },
    boosts: {
      perWorker: 0.5,
      byTech: {
        // The heavens: +50% per diviner.
        divination_heavens: {
          astronomer: 0.5,
          explorer: 0.5,
        },
        // The deep: +10% per diviner, on the rare raw miners.
        divination_deep: {
          copper_miner: 0.1,
          tin_miner: 0.1,
          iron_miner: 0.1,
          coal_miner: 0.1,
          zinc_miner: 0.1,
        },
        // Oil: no boost of its own; it lets an oil driller work at all.
        divination_oil: {
          oil_driller: 0,
        },
      },
    },
  },
  copper_miner: {
    id: 'copper_miner',
    name: 'Copper Miner',
    description: 'Digs deep for copper ore.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'copper_mine',
    // 0.25 copper/tick → 1.25/s
    production: { copper: 0.25 },
    consumption: ZERO,
  },
  tin_miner: {
    id: 'tin_miner',
    name: 'Tin Miner',
    description: 'Extracts rare tin from sparse deposits.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'tin_mine',
    // 0.15 tin/tick → 0.75/s (rarer, slower)
    production: { tin: 0.15 },
    consumption: ZERO,
  },
  bronze_caster: {
    id: 'bronze_caster',
    name: 'Bronze Caster',
    description: 'Smelts copper and tin into bronze.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'copper_kiln',
    // 0.25 bronze/tick → 1.25/s
    production: { bronze: 0.25 },
    consumption: { copper: 0.2, tin: 0.1 },
  },
  paper_maker: {
    id: 'paper_maker',
    name: 'Paper Maker',
    description: 'Presses wood pulp into sheets of paper. Consumes wood, produces paper.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'paper_mill',
    // 0.1 paper/tick → 0.5/s (3:1 ratio like clay: 0.3 wood → 0.1 paper)
    production: { paper: 0.1 },
    consumption: { wood: 0.3 },
  },
  librarian: {
    id: 'librarian',
    name: 'Librarian',
    description: 'Preserves and multiplies research. Consumes paper, +100 research storage each.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'library',
    production: {},
    consumption: { paper: 0.2 },
    boosts: {
      perWorker: 0.05,
      resource: 'research',
    },
  },
  brazier_tender: {
    id: 'brazier_tender',
    name: 'Bronzesmith',
    description: 'Produces bronze tools for other workers, especially those working with raw resources, based on unlocked Bronze-age technologies. This is an ongoing effort as tools are continually broken and replaced.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'brazier',
    production: {},
    consumption: { bronze: 0.4 },
    boosts: {
      perWorker: 0.25,
      byTech: {
        bronze_hoe: ['farmer'],
        bronze_axe: ['lumberjack'],
        bronze_chisel: ['quarrier'],
        bronze_pick: ['copper_miner', 'tin_miner'],
        bronze_machete: ['explorer'],
        bronze_crucible: ['bronze_caster'],
      },
    },
  },
  explorer: {
    id: 'explorer',
    name: 'Explorer',
    description: 'Surveys the world beyond the village. Does not function unless at least one smith with matching tools is staffed and can afford its upkeep; explorers cannot work without tools.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'explorers_guild',
    production: { geo_knowledge: 0.05 },
    consumption: ZERO,
    techUpgrades: [
      // 0.08 paper/tick = 0.4 paper/s
      { requiresTech: 'professional_explorers', productionMultiplier: 3, consumption: { paper: 0.08 } },
    ],
  },
  playwright: {
    id: 'playwright',
    name: 'Playwright',
    description: 'Writes plays for the people to enjoy, promoting culture. Consumes paper to work on their ideas.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'theatre',
    // Plays carry the productionInfluence flag (see RESOURCES.plays), so the
    // tick logic derives cultural influence from the realized plays output —
    // one influence per baseFactor of plays produced. No hardcoded influence
    // rate here.
    production: { plays: 0.15 },
    consumption: { paper: 0.2 },
  },
  iron_miner: {
    id: 'iron_miner',
    name: 'Iron Miner',
    description: 'Sinks deep shafts to dig iron ore. Iron is abundant but lies far below the surface.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'iron_mine',
    // 0.20 iron_ore/tick → 1.0/s (slower than copper; deeper, harder rock)
    production: { iron_ore: 0.20 },
    consumption: ZERO,
  },
  iron_caster: {
    id: 'iron_caster',
    name: 'Iron Smelter',
    description: 'Smelts iron ore in fierce heat to produce workable iron.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'iron_smelter',
    // 0.25 iron/tick → 1.25/s
    production: { iron: 0.25 },
    consumption: { iron_ore: 0.3 },
  },
  coal_miner: {
    id: 'coal_miner',
    name: 'Coal Miner',
    description: 'Digs coal from seams beneath the hills, excavating it for use. Coal burns hot enough to smelt steel.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'coal_mine',
    // 0.18 coal/tick → 0.9/s (a little slower than iron mining; coal is worth more per unit)
    production: { coal: 0.18 },
    consumption: ZERO,
  },
  lime_miner: {
    id: 'lime_miner',
    name: 'Lime Miner',
    description: 'Cuts limestone from deep beds and burns it to quicklime. Steel picks, when a steelsmith is staffed, speed the work.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'limestone_quarry',
    // 0.3 lime/tick → 1.5/s. Lime arrives after the Iron Age, so iron picks are its
    // baseline and only steel picks boost it; the base rate carries that.
    production: { lime: 0.3 },
    consumption: ZERO,
  },
  sand_miner: {
    id: 'sand_miner',
    name: 'Sand Miner',
    description: 'Digs silica-rich sand from open pits. Steel picks, when a steelsmith is staffed, speed the work.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'sand_quarry',
    // 0.625 sand/tick → 3.125/s. Sand arrives after the Iron Age, so iron picks are its
    // baseline and only steel picks boost it.
    production: { sand: 0.625 },
    consumption: ZERO,
  },
  concrete_mixer_job: {
    id: 'concrete_mixer_job',
    name: 'Concrete Mixer',
    description: 'Combines burned lime with crushed stone to set concrete, a solid building material.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'concrete_mixer',
    // 0.25 concrete/tick → 1.25/s
    production: { concrete: 0.25 },
    consumption: { lime: 0.3, stone: 0.4 },
  },
  glassblower: {
    id: 'glassblower',
    name: 'Glassblower',
    description: 'Melts sand and blows it into glass. Fine handwork; not improved by metal tools.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'glassworks',
    // 0.15 glass/tick; 0.45 sand (3 per glass) plus 0.3 wood (2 per glass) as furnace fuel
    production: { glass: 0.15 },
    consumption: { sand: 0.45, wood: 0.3 },
  },
  astronomer: {
    id: 'astronomer',
    name: 'Astronomer',
    description: 'Charts the sky from the Observatory, generating research and a large amount of map knowledge.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'observatory',
    // 0.15 research/tick → 0.75/s; 2.0 geo_knowledge/tick → 10/s
    production: { research: 0.15, geo_knowledge: 2.0 },
    consumption: { discourse: 0.4 },
  },
  blacksmith: {
    id: 'blacksmith',
    name: 'Blacksmith',
    description: 'Forges iron into tools stronger than bronze, for workers working with raw resources and exploration. This is an ongoing effort as tools are continually broken and replaced.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'blacksmith',
    production: {},
    consumption: { iron: 0.4 },
    boosts: {
      perWorker: 0.35,
      byTech: {
        iron_hoe: ['farmer'],
        iron_axe: ['lumberjack'],
        iron_chisel: ['quarrier'],
        iron_pick: ['copper_miner', 'tin_miner', 'iron_miner'],
        iron_machete: ['explorer'],
        iron_kiln: ['ceramist'],
        iron_press: ['paper_maker'],
        iron_bellows: ['iron_caster'],
      },
    },
  },
  philosopher: {
    id: 'philosopher',
    name: 'Philosopher',
    description: 'A lover of wisdom, always seeking knowledge. Produces research directly, broadens the research capacity, and records discourse for the Scriptorium.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'academia',
    // Direct research production (the librarian boosts the rate instead).
    // Discourse is the second output: the recorded debates the Scriptorium
    // will bind into manuscripts.
    production: { research: 1.35, discourse: 0.2 },
    consumption: { paper: 0.08, clay: 0.15 },
  },
  scribe: {
    id: 'scribe',
    name: 'Scribe',
    description: 'Binds recorded discourse and paper into durable manuscripts in the Scriptorium.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'scriptorium',
    production: { manuscript: 0.18 },
    consumption: { discourse: 0.3, paper: 0.12 },
  },
  dramaturge: {
    id: 'dramaturge',
    name: 'Dramaturge',
    description: 'A master of the stage and a champion of the wider culture; they help the arts flourish.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'drama_guild',
    // Cultural influence is the only output. Its rate follows the
    // baseFactor convention (see tech_debt.md), manually bumped for
    // significant increase
    production: {
      cultural_influence: 10,
    },
    consumption: { plays: 0.1, manuscript: 0.05 },
    noTempleBoost: true,
    // Productivity boost, smith-style: drama_guild lifts playwrights;
    // dramatic_culture lifts scribes (strong) and paper makers (light).
    boosts: {
      perWorker: 0.35,
      byTech: {
        drama_guild: { playwright: 0.35 },
        dramatic_culture: { scribe: 0.35, paper_maker: 0.05 },
        dramatic_works: { artist: 0.1, sculptor: 0.1 },
      },
    },
  },
  steelworker: {
    id: 'steelworker',
    name: 'Steelworker',
    description: 'Works the Bessemer Converter, converting stock iron ingots and coal into harder steel.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'bessemer_converter',
    // 0.25 steel/tick → 1.25/s, the iron smelter's pace
    production: { steel: 0.25 },
    consumption: { iron: 0.3, coal: 0.25 },
  },
  salon_host: {
    id: 'salon_host',
    name: 'Salon Host',
    description: 'Keeps the parlors open, the exotic teases flowing, and the guests mixing. Produces a great deal of discourse.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'salon',
    production: { discourse: 1.2 },
    // Half of what one trade position carries.
    consumption: { coffee: getUnitsPerTrade('coffee') / 2 },
  },
  artist: {
    id: 'artist',
    name: 'Painter',
    description: 'Inspired by scenes from the stage, these artists paint scenes onto paper canvas.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'painter_studio',
    production: { painting: 0.1 },
    consumption: { paper: 0.4, plays: 0.15 },
  },
  sculptor: {
    id: 'sculptor',
    name: 'Sculptor',
    description: 'Shapes clay into terracotta works inspired by scenes from the stage.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'sculpture_studio',
    production: { sculpture: 0.1 },
    consumption: { clay: 0.6, plays: 0.15 },
  },
  artisan: {
    id: 'artisan',
    name: 'Artisan',
    description: 'Inspired by plays and all around them, artisans join wood, brass fittings and glass into fine curios.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'artisan_workshop',
    // Curios carry the productionInfluence flag, so cultural influence
    // follows the realized output at baseFactor per unit.
    production: { curios: 0.1 },
    consumption: { wood: 0.6, brass: 0.08, glass: 0.1, plays: 0.12 },
  },
  researcher: {
    id: 'researcher',
    name: 'Researcher',
    description: 'Turns mere ideas into solid results; a true professional.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'research_club',
    production: { research: 8 },
    consumption: { discourse: 1.0 },
  },
  research_assistant: {
    id: 'research_assistant',
    name: 'Research Assistant',
    description: 'Records results, fetches tools, and keeps the laboratory in order. All around, you think, the best kind of gopher. Produces a small amount of research and discourse, but more importantly boosts the effects of other scientific workers.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'research_lab',
    production: { research: 0.8, discourse: 0.15 },
    consumption: { paper: 0.5 },
    boosts: {
      perWorker: 0.1,
      byTech: {
        research_lab: {
          philosopher: 0.1,
          researcher: 0.1,
          astronomer: 0.05,
        },
      },
    },
  },
  steelsmith: {
    id: 'steelsmith',
    name: 'Steelsmith',
    description: 'Works steel into tools sturdier than iron, for a variety of workers. This is an ongoing effort as tools are continually broken and replaced.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'steelsmith',
    production: {},
    consumption: { steel: 0.42 },
    boosts: {
      perWorker: 0.45,
      byTech: {
        steel_hoe: { farmer: 0.25 },
        steel_axe: { lumberjack: 0.25 },
        steel_chisel: { quarrier: 0.25 },
        // coal miner's already fine; we'll model as the baseline assumption for that job was solid already
        steel_pick: { copper_miner: 0.25, tin_miner: 0.25, iron_miner: 0.25, lime_miner: 0.25, sand_miner: 0.25 },
        steel_machete: { explorer: 0.45 },
        steel_mixer: { concrete_mixer_job: 0.45 },
        steel_kiln: { ceramist: 0.45 },
        steel_press: { paper_maker: 0.45 },
        steel_converter_lining: { steelworker: 0.45 },
        optimized_coal: { coal_miner: 0.075 },
      },
    },
  },
  supply_administrator: {
    id: 'supply_administrator',
    name: 'Supply Administrator',
    description: 'An administrator tasked with keeping the research clubs and academia well supplied with paper to record any and all ideas and data.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'school_supply_depot',
    affectsResources: ['paper', 'research'],
    production: {},
    consumption: { paper: 0.4, discourse: 0.20, manuscript: 0.10 },
    boosts: {
      perWorker: 0.25,
      byTech: {
        school_supply: { paper_maker: 0.20, philosopher: 0.15, scribe: 0.1 },
      },
    },
  },
  zinc_miner: {
    id: 'zinc_miner',
    name: 'Zinc Miner',
    description: 'Digs zinc from scattered deposits. A slow, patient profession.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'zinc_mine',
    // 0.12 zinc/tick → 0.6/s (scattered deposits: slower than copper, tin and coal)
    production: { zinc: 0.08 },
    consumption: ZERO,
  },
  brass_caster: {
    id: 'brass_caster',
    name: 'Brass Caster',
    description: 'Melts copper and zinc into brass ingots, ready for working.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'brass_foundry',
    // 0.2 brass/tick → 1.0/s
    production: { brass: 0.2 },
    consumption: { copper: 0.2, zinc: 0.1 },
  },
  steam_fitter: {
    id: 'steam_fitter',
    name: 'Steam Fitter',
    description: 'Factory workers, building and maintaining the scaffolding for a world of steam machines.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'steam_works',
    steamtech: true,
    production: { steam_parts: 0.10 },
    consumption: { steel: 0.08, coal: 0.2, copper: 0.12, brass: 0.08, bronze: 0.1 },
  },
  steam_engineer: {
    id: 'steam_engineer',
    name: 'Steam Engineer',
    description: 'Keeps steam engines running beside the manufacturers they power. Steam engines are powerful; but they also require significant maintenance in parts, and burn coal at a steep rate. Configure which manufacturers it powers with the wrench; each extra one adds a share of the upkeep.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'steam_engine_house',
    steamtech: true,
    production: {},
    // Intentionally steep cost; it's hard to sustain even a single steam machine effort
    consumption: { coal: 0.6, steam_parts: 0.85 },
    // Each extra target adds 75% of the base consumption.
    targetConfig: { consumptionPerExtraTarget: 0.75 },
    boosts: {
      // Targets set their own rates; perWorker is the 100% most of them get.
      perWorker: 1.0,
      byTech: {
        steam_bronze: { bronze_caster: 1.25 },
        steam_iron: { iron_caster: 1.2 },
        steam_brass: { brass_caster: 1.2 },
        steam_steel: { steelworker: 1.1 },
        steam_concrete: { concrete_mixer_job: 1.15 },
        steam_paper: { paper_maker: 0.8 },
        // Oil: no boost of its own; it lets an oil driller work at all.
        drill_oil: { oil_driller: 0 },
      },
    },
    // Per engineer, a powered job consumes a little less extra than it
    // produces extra.
    consumptiveBoost: {
      byTech: {
        steam_bronze: { bronze_caster: 1.0 },
        steam_iron: { iron_caster: 1.0 },
        steam_steel: { steelworker: 1.0 },
        steam_brass: { brass_caster: 1.0 },
        steam_concrete: { concrete_mixer_job: 1.0 },
        steam_paper: { paper_maker: 0.7 },
        drill_oil: { oil_driller: 0 },
      },
    },
  },
  infuser: {
    id: 'infuser',
    name: 'Oil Infuser',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Steeps oil in the world aether until it holds its shape. Pulls harder on the aether pool than any other job, and works only while enough of it reaches them; the more they capture, the more they make. Needs oil on hand.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'infusion_chamber',
    // Placeholder: the strongest puller. Needs more aether than a diviner, and starts lower.
    aetherPull: 0.012,
    aetherNeed: { need: 0.45, minEfficiency: 0.1, fullMultiple: 3 },
    aetherTech: true,
    aetherScaled: true,
    noTempleBoost: true,
    // Placeholder rates (see `game_design/mana.md`, Infusers). Production is
    // sized so one infuser, competing with a shaman and a diviner for aether,
    // takes about two real days to fill the 1000 cap. Consumption is 5 oil per
    // unit made at full efficiency, and it is paid whenever the job works.
    production: { infused_oil: 0.0042 },
    consumption: { oil: 0.021 },
  },
  steel_infuser: {
    id: 'steel_infuser',
    name: 'Steel Infuser',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Steeps steel in the world aether until it is harder and truer than any forge could make it. Pulls on the aether pool as hard as the oil infuser, and works only while enough of it reaches them; the more they capture, the more they make. Needs steel on hand.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'steel_infusion_hall',
    aetherPull: 0.01,
    aetherNeed: { need: 0.3, minEfficiency: 0.1, fullMultiple: 5 },
    aetherTech: true,
    aetherScaled: true,
    noTempleBoost: true,
    // 1/s on the high end from a natural world pulse; 0.2/s before it stops
    // equates to maybe 6-14 or so infused steel per pulse at 'base' (loop4 elf, 1.15x from faith buy)
    production: { infused_steel: 0.1 },
    consumption: { steel: 0.2 },
  },
  lattice_tuner: {
    id: 'lattice_tuner',
    name: 'Lattice Tuner',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Tunes a lattice of infused material to the standing of your whole world. The greater your current World Influence, the more every infuser makes; the infusers pull and burn no more than before.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'infusion_lattice',
    // Placeholder coefficient: 1 + log10(World Influence) / 50, about 1.24x at 1e12.
    boosts: {
      perWorker: 0,
      worldInfluenceCoef: 0.02,
      byTech: { influenced_infusions: ['infuser', 'steel_infuser'] },
    },
    production: {},
    consumption: {},
  },
  crystallizer: {
    id: 'crystallizer',
    name: 'Crystallizer',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Coaxes the world aether to settle into crystals. The more aether they capture, the more crystals they make; they have no minimum, so even a thin pool yields some. Aether crystals survive time travel.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'crystallization_hall',
    aetherPull: 0.011,
    aetherTech: true,
    noTempleBoost: true,
    aetherProportional: true,
    // Gave ~430 crystals over 1.5hr ish of dedicated effort w/ max employment in first usable loop
    //  aka 29 diffused aether buys
    production: { aether_crystals: 0.012 },
    consumption: {},
  },
  oil_driller: {
    id: 'oil_driller',
    name: 'Oil Driller',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Sinks a steam-driven drill to the pools the diviners found. Works only while a steam engineer powers the drill and a diviner reads the ground, both set with their wrenches; the more aether the diviners capture, the more oil each driller brings up. Oil dissipates in storage.',
    capacity: 0, // set dynamically from buildings
    canDefault: false,
    buildingId: 'steam_drill_derrick',
    steamtech: true,
    poweredBy: ['steam_engineer', 'diviner'],
    // Placeholder rate. 1.0 oil/tick → 5/s at full diviner efficiency.
    production: { oil: 1.0 },
    consumption: ZERO,
  },
};

type JobsDetails = typeof JOBS;
type JobBaseType = keyof JobsDetails;

type JobStatsCompleteMap = {
  [job in JobBaseType]: null | JobStats;
};

/**
 * The stats each job leans on.
 *
 * The primary stat counts fully and the secondary stat counts half, so a
 * job's rate is the base rate times both factors. A job that is missing
 * here is neither helped nor hindered by any stat.
 */
export const JOB_STATS: JobStatsCompleteMap = {
  lumberjack: { primary: 'strength', secondary: 'dexterity' },
  quarrier: { primary: 'strength', secondary: 'constitution' },
  farmer: { primary: 'constitution', secondary: 'wisdom' },
  settler: { primary: 'intelligence', secondary: 'charisma' },
  ceramist: { primary: 'intelligence', secondary: 'dexterity' },
  copper_miner: { primary: 'strength', secondary: 'constitution' },
  tin_miner: { primary: 'dexterity', secondary: 'constitution' },
  bronze_caster: { primary: 'wisdom', secondary: 'constitution' },
  paper_maker: { primary: 'dexterity', secondary: 'intelligence' },
  unemployed: null,
  merchant: null,
  chief: { primary: 'wisdom', secondary: 'charisma' },
  shaman: { primary: 'charisma', secondary: 'wisdom', requires: { stat: 'manaSensitivity', min: REQUIRED_STAT_MINIMUM } },
  'compactor': { primary: 'intelligence', secondary: 'dexterity', requires: { stat: 'faithEfficiency', min: REQUIRED_STAT_MINIMUM } },
  'diviner': { primary: 'wisdom', secondary: 'intelligence', requires: { stat: 'manaSensitivity', min: REQUIRED_STAT_MINIMUM } },
  librarian: null,
  explorer: { primary: 'wisdom', secondary: 'constitution' },
  playwright: { primary: 'charisma', secondary: 'intelligence' },
  iron_miner: { primary: 'strength', secondary: 'constitution' },
  iron_caster: { primary: 'wisdom', secondary: 'constitution' },
  coal_miner: { primary: 'constitution', secondary: 'intelligence' },
  lime_miner: { primary: 'strength', secondary: 'constitution' },
  concrete_mixer_job: { primary: 'wisdom', secondary: 'strength' },
  sand_miner: { primary: 'strength', secondary: 'constitution' },
  glassblower: { primary: 'dexterity', secondary: 'intelligence' },
  astronomer: { primary: 'intelligence', secondary: 'wisdom' },
  brazier_tender: null,
  blacksmith: null,
  philosopher: { primary: 'wisdom', secondary: 'charisma' },
  scribe: { primary: 'dexterity', secondary: 'intelligence' },
  dramaturge: { primary: 'charisma', secondary: 'intelligence' },
  steelworker: { primary: 'wisdom', secondary: 'strength' },
  steelsmith: null,
  salon_host: { primary: 'charisma', secondary: 'wisdom' },
  artist: { primary: 'dexterity', secondary: 'charisma' },
  sculptor: { primary: 'dexterity', secondary: 'strength' },
  artisan: { primary: 'dexterity', secondary: 'intelligence' },
  researcher: { primary: 'intelligence', secondary: 'wisdom' },
  research_assistant: { primary: 'intelligence', secondary: 'dexterity' },
  supply_administrator: null,
  zinc_miner: { primary: 'strength', secondary: 'dexterity' },
  brass_caster: { primary: 'wisdom', secondary: 'constitution' },
  steam_fitter: { primary: 'intelligence', secondary: 'dexterity' },
  steam_engineer: null,
  oil_driller: { primary: 'constitution', secondary: 'intelligence' },
  'crystallizer': { primary: 'wisdom', secondary: 'intelligence', requires: { stat: 'manaSensitivity', min: REQUIRED_STAT_MINIMUM } },
  'infuser': { primary: 'intelligence', secondary: 'wisdom', requires: { stat: 'manaSensitivity', min: REQUIRED_STAT_MINIMUM } },
  'steel_infuser': { primary: 'intelligence', secondary: 'wisdom', requires: { stat: 'manaSensitivity', min: REQUIRED_STAT_MINIMUM } },
  'lattice_tuner': null,
};

/**
 * Building type id → job id mapping, derived from the job catalog.
 *
 * Each completed building of a given type adds 1 capacity to its job.
 */
export const BUILDING_JOB_MAP: Record<BuildingId, string> = Object.fromEntries(
  Object.entries(JOBS)
    .filter(([, job]) => job.buildingId !== null)
    .map(([jobId, job]) => [job.buildingId!, jobId]),
) as Record<BuildingId, string>;

/** The reverse mapping: job id → building type id. */
export const BUILDING_FOR_JOB: Record<string, BuildingId> = Object.fromEntries(
  Object.entries(JOBS)
    .filter(([, job]) => job.buildingId !== null)
    .map(([jobId, job]) => [jobId, job.buildingId!]),
) as Record<string, BuildingId>;

/**
 * The order the jobs are in when a world starts.
 *
 * The player can reorder the jobs, so this is only the starting order.
 */
export const DEFAULT_JOB_ORDER: string[] = Object.keys(JOBS);

/**
 * True when a job is available to the player.
 *
 * A job that belongs to a building is only available once that building
 * has been built. A job without a building is always available.
 */
export const isJobAvailable = (
  jobId: string,
  buildingCounts: Record<string, number>,
): boolean => {
  const buildingId = BUILDING_FOR_JOB[jobId];

  if (!buildingId) {
    return true;
  }

  return (buildingCounts[buildingId] ?? 0) > 0;
};

/**
 * The available jobs, by job id.
 *
 * The Jobs panel shows these, and the order of them is the priority order
 * the player has set.
 */
export const getAvailableJobIds = (
  buildingCounts: Record<string, number>,
  jobIds: string[] = Object.keys(JOBS),
): string[] => jobIds.filter((jobId) => isJobAvailable(jobId, buildingCounts));

/**
 * Normalize a job priority order.
 *
 * Unknown or duplicate job ids are dropped. Jobs that are missing from the
 * order are appended. A job that can be defaulted (settler, unemployed) is
 * always placed at the end, with unemployed last, so the player's priority
 * order covers every meaningful job before the fallback block.
 */
export const normalizeJobOrder = (order: string[] | undefined): string[] => {
  // Start from DEFAULT_JOB_ORDER when no order is given, so a world that
  // never set one still gets the canonical starting order.
  const base: string[] = order && order.length > 0 ? [...order] : [...DEFAULT_JOB_ORDER];

  const known = new Set(Object.keys(JOBS));
  const seen = new Set<string>();
  const result: string[] = [];

  // First pass: keep only non-defaultable jobs in the player's order.
  for (const jobId of base) {
    if (!known.has(jobId) || seen.has(jobId)) {
      continue;
    }

    seen.add(jobId);

    if (!JOBS[jobId]?.canDefault) {
      result.push(jobId);
    }
  }

  // New jobs that were not in the order yet: insert them above the
  // defaultable block (unless they are defaultable themselves).
  for (const jobId of DEFAULT_JOB_ORDER) {
    if (seen.has(jobId)) {
      continue;
    }

    seen.add(jobId);

    if (!JOBS[jobId]?.canDefault) {
      result.push(jobId);
    }
  }

  // The defaultable jobs always go at the end: settler, then unemployed.
  result.push('settler', 'unemployed');

  return result;
};

// Food consumed per population point per tick (0.05 food/s / 5 ticks = 0.01)
export const FOOD_CONSUMPTION_PER_TICK = 0.01;

/**
 * The category of a job's output, as shown by the job-row pill.
 *
 * The pills collapse the resource catalog's four categories plus two
 * special-case roles into the set the player-facing table uses:
 *  - `raw`: the catalog's `rawMaterial`.
 *  - `manufactured`: the catalog's `manufactured`, shaded by `ResourceEntry.tier`.
 *  - `scientific`: the catalog's `metaphysical` (research, maps), plus the
 *    chief, whose research bonus is computed from population rather than a
 *    production rate. Influence resources are not produced as a
 *    pill category, so the dramaturge is a `boost`, not `scientific`.
 *  - `boost`: a job with a `boosts` field that lifts other jobs' rates
 *    instead of producing a resource (the smiths, the dramaturge).
 */
export type JobCategory = 'raw' | 'manufactured' | 'scientific' | 'boost';

/**
 * One pill for a job row: a category and, for manufactured output, the
 * highest tier among the resources of that category the job produces.
 */
export interface JobCategoryPill {
  category: JobCategory;
  /** The highest manufactured tier this job produces (1-based). */
  tier?: number;
}

/**
 * The category pills for a job, derived from its production keys (and, for
 * boosters, its `boosts` field). A job can produce resources of more than
 * one category (the philosopher produces research and discourse), so it can
 * carry more than one pill. Pills are returned in a stable order:
 * raw, manufactured, scientific, boost.
 *
 * The chief is a special case: it has no `production` map (its research
 * bonus is derived from population in the engine, not a per-tick rate), but
 * it is still a science job, so it carries a single `scientific` pill.
 */
export const getJobCategoryPills = (jobId: string): JobCategoryPill[] => {
  const job = JOBS[jobId];
  if (!job) { return []; }

  // The chief's research bonus is computed from population, not a
  // production rate, so the production loop below would miss it. It is a
  // science job by role, so short-circuit to a single scientific pill.
  if (jobId === 'chief') {
    return [{ category: 'scientific' }];
  }

  let hasRaw = false;
  let hasManufactured = false;
  let hasScientific = false;
  let manufacturedTier = 0;

  for (const key of Object.keys(job.production) as ResourceEnum[]) {
    const rate = job.production[key];
    if (rate === undefined || rate <= 0) { continue; }
    const entry = RESOURCES[key];
    if (!entry) { continue; }
    if (entry.category === 'rawMaterial') {
      hasRaw = true;
    } else if (entry.category === 'manufactured') {
      hasManufactured = true;
      if ((entry.tier ?? 0) > manufacturedTier) {
        manufacturedTier = entry.tier ?? 0;
      }
    } else if (entry.category === 'metaphysical') {
      hasScientific = true;
    }
  }

  const pills: JobCategoryPill[] = [];
  if (hasRaw) { pills.push({ category: 'raw' }); }
  if (hasManufactured) {
    const tier = manufacturedTier > 0 ? manufacturedTier : undefined;
    pills.push({ category: 'manufactured', ...(tier !== undefined && { tier }) });
  }
  if (hasScientific) { pills.push({ category: 'scientific' }); }

  // A booster lifts other jobs rather than (only) producing a resource.
  // The smiths produce nothing; the dramaturge produces influence,
  // which is not a pill category, so its only pill is `boost`.
  if (job.boosts) { pills.push({ category: 'boost' }); }

  return pills;
};

/**
 * The jobs that *produce* each resource, keyed by resource id.
 *
 * A static catalog derivation (job production rates are catalog constants),
 * built once at module load. A job is listed under a resource when its
 * `production` map carries a positive rate for it. Consumption-only jobs are
 * not included: the focus highlight is about producers, per the resource-
 * focus design (see ux_design/general-ui.md → Resource focus).
 *
 * Used by the Jobs tab to highlight the rows that produce the hovered
 * resource.
 */
export const JOBS_BY_RESOURCE: ReadonlyMap<ResourceEnum, ReadonlySet<string>> = (() => {
  const map = new Map<ResourceEnum, Set<string>>();
  for (const [jobId, job] of Object.entries(JOBS)) {
    for (const [key, rate] of Object.entries(job.production)) {
      if (!rate || rate <= 0) { continue; }
      const resKey = key as ResourceEnum;
      let set = map.get(resKey);
      if (!set) {
        set = new Set<string>();
        map.set(resKey, set);
      }
      set.add(jobId);
    }
  }

  // The chief's research is computed from population in the engine (not a
  // per-tick production rate), so the loop above misses it. It is a producer
  // of research by role — special-case it in, mirroring getJobCategoryPills.
  const researchSet = map.get('research') ?? new Set<string>();
  researchSet.add('chief');
  if (!map.has('research')) { map.set('research', researchSet); }

  // A resource-boost granter (the librarian) is a multiplier, not a producer,
  // so it has no production rate. It still shapes the boosted resource's
  // rate, so it counts among that resource's jobs for highlighting and the
  // Jobs filter.
  for (const [jobId, job] of Object.entries(JOBS)) {
    const boosted = job.boosts?.resource;
    if (!boosted) { continue; }
    let set = map.get(boosted);
    if (!set) {
      set = new Set<string>();
      map.set(boosted, set);
    }
    set.add(jobId);
  }

  return map;
})();

/**
 * True when a job produces the given resource. A thin lookup over
 * `JOBS_BY_RESOURCE` for callers that want a single boolean rather than the
 * full set.
 */
export const jobProducesResource = (jobId: string, key: ResourceEnum): boolean =>
  JOBS_BY_RESOURCE.get(key)?.has(jobId) ?? false;

/**
 * True when a job *uses* the given resource — produces it, consumes it, or
 * lists it in `affectsResources`.
 *
 * The Jobs-tab resource filter shows every job relevant to a resource, which
 * means both its producers and its consumers (a player filtering by bronze
 * wants to see the bronzesmith that makes it and the brazier_tender that
 * burns it). Consumption is read straight from the catalog entry, since it
 * is a plain per-worker rate with no engine-side derivation.
 */
export const jobUsesResource = (jobId: string, key: ResourceEnum): boolean => {
  if (jobProducesResource(jobId, key)) {return true;}
  if (JOBS[jobId]?.affectsResources?.includes(key)) {return true;}
  const rate = JOBS[jobId]?.consumption[key];

  return rate !== undefined && rate > 0;
};

/** What a resource tab lists: its producer and consumer jobs (a job may be in both) and its buildings. */
export interface ResourceTabEntries {
  /** Jobs that produce or help produce the resource, in the order given. */
  producerJobIds: string[];
  /** Jobs that consume the resource, in the order given. */
  consumerJobIds: string[];
  /** Every job listed under either heading, once. */
  jobIds: string[];
  buildingIds: Set<BuildingId>;
}

const buildTabEntries = (
  visibleJobIds: string[],
  isProducer: (jobId: string) => boolean,
  isConsumer: (jobId: string) => boolean,
): ResourceTabEntries => {
  const producerJobIds = visibleJobIds.filter(isProducer);
  const consumerJobIds = visibleJobIds.filter(isConsumer);
  const jobIds = visibleJobIds.filter((jobId) => isProducer(jobId) || isConsumer(jobId));
  const buildingIds = new Set<BuildingId>();

  for (const jobId of Object.keys(JOBS)) {
    const buildingId = BUILDING_FOR_JOB[jobId];

    if (buildingId && (isProducer(jobId) || isConsumer(jobId))) {
      buildingIds.add(buildingId);
    }
  }

  return { producerJobIds, consumerJobIds, jobIds, buildingIds };
};

/**
 * What the resource tab lists for a resource: the jobs among `visibleJobIds`
 * that produce or help produce it (production, a boost of its rate, or
 * `affectsResources`) and those that consume it, and every building that
 * houses either kind.
 *
 * `visibleJobIds` is the visible job order, so the jobs keep the player's job
 * order and never include a job whose building is not up yet. The buildings
 * come from the whole job catalog instead: a building qualifies by the job it
 * would add, so one that is not built yet is still listed.
 */
export const getResourceTabEntries = (
  key: ResourceEnum,
  visibleJobIds: string[],
): ResourceTabEntries => buildTabEntries(
  visibleJobIds,
  (jobId) => jobProducesResource(jobId, key) || JOBS[jobId]?.affectsResources?.includes(key) === true,
  (jobId) => (JOBS[jobId]?.consumption[key] ?? 0) > 0,
);

/**
 * What the aether tab lists: the `aetherTech` jobs among `visibleJobIds`, all
 * of them consumers of the pool, and every building that houses one, built or
 * not. No job produces aether, so there is no producer list.
 */
export const getAetherTabEntries = (
  visibleJobIds: string[],
): ResourceTabEntries => buildTabEntries(
  visibleJobIds,
  () => false,
  (jobId) => JOBS[jobId]?.aetherTech === true,
);

/**
 * Buildings that carry no merchant job themselves but raise what the
 * merchants can do (the caravanserai adds a trade position per merchant).
 */
export const MERCHANT_BOOST_BUILDINGS: readonly BuildingId[] = ['caravanserai'];

/**
 * What the gold tab lists: the merchant job (when visible in
 * `visibleJobIds`), and the buildings that house merchants or boost their
 * trade positions.
 */
export const getGoldTabEntries = (
  visibleJobIds: string[],
): ResourceTabEntries => {
  const entries = buildTabEntries(visibleJobIds, (jobId) => jobId === 'merchant', () => false);

  for (const id of MERCHANT_BOOST_BUILDINGS) {
    entries.buildingIds.add(id);
  }

  return entries;
};
