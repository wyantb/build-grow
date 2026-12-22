import type { ResourceOptional } from '../types/worldState.js';
import { STORIES } from './story.js';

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
 * chapter of the game: the pacing simulator (see the "Pacing sim model"
 * section of AGENTS.md) measures how long each chapter takes, and the
 * research panel groups its buttons under period headers.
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
  roman: { name: 'Roman Age', order: 4 },
  islamic_golden_age: { name: 'Islamic Golden Age', order: 5 },
  steel: { name: 'Steel Age', order: 6 },
  victorian: { name: 'Victorian Age', order: 7 },
  belle_epoque: { name: 'Belle Époque', order: 8 },
  steam_age: { name: 'Steam Age', order: 9 },
  fusion_age: { name: 'Fusion Age', order: 10 },
} as const;

export type PeriodId = keyof typeof TECH_PERIODS;

/**
 * A single researchable technology.
 *
 * `researchCost` is the research points charged. `materialCost`, when
 * present, is a bill of physical resources charged on top of the
 * research points — the first general use of a material cost on a tech.
 * Reinforcement techs use it (bronze/iron ingots), and any later tech
 * can add one without touching the engine.
 *
 * `grant`, when present, is the inverse: a bill of resources *credited*
 * the instant the tech is researched. Astronomy grants a lump of
 * geo-knowledge so the player can find the second village without first
 * staffing explorers to the threshold. Like `materialCost` it is general,
 * so a later tech can add a grant without touching the engine. The grant
 * is per-research (techs reset on rebirth), and capped resources are
 * clamped to storage.
 *
 * Every entry is validated against this interface by `makeTech`, so an
 * optional field stays truly optional: most techs omit `materialCost`
 * and `grant` and never need to spell them out.
 */
export interface Technology {
  id: string;
  name: string;
  description: string;
  researchCost: number;
  prereqs: string[];
  period: PeriodId;
  materialCost?: ResourceOptional;
  /** Resources credited when the tech is researched. The inverse of `materialCost`. */
  grant?: ResourceOptional;
  /**
   * A tech that is granted by an outside system (a village unlock), never
   * researched in the panel. The catalog and the researchable count skip
   * it, so it never shows a research button; the engine adds it to
   * `researchedTechnologies` when its grant fires.
   */
  grantedOnly?: boolean;
  /**
   * A story beat (its id, see `data/story.ts`) that fires the first time the
   * tech is researched in any loop.
   */
  triggersStory?: string;
  /** A skill (its id, see `data/skills.ts`) the avatar gains when the tech is researched. */
  grantsSkill?: string;
  /**
   * Skills the avatar must know before this tech can be researched or even
   * appears. Skills are permanent (see `data/skills.ts`).
   */
  requiresSkills?: string[];
  /**
   * When set, the tech is shown (disabled, in a distinct style) while the
   * avatar lacks a required skill, instead of being hidden, and this text is
   * the warning in its tooltip. For a skill earned by discovering something
   * in the world: the player should know something is out there to find.
   * Prerequisite techs must still be researched for it to show.
   */
  skillLockedNote?: string;
  /**
   * Equipment the world must wear before this tech can be researched or even
   * appears. Equipment is per-loop gear made at the time travel screen (see
   * `data/equipment.ts`).
   */
  requiresEquipment?: string[];
  /**
   * For an `infinite` tech: the equipment whose copies this world wears cap its
   * level. Level N needs N copies, so the tech stops being offered once the
   * level matches the number worn.
   */
  levelCapEquipment?: string;
  /**
   * Skills that hide this tech once the avatar knows any of them. A tech the
   * avatar has already tried and abandoned stays out of the research panel
   * and cannot be researched in later worlds.
   */
  hiddenBySkills?: string[];
  /**
   * Marks a tech tied to the world's aether. Its research button shows the
   * aether particle effect on its upper-left corner until it is researched.
   */
  aetherTech?: boolean;
  /**
   * Marks a steam-engine tech. Its research button shows the steam particle
   * effect on its upper-left corner until it is researched. Same name as the
   * job flag.
   */
  steamtech?: boolean;
  /**
   * Marks a faith or monument tech. Its research button shows the divine
   * light effect on its upper-left corner until it is researched.
   */
  divinetech?: boolean;
  /**
   * A tech with purchase levels: it can be bought again after the first time.
   * Level N costs `researchCost × scaleFactor^(N-1)`. It counts as researched
   * from level 1, so prerequisites are unaffected. Levels live on the world
   * (`techLevels`) and reset with it; Instinctive Memory only ever offers and
   * queues level 1.
   */
  infinite?: boolean;
  /** The cost multiplier per level of an `infinite` tech, applied to its research and its `materialCost`. */
  scaleFactor?: number;
}

/**
 * Identity helper that checks a tech entry against the `Technology`
 * interface at definition site. Keeps optional fields optional without
 * a `typeof TECHNOLOGIES` derivation that would force every entry to
 * spell out every optional field.
 */
const makeTech = <T extends Technology>(tech: T): T => tech;

export const TECHNOLOGIES = {
  clay_making: makeTech({
    id: 'clay_making',
    name: 'Clay Making',
    description: 'We have learned to shape clay into useful objects.',
    researchCost: 40,
    prereqs: [],
    period: 'neolithic',
  }),
  shamanist_mana_rituals: makeTech({
    id: 'shamanist_mana_rituals',
    name: 'Shamanist Aether Rituals',
    description: 'Shamans perform rites that inspire greater contributions from your people, especially towards the construction of monuments. Adds a single hut for their home and ritual space.',
    researchCost: 10,
    prereqs: [],
    requiresSkills: ['shamanism'],
    aetherTech: true,
    period: 'neolithic',
  }),
  grain_silo: makeTech({
    id: 'grain_silo',
    name: 'Grain Silo',
    description: 'Store food for your people.',
    researchCost: 80,
    prereqs: ['clay_making'],
    period: 'neolithic',
  }),
  hierarchy: makeTech({
    id: 'hierarchy',
    name: 'Hierarchy',
    description: 'The chief helps keep us organized and harnesses ideas for the greater good.',
    researchCost: 50,
    prereqs: [],
    period: 'neolithic',
  }),
  paper_making: makeTech({
    id: 'paper_making',
    name: 'Paper Making',
    description: 'Press wood pulp into sheets for writing and record-keeping.',
    researchCost: 95,
    prereqs: [],
    period: 'neolithic',
    requiresSkills: ['research_skill'],
  }),
  writing: makeTech({
    id: 'writing',
    name: 'Writing',
    description: 'Record knowledge on paper and other durable forms. Librarians further multiply research output.',
    researchCost: 150,
    prereqs: ['paper_making'],
    period: 'neolithic',
  }),
  farm_houses: makeTech({
    id: 'farm_houses',
    name: 'Farm Houses',
    description: 'Adds housing and room for a second farmer to every farm. Learn the joys of a short commute by living at work!',
    researchCost: 350,
    prereqs: [],
    period: 'neolithic',
  }),
  mining: makeTech({
    id: 'mining',
    name: 'Mining',
    description: 'Dig deeper into the earth to find valuable ores.',
    researchCost: 250,
    prereqs: [],
    period: 'bronze',
  }),
  bronze_alloy: makeTech({
    id: 'bronze_alloy',
    name: 'Bronze Alloy',
    description: 'Combine copper and tin to create a stronger metal.',
    researchCost: 280,
    prereqs: ['clay_making', 'mining'],
    period: 'bronze',
  }),
  bronze_reinforcement: makeTech({
    id: 'bronze_reinforcement',
    name: 'Bronze Reinforcement',
    description: 'Reinforce your sheds with stronger materials, allowing them to hold more and different types of goods. New sheds now cost bronze to build.',
    researchCost: 300,
    materialCost: { bronze: 135 },
    prereqs: ['bronze_alloy'],
    period: 'bronze',
  }),
  bronze_hoe: makeTech({
    id: 'bronze_hoe',
    name: 'Bronze Hoe',
    description: 'Bronze-tipped hoes make farming more productive. Requires a bronzesmith.',
    researchCost: 450,
    prereqs: ['writing', 'bronze_alloy'],
    period: 'bronze',
  }),
  bronze_axe: makeTech({
    id: 'bronze_axe',
    name: 'Bronze Axe',
    description: 'Bronze axes fell trees faster. Requires a bronzesmith.',
    researchCost: 500,
    prereqs: ['writing', 'bronze_alloy'],
    period: 'bronze',
  }),
  bronze_chisel: makeTech({
    id: 'bronze_chisel',
    name: 'Bronze Chisel',
    description: 'Bronze chisels carve stone with ease. Requires a bronzesmith.',
    researchCost: 550,
    prereqs: ['writing', 'bronze_alloy'],
    period: 'bronze',
  }),
  bronze_pick: makeTech({
    id: 'bronze_pick',
    name: 'Bronze Pick',
    description: 'Bronze picks mine copper and tin more efficiently. Requires a bronzesmith.',
    researchCost: 600,
    prereqs: ['writing', 'bronze_alloy'],
    period: 'bronze',
  }),
  exploration: makeTech({
    id: 'exploration',
    name: 'Exploration',
    description: 'There may be peoples, or rich resourceful areas, on this planet. Surely, we can find them with some effort.',
    researchCost: 650,
    prereqs: ['hierarchy', 'mining'],
    period: 'late_bronze',
  }),
  bronze_machete: makeTech({
    id: 'bronze_machete',
    name: 'Bronze Machete',
    description: 'Our explorers will need tools to function effectively.',
    researchCost: 750,
    prereqs: ['exploration'],
    period: 'late_bronze',
  }),
  bronze_crucible: makeTech({
    id: 'bronze_crucible',
    name: '(FP) Bronze Crucible',
    description: 'Boosted by your knowledge, bronze production is stronger than ever. Bronze-lined crucibles and tongs speed the casters at the kiln. Requires a bronzesmith.',
    researchCost: 750,
    prereqs: ['bronze_alloy'],
    period: 'bronze',
    requiresSkills: ['bronze_forging'],
  }),
  trading: makeTech({
    id: 'trading',
    name: 'Trading',
    description: 'Open formal trade with outsider villages. Markets and caravanserais may be built once a village is friendly.',
    researchCost: 845,
    prereqs: ['exploration'],
    period: 'late_bronze',
  }),
  drama: makeTech({
    id: 'drama',
    name: 'Drama',
    description: 'Stage written works for the people. Playwrights produce plays, the foundation of cultural influence.',
    researchCost: 700,
    prereqs: ['writing'],
    period: 'late_bronze',
  }),
  iron_mining: makeTech({
    id: 'iron_mining',
    name: 'Iron Mining',
    description: 'Sink deeper shafts to reach iron ore, far below the copper and tin deposits.',
    researchCost: 1000,
    prereqs: ['mining', 'bronze_pick'],
    period: 'iron',
  }),
  iron_smelting: makeTech({
    id: 'iron_smelting',
    name: 'Iron Smelting',
    description: 'Smelt iron ore in fierce heat to produce workable iron — a tougher metal than bronze.',
    researchCost: 1200,
    prereqs: ['iron_mining', 'bronze_alloy'],
    period: 'iron',
  }),
  iron_reinforcement: makeTech({
    id: 'iron_reinforcement',
    name: 'Iron Reinforcement',
    description: 'Reinforce your sheds with stronger materials, allowing them to hold more and different types of goods. New sheds now cost iron to build.',
    researchCost: 1100,
    materialCost: { iron: 135 },
    prereqs: ['iron_smelting'],
    period: 'iron',
  }),
  iron_hoe: makeTech({
    id: 'iron_hoe',
    name: 'Iron Hoe',
    description: 'Iron-tipped hoes till the soil faster than bronze. Requires a blacksmith.',
    researchCost: 1000,
    prereqs: ['iron_smelting', 'writing'],
    period: 'iron',
  }),
  iron_axe: makeTech({
    id: 'iron_axe',
    name: 'Iron Axe',
    description: 'Iron axes fell trees faster than bronze. Requires a blacksmith.',
    researchCost: 1100,
    prereqs: ['iron_smelting', 'writing'],
    period: 'iron',
  }),
  iron_chisel: makeTech({
    id: 'iron_chisel',
    name: 'Iron Chisel',
    description: 'Iron chisels carve stone faster than bronze. Requires a blacksmith.',
    researchCost: 1200,
    prereqs: ['iron_smelting', 'writing'],
    period: 'iron',
  }),
  iron_pick: makeTech({
    id: 'iron_pick',
    name: 'Iron Pick',
    description: 'Iron picks mine copper, tin, and iron more efficiently. Requires a blacksmith.',
    researchCost: 1300,
    prereqs: ['iron_smelting', 'writing'],
    period: 'iron',
  }),
  iron_machete: makeTech({
    id: 'iron_machete',
    name: 'Iron Machete',
    description: 'Iron machetes equip explorers better than bronze, and a blacksmith at work can satisfy the explorer gate. Requires a blacksmith.',
    researchCost: 1450,
    prereqs: ['iron_smelting', 'exploration'],
    period: 'iron',
  }),
  iron_kiln: makeTech({
    id: 'iron_kiln',
    name: 'Iron Kiln',
    description: 'Iron-reinforced kilns fire clay faster and hotter. Requires a blacksmith.',
    researchCost: 1100,
    prereqs: ['iron_smelting', 'clay_making'],
    period: 'iron',
  }),
  iron_press: makeTech({
    id: 'iron_press',
    name: 'Iron Press',
    description: 'Iron-geared presses squeeze wood pulp into paper more efficiently. Requires a blacksmith.',
    researchCost: 1150,
    prereqs: ['iron_smelting', 'paper_making'],
    period: 'iron',
  }),
  iron_bellows: makeTech({
    id: 'iron_bellows',
    name: '(FP) Iron Bellows',
    description: 'Boosted by your knowledge, iron ingot production is stronger than ever. Iron-fitted bellows keep the smelters hotter for longer. Requires a blacksmith.',
    researchCost: 1450,
    prereqs: ['iron_smelting'],
    period: 'iron',
    requiresSkills: ['iron_forging'],
  }),
  philosophy: makeTech({
    id: 'philosophy',
    name: 'Philosophy',
    description: 'Lovers of wisdom gather to debate, and in the process gain true knowledge.',
    researchCost: 1000,
    prereqs: ['writing', 'drama'],
    period: 'iron',
  }),
  masonry: makeTech({
    id: 'masonry',
    name: 'Masonry',
    description: 'Cut limestone and burn it into lime, then mix it with stone and water to set concrete that hardens like rock. Unlocks the limestone quarry and the concrete mixer.',
    researchCost: 1300,
    prereqs: ['iron_chisel'],
    period: 'roman',
  }),
  urbanism: makeTech({
    id: 'urbanism',
    name: 'Urbanism',
    description: 'Stack homes four stories high with concrete and clay. Unlocks the Insula, a dense residential block that houses four people.',
    researchCost: 1200,
    prereqs: ['farm_houses', 'iron_chisel', 'masonry', 'philosophy'],
    period: 'roman',
  }),
  patronage_system: makeTech({
    id: 'patronage_system',
    name: 'Patronage System',
    description: 'Wealthy patrons fund the workshops and academies, expanding their capacity. Unlocks the Patronize line of follow-on research.',
    researchCost: 1400,
    prereqs: ['urbanism'],
    period: 'roman',
  }),
  manuscript_binding: makeTech({
    id: 'manuscript_binding',
    name: 'Manuscript Binding',
    description: 'Bind the recorded debates of philosophers into durable codices. Unlocks the Scriptorium and the scribe.',
    researchCost: 1500,
    prereqs: ['patronage_system'],
    period: 'islamic_golden_age',
  }),
  patronize_library: makeTech({
    id: 'patronize_library',
    name: 'Patronize Library',
    description: 'A patron endows every library, adding 100 to its research storage.',
    researchCost: 1600,
    prereqs: ['patronage_system'],
    period: 'roman',
  }),
  patronize_paper_makers: makeTech({
    id: 'patronize_paper_makers',
    name: 'Patronize Paper Makers',
    description: 'A patron funds a second paper maker at every paper mill.',
    researchCost: 2500,
    prereqs: ['patronage_system'],
    period: 'roman',
  }),
  patronize_academia: makeTech({
    id: 'patronize_academia',
    name: 'Patronize Academia',
    description: 'A patron endows every academia, adding 250 to its research storage.',
    researchCost: 3000,
    prereqs: ['patronage_system'],
    period: 'roman',
  }),
  reinforced_concrete_shed: makeTech({
    id: 'reinforced_concrete_shed',
    name: 'Reinforced Concrete Shed',
    description: 'Cast sheds in reinforced concrete. Every shed gains concrete and glass storage, and holds still more of everything it already stored. New sheds cost concrete to build, and the village can raise 25 of them.',
    researchCost: 3000,
    materialCost: { concrete: 50 },
    prereqs: ['iron_reinforcement', 'urbanism', 'masonry'],
    period: 'roman',
  }),
  drama_guild: makeTech({
    id: 'drama_guild',
    name: 'Drama Guild',
    description: 'A formal guild of dramaturges stages manuscripts as living culture. Unlocks the Drama Guild and lifts playwright productivity.',
    researchCost: 3500,
    prereqs: ['drama', 'manuscript_binding'],
    period: 'islamic_golden_age',
  }),
  dramatic_culture: makeTech({
    id: 'dramatic_culture',
    name: 'Dramatic Culture',
    description: 'The dramaturge\'s craft spreads through the scriptorium and paper mill, lifting scribe and paper maker productivity.',
    researchCost: 3750,
    prereqs: ['drama_guild'],
    period: 'islamic_golden_age',
  }),
  glassblowing: makeTech({
    id: 'glassblowing',
    name: 'Glassblowing',
    description: 'Melt silica sand and blow it into glass — lenses, vessels, and windows. Unlocks the sand quarry, the glassworks, and the glassblower.',
    researchCost: 3500,
    prereqs: ['masonry'],
    period: 'roman',
  }),
  astronomy: makeTech({
    id: 'astronomy',
    name: 'Astronomy',
    description: 'The Islamic Golden Age capstone; your people use this to understand, and to orient your monuments to the skies above. Gives a small lump sum of map knowledge on unlocking. Unlocks the Observatory and the astronomer.',
    researchCost: 4000,
    prereqs: ['masonry', 'manuscript_binding'],
    period: 'islamic_golden_age',
    grant: { geo_knowledge: 350 },
  }),
  monuments: makeTech({
    id: 'monuments',
    name: 'Monuments',
    description: 'Build grand monuments and temples as an expression of your power and people\'s skills. Unlocks monuments, built progressively from the City Center.',
    researchCost: 5000,
    prereqs: ['astronomy'],
    period: 'islamic_golden_age',
    requiresSkills: ['faith_instinct'],
    skillLockedNote: 'You need to explore and discover something; your people are stuck, and refusing to do more complex work.',
    divinetech: true,
  }),
  shamanist_expansion_1: makeTech({
    id: 'shamanist_expansion_1',
    name: 'Shamanist Rituals II',
    description: 'More of your people are inspired and prepared to perform the rites of a shaman.',
    researchCost: 9500,
    prereqs: ['monuments', 'shamanist_mana_rituals'],
    period: 'islamic_golden_age',
    aetherTech: true,
  }),
  coal_mining: makeTech({
    id: 'coal_mining',
    name: 'Coal Mining',
    description: 'With your preparations to build great monuments complete, you seek out more efficient sources of high heat; coal would fit the bill.',
    researchCost: 4500,
    prereqs: ['monuments'],
    period: 'steel',
    requiresSkills: ['inspiring_faith'],
  }),
  steel_production: makeTech({
    id: 'steel_production',
    name: 'Steel Production',
    description: 'With the Bessemer Converter and the steelworker, you can improve yet more your people\'s processes. After affirming your will, they have no resistance to building these technologies.',
    researchCost: 9500,
    prereqs: ['coal_mining'],
    period: 'steel',
    requiresSkills: ['inspiring_faith', 'steel'],
  }),
  steel_hoe: makeTech({
    id: 'steel_hoe',
    name: 'Steel Hoe',
    description: 'Steel-edged hoes turn the soil faster than iron. Requires a steelsmith.',
    researchCost: 10000,
    prereqs: ['steel_production', 'iron_hoe'],
    period: 'steel',
  }),
  steel_press: makeTech({
    id: 'steel_press',
    name: 'Steel Press',
    description: 'Steel-geared presses function more reliably, and support more weight to press out moisture. Requires a steelsmith to keep in working order.',
    researchCost: 10500,
    prereqs: ['steel_production', 'iron_press'],
    period: 'steel',
  }),
  steel_machete: makeTech({
    id: 'steel_machete',
    name: 'Steel Machete',
    description: 'Steel machetes cut explorers a faster path through the wild. Requires a steelsmith.',
    researchCost: 10500,
    prereqs: ['steel_production', 'iron_machete'],
    period: 'steel',
  }),
  steel_axe: makeTech({
    id: 'steel_axe',
    name: 'Steel Axe',
    description: 'Steel axes fell trees faster than iron. Requires a steelsmith.',
    researchCost: 11500,
    prereqs: ['steel_production', 'iron_axe'],
    period: 'steel',
  }),
  steel_chisel: makeTech({
    id: 'steel_chisel',
    name: 'Steel Chisel',
    description: 'Steel chisels carve stone faster than iron. Requires a steelsmith.',
    researchCost: 12500,
    prereqs: ['steel_production', 'iron_chisel'],
    period: 'steel',
  }),
  steel_pick: makeTech({
    id: 'steel_pick',
    name: 'Steel Pick',
    description: 'Steel picks bite deeper into copper, tin, iron, lime and sand. Requires a steelsmith.',
    researchCost: 13500,
    prereqs: ['steel_production', 'iron_pick'],
    period: 'steel',
  }),
  steel_kiln: makeTech({
    id: 'steel_kiln',
    name: 'Steel Clay Kiln',
    description: 'Steel-banded kilns fire clay at hotter, more controlled temperatures, for more productivity. Requires a steelsmith to maintain the kilns in good order.',
    researchCost: 16500,
    prereqs: ['steel_production', 'iron_kiln'],
    period: 'steel',
  }),
  steel_mixer: makeTech({
    id: 'steel_mixer',
    name: 'Steel Mixer',
    description: 'Steel-bladed mixers set concrete faster than old methods. Requires a steelsmith to maintain the mixer blades.',
    researchCost: 18500,
    prereqs: ['steel_production', 'masonry'],
    period: 'steel',
  }),
  steel_converter_lining: makeTech({
    id: 'steel_converter_lining',
    name: '(FP) Converter Lining',
    description: 'Boosted by your knowledge, steel production is stronger than ever. Steel-plated linings let the converter run hotter and longer. Requires a steelsmith.',
    researchCost: 18500,
    prereqs: ['steel_production'],
    period: 'steel',
    requiresSkills: ['steel_forging'],
  }),
  steel_infuser: makeTech({
    id: 'steel_infuser',
    name: 'Steel Infuser',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'What Srivijaya taught you of the aether works on steel too. Unlocks the Steel Infusion Hall, its steel infuser and infused steel. Steel infusers pull as hard on the aether pool as oil infusers do. Each further level allows one more hall.',
    // TODO BRIAN: placeholder research cost.
    researchCost: 20_000,
    prereqs: ['steel_production'],
    period: 'steel',
    requiresSkills: ['mana_knowledge'],
    infinite: true,
    scaleFactor: 2.5,
    aetherTech: true,
  }),
  infused_warehouses: makeTech({
    id: 'infused_warehouses',
    name: 'Infused Warehouses',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Frame your sheds in infused steel, and they become true warehouses. Every warehouse holds a little more of everything, and gains room for coal, zinc, lime, sand, steel, brass, steam parts and infused steel.',
    researchCost: 40_000,
    materialCost: { infused_steel: 125 },
    prereqs: ['steel_infuser'],
    period: 'steel',
  }),
  salon: makeTech({
    id: 'salon',
    name: 'Salon',
    description: 'Open your parlors to wit and argument, fuelled by exotic beany stimulants. Unlocks the Salon and its host.',
    researchCost: 9500,
    prereqs: ['monuments'],
    requiresSkills: ['inspiring_faith'],
    period: 'victorian',
  }),
  diviner_dedication: makeTech({
    id: 'diviner_dedication',
    name: 'Diviner Dedication',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Your staff hums when the right villager holds it. Dedicate your people to reading the unknown: unlocks the Scrying Pavilion and the diviner, who draws on the world aether to sharpen the work of astronomers, explorers and the miners of rare ores. Each further level allows one more Scrying Pavilion.',
    researchCost: 15_000,
    materialCost: { scientific_influence: 20_000_000 },
    prereqs: ['salon'],
    period: 'victorian',
    requiresEquipment: ['proto_diviners_staff'],
    infinite: true,
    scaleFactor: 2.5,
    aetherTech: true,
  }),
  divination_heavens: makeTech({
    id: 'divination_heavens',
    name: 'Divine the Heavens',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Diviners read the sky and the far horizon, sharpening astronomers and explorers. Switch it on with the diviner\'s wrench.',
    // TODO BRIAN: placeholder research cost.
    researchCost: 17500,
    prereqs: ['diviner_dedication'],
    period: 'belle_epoque',
    aetherTech: true,
  }),
  divination_deep: makeTech({
    id: 'divination_deep',
    name: 'Divine the Deep',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Diviners read the ground, sharpening the miners of copper, tin, iron, coal and zinc. Switch it on with the diviner\'s wrench.',
    // TODO BRIAN: placeholder research cost.
    researchCost: 20000,
    prereqs: ['diviner_dedication'],
    period: 'belle_epoque',
    aetherTech: true,
  }),
  learned_society: makeTech({
    // rb2 brian threshold: comfortably hit 15.38k w/ this; started at 12.15k
    // rb3 observation: really gunning for a lot of production co-produced with monu1, I hit 9.82k in research cap; 15% research cap boost brings this in range then steel can be done pre-monument
    //   (even before librarian)
    id: 'learned_society',
    name: 'Learned Society',
    description: 'Some of your people have taken to styling themselves as gentlemen scholars, generalists of the Victorian age studying all around them. The best have formed their own research clubs, where research efforts are focused towards ever more ends.',
    researchCost: 11250,
    prereqs: ['monuments'],
    requiresSkills: ['inspiring_faith'],
    period: 'victorian',
  }),
  painting: makeTech({
    id: 'painting',
    name: 'Painting',
    description: 'With a freshly revitalized culture, your people are ready to create their own art. Some have expressed an interest in finer pieces of painting.',
    researchCost: 13750,
    prereqs: ['salon'],
    period: 'victorian',
  }),
  sculpture: makeTech({
    id: 'sculpture',
    name: 'Sculpture',
    description: 'With a freshly revitalized culture, your people are ready to create their own art. Some have expressed an interest in works of sculpture.',
    researchCost: 13750,
    prereqs: ['salon'],
    period: 'victorian',
  }),
  research_lab: makeTech({
    // rb2 brian threshold: hit 23.6k w/ this; started at 15.38k
    //  (17 lib, 7 academy, 2 observatory, 8 research club, 7 research lab; only 1/17 librarian)
    //  (observatory glass limited; lab academy; research club uncapped)
    //  (academy can get another due to painter/sculptor studio boost)
    //  (product inf and culture inf can both be primaried; with a passably natural allocation to both I got +1.6ish k)
    // also good research/s; bump some research costs for steel/victorian line
    id: 'research_lab',
    name: 'Research Lab',
    description: 'Research labs - bastions of research, built near academias to encourage cross-pollination of ideas. Research assistants will find work here.',
    researchCost: 15000,
    prereqs: ['learned_society'],
    period: 'victorian',
  }),
  salon_theatre: makeTech({
    id: 'salon_theatre',
    name: 'Theatre Audience',
    description: 'With salons encouraging a flourishing of ideas, theatres find a greater audience, and can employ more playwrights.',
    researchCost: 17500,
    prereqs: ['salon'],
    period: 'victorian',
  }),
  urban_rowhomes: makeTech({
    id: 'urban_rowhomes',
    name: 'Urban Rowhomes',
    description: 'Replace your old basic huts with improved, more spacious rowhomes in the growing urban core.',
    researchCost: 18000,
    prereqs: ['monuments', 'steel_production'],
    requiresSkills: ['inspiring_faith'],
    period: 'victorian',
  }),
  medicine: makeTech({
    id: 'medicine',
    name: 'Medicine',
    description: 'A sign of the times; we know enough to source and make some useful medicines. Your people live healthier lives: births come faster, and every person makes slightly more discoveries.',
    researchCost: 21000,
    prereqs: ['research_lab', 'salon_theatre', 'steel_production'],
    period: 'victorian',
  }),
  shamanist_expansion_2: makeTech({
    id: 'shamanist_expansion_2',
    name: 'Shamanist Rituals III',
    description: 'Yet more of your people are inspired and prepared to perform the rites of a shaman.',
    researchCost: 45000,
    prereqs: ['medicine', 'shamanist_expansion_1'],
    period: 'victorian',
    aetherTech: true,
  }),
  academic_organization: makeTech({
    id: 'academic_organization',
    name: 'Academic Organization',
    description: 'Increasingly organized by specialized experts, your society looks toward more organization to pursue ever greater goals. Does nothing by itself, but opens the way for schools, the stage and professional expeditions.',
    researchCost: 27500,
    prereqs: ['steel_press', 'medicine', 'research_lab'],
    period: 'belle_epoque',
  }),
  school_supply: makeTech({
    id: 'school_supply',
    name: 'School Supply Network',
    description: 'A dedicated supply function keeps scriptoria and academies stocked. Unlocks the School Supply Depot and the supply administrator.',
    researchCost: 19500,
    prereqs: ['academic_organization'],
    period: 'belle_epoque',
  }),
  dramatic_works: makeTech({
    id: 'dramatic_works',
    name: 'Dramatic Works',
    description: 'Dramaturges work in more forms of art, lifting painters and sculptors to new excellence and production.',
    researchCost: 21000,
    prereqs: ['academic_organization'],
    period: 'belle_epoque',
  }),
  professional_explorers: makeTech({
    id: 'professional_explorers',
    name: 'Professional Explorers',
    description: 'Expeditions and their captains become a proper trained and managed profession, with a lodge at every Explorer\'s Guild to house supporting staff. Explorers triple their map-making, but now require paper to document their discoveries.',
    researchCost: 22500,
    prereqs: ['academic_organization'],
    period: 'belle_epoque',
  }),
  electricity: makeTech({
    id: 'electricity',
    name: 'Electricity',
    description: 'Electricity - the great generalized backbone of modern society. You\'ll need to demonstrate small scale power generation to your people, but once you\'ve got it all proven out and set, it\'ll really unlock your ability to research.',
    researchCost: 25000,
    prereqs: ['professional_explorers'],
    period: 'belle_epoque',
    hiddenBySkills: ['electric_useless'],
    // Electricity fails: the avatar keeps the lesson, a hidden skill that
    // hides the tech from now on and opens the zinc line.
    triggersStory: STORIES.electricity.id,
    grantsSkill: 'electric_useless',
  }),
  zinc_supply: makeTech({
    id: 'zinc_supply',
    name: 'Zinc Supply',
    description: 'Electricity was a dead end, but the zinc dug up for its batteries is not. Unlocks the Zinc Mine and its miner, and the Brass Foundry and its caster, who alloy copper and zinc into brass.',
    researchCost: 22500,
    prereqs: ['professional_explorers'],
    period: 'belle_epoque',
    requiresSkills: ['electric_useless'],
  }),
  artisans: makeTech({
    id: 'artisans',
    name: 'Artisans',
    description: 'Zinc and brass fittings, a stage for every craft: your people turn their hands to fine curios. Unlocks the Artisan Workshop and its artisan, and reveals the Temple of the Muse.',
    researchCost: 30000,
    prereqs: ['zinc_supply', 'dramatic_works'],
    period: 'belle_epoque',
  }),
  influence_compaction: makeTech({
    id: 'influence_compaction',
    name: 'Influence Compaction',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'The device the gnomes maintained taught you to press influence into something denser. Unlocks the Compactor Hut and the compactor, and the compaction project in the City Center. Each further level allows one more Compactor Hut.',
    researchCost: 25_000,
    prereqs: ['monuments'],
    period: 'belle_epoque',
    requiresSkills: ['faith_production_knowledge'],
    infinite: true,
    scaleFactor: 2.5,
    divinetech: true,
  }),
  steam_parts: makeTech({
    id: 'steam_parts',
    name: 'Steam Parts',
    description: 'If electricity won\'t work, you must make do with steam power. Unlocks the Steam Works and its fitters, who turn a variety of metals into powerful parts for steam driven machines.',
    researchCost: 23500,
    prereqs: ['zinc_supply'],
    steamtech: true,
    period: 'steam_age',
  }),
  steam_engine: makeTech({
    id: 'steam_engine',
    name: 'Steam Engine',
    description: 'The engine of a steam-powered world. Unlocks the Steam Engine House and its engineer, who burn coal and use steam parts to power your city. Powerful, and extremely costly to keep running; you\'re not sure how or if you can support the supply chain for it with few people.',
    researchCost: 23500,
    prereqs: ['steam_parts'],
    steamtech: true,
    period: 'steam_age',
  }),
  steam_bronze: makeTech({
    id: 'steam_bronze',
    name: 'Steam-Driven Bronze Casting',
    description: 'Steam bellows and rollers support the bronze casters. Lets the steam engineer hypercharge bronze casters.',
    researchCost: 24000,
    prereqs: ['steam_engine', 'bronze_alloy'],
    steamtech: true,
    period: 'steam_age',
  }),
  steam_iron: makeTech({
    id: 'steam_iron',
    name: 'Steam-Driven Iron Smelting',
    description: 'Steam-blown furnaces smelt iron faster. Lets the steam engineer hypercharge iron smelters.',
    researchCost: 25000,
    prereqs: ['steam_engine', 'iron_smelting'],
    steamtech: true,
    period: 'steam_age',
  }),
  steam_paper: makeTech({
    id: 'steam_paper',
    name: 'Steam-Driven Paper Mills',
    description: 'Steam-driven pulpers and presses dry and turn out paper faster. Lets the steam engineer hypercharge paper makers.',
    researchCost: 26000,
    prereqs: ['steam_engine', 'paper_making'],
    steamtech: true,
    period: 'steam_age',
  }),
  steam_concrete: makeTech({
    id: 'steam_concrete',
    name: 'Steam-Driven Concrete Mixing',
    description: 'Steam-turned drums mix concrete without the need for rest. Lets the steam engineer hypercharge concrete mixers.',
    researchCost: 27000,
    prereqs: ['steam_engine', 'masonry'],
    steamtech: true,
    period: 'steam_age',
  }),
  steam_steel: makeTech({
    id: 'steam_steel',
    name: 'Steam-Driven Steelmaking',
    description: 'Steam-driven blowers feed the converter a stronger blast of air through molten iron. Lets the steam engineer hypercharge steelworkers.',
    researchCost: 28000,
    prereqs: ['steam_engine', 'steel_production'],
    steamtech: true,
    period: 'steam_age',
  }),
  optimized_coal: makeTech({
    id: 'optimized_coal',
    name: 'Optimized Coal Mines',
    description: 'Recognizing that coal is a key input into all your productive efforts, you invest significant efforts in improving your coal mines with steel tools. Requires a steelsmith.',
    researchCost: 29000,
    prereqs: ['professional_explorers', 'steam_steel'],
    period: 'steam_age',
  }),
  steam_brass: makeTech({
    id: 'steam_brass',
    name: 'Steam-Driven Brass Casting',
    description: 'Steam-driven stirrers work zinc into copper before it boils away. Lets the steam engineer hypercharge brass casters.',
    researchCost: 30000,
    prereqs: ['steam_engine', 'zinc_supply'],
    steamtech: true,
    period: 'steam_age',
  }),
  divination_oil: makeTech({
    // NOTE: in brian's save, deep into loop4, I hit 55k research cap w/o academia and research labs quite maxed out yet. stretchy but possible
    //  58.2k with first 2 temples to 2, all buildings built
    id: 'divination_oil',
    name: 'Divine for Oil',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Diviners read the ground for what lies far below the ore: pools of oil. Switch it on with the diviner\'s wrench; an oil driller works only with a diviner and a steam engineer both powering it. The better the aether reaching the diviners, the more oil each driller pulls.',
    researchCost: 42500,
    prereqs: ['professional_explorers', 'steam_engine', 'divination_deep'],
    period: 'fusion_age',
    aetherTech: true,
    triggersStory: STORIES.divineOil.id,
    grantsSkill: 'knows_oil_dissipates',
  }),
  drill_oil: makeTech({
    id: 'drill_oil',
    name: 'Drill for Oil',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Now that the diviners know where it lies, sink a steam-driven drill to reach it. Unlocks the Steam Drill Derrick, its oil driller and the oil they bring up, and lets the steam engineer power the drillers. Oil dissipates quickly in storage.',
    researchCost: 35000,
    prereqs: ['divination_oil'],
    period: 'fusion_age',
    steamtech: true,
  }),
  aether_infusion: makeTech({
    id: 'aether_infusion',
    name: 'Aether Infusion',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'What you learned of the aether lets you steep oil in it until it holds its shape. Unlocks the Infusion Chamber, its infuser and infused oil. Infusers pull hard on the aether pool and need a lot of it, so they starve the shaman and diviner.',
    // TODO BRIAN: placeholder research cost.
    researchCost: 40000,
    prereqs: ['drill_oil'],
    period: 'fusion_age',
    requiresSkills: ['mana_knowledge'],
    aetherTech: true,
  }),
  influenced_infusions: makeTech({
    id: 'influenced_infusions',
    name: 'Influenced Infusions',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'The people of Atlantis taught you how the standing of a whole world can be worked into what you infuse. Unlocks the Infusion Lattice and its lattice tuner, who make every infuser more productive the greater your current World Influence. Each further level allows one more lattice.',
    researchCost: 55_000,
    prereqs: ['aether_infusion'],
    period: 'fusion_age',
    requiresSkills: ['informed_infusion'],
    infinite: true,
    scaleFactor: 2.5,
    aetherTech: true,
  }),
  secure_energy_storage: makeTech({
    id: 'secure_energy_storage',
    name: 'Secure Energy Storage',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Tanks of infused steel and concrete, built to hold infused oil safely in bulk. Unlocks the Oil Tank.',
    // TODO BRIAN: placeholder research cost.
    researchCost: 45_000,
    prereqs: ['steel_infuser', 'aether_infusion'],
    period: 'fusion_age',
  }),
  aether_crystallization: makeTech({
    id: 'aether_crystallization',
    name: 'Aether Crystallization',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'The Aether Crystallizer you carry lets your people settle the world aether into stone. Unlocks the Crystallization Hall, its crystallizers and aether crystals. Each level allows one more hall, and needs one more Aether Crystallizer worn this loop.',
    researchCost: 52500,
    prereqs: ['divination_oil'],
    period: 'fusion_age',
    requiresSkills: ['mana_knowledge'],
    requiresEquipment: ['aether_crystallizer'],
    levelCapEquipment: 'aether_crystallizer',
    infinite: true,
    scaleFactor: 2,
    aetherTech: true,
  }),
  rocketry: makeTech({
    id: 'rocketry',
    name: 'Rocketry',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Infused steel, infused oil and steam enough to lift a life off the world. Unlocks the rocket project in the City Center: an engine, a chassis, a cockpit, a landing pad and a fuel tank, built one stage at a time.',
    // TODO BRIAN: placeholder research cost; may be able to push
    researchCost: 55_000,
    prereqs: ['drill_oil', 'secure_energy_storage', 'steel_infuser'],
    period: 'fusion_age',
    triggersStory: STORIES.rocketStudy.id,
  }),
};

export type TechnologyId = keyof typeof TECHNOLOGIES;
export type TechnologyEntry = Technology;

const technologyEntries = Object.values(TECHNOLOGIES) as TechnologyEntry[];
const technologiesById = new Map(technologyEntries.map((t) => [t.id, t]));

export const getTechnology = (id: TechnologyId | string): TechnologyEntry | undefined => technologiesById.get(id as TechnologyId);

/** The factor a tech's costs (research and material) are multiplied by at a level: 1 for a one-shot tech. */
export const getTechCostFactorAtLevel = (tech: TechnologyEntry, level: number): number =>
  tech.infinite ? (tech.scaleFactor ?? 1) ** Math.max(0, level - 1) : 1;

/**
 * The research cost of buying a tech at a level (1 is the first purchase). A
 * one-shot tech always costs `researchCost`; an `infinite` tech multiplies it
 * by `scaleFactor` for each level after the first.
 */
export const getTechCostAtLevel = (tech: TechnologyEntry, level: number): number =>
  tech.researchCost * getTechCostFactorAtLevel(tech, level);
