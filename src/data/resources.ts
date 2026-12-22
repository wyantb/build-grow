/**
 * The resource catalog.
 *
 * Every physical resource the engine tracks lives here with its market and
 * rarity metadata. The ResourceSchema in worldState.ts is derived from this
 * map, so adding a resource only requires one entry.
 *
 * INVARIANT (game_design/resources.md): manufactured resources should have
 * a higher baseFactor and baseRarity than the raw materials they come from.
 */

/**
 * Where a resource comes from. `aetherManufactured` is the infusers' output:
 * it behaves like `manufactured` everywhere (see `isManufacturedCategory`)
 * except the Faith productivity buys and the challenge production reward,
 * which leave it out.
 */
export type ResourceCategory = 'rawMaterial' | 'manufactured' | 'aetherManufactured' | 'metaphysical' | 'influence';

/** Whether a category is a manufactured one: `manufactured` or `aetherManufactured`. */
export const isManufacturedCategory = (category: ResourceCategory | undefined): boolean =>
  category === 'manufactured' || category === 'aetherManufactured';

/**
 * A single catalogued resource.
 *
 * `unlocksTech` is a tech id (a string), kept loose rather than typed to
 * `TechnologyId` so this module does not import from technologies.ts —
 * that import would close a type cycle (Technology → ResourceOptional →
 * ResourceEnum → typeof RESOURCES → TechnologyId → Technology). The id is
 * validated at runtime by the engine's researched-tech lookup.
 */
export interface ResourceEntry {
  capped: boolean;
  name: string;
  /**
   * The resource's icon: `<author folder>/<icon name>`, the path of an SVG
   * under `src/assets/icons/` without the extension. The folder names the
   * game-icons.net author, so the About & Credits list is derived from it.
   */
  icon: string;
  description: string;
  baseFactor: number;
  baseRarity: number;
  tradeable: boolean;
  category: ResourceCategory;
  /**
   * The progression tier of a manufactured resource, 1-based. Higher tiers
   * are later-game products refined from lower ones: clay/paper/bronze are
   * tier 1, iron/concrete/glass/plays are tier 2, discourse tier 3,
   * manuscript tier 4. Only meaningful for `manufactured` resources; the
   * job-row pill shades by tier to show how advanced a job's output is.
   * Omitted (or 0) on non-manufactured resources.
   */
  tier?: number;
  /**
   * A bookkeeping resource the player never sees: no panel row, no tooltip
   * line, no job filter. Jobs and villages still read and write it.
   */
  hidden?: boolean;
  /** The job that produces this resource, for informational display. */
  production: string | null;
  /** Tech that must be researched before the resource is visible. */
  unlocksTech: string | null;
  /**
   * Skills (ids) the player must all know before the resource is visible in
   * the resource panel. Combined with `unlocksTech`, both must hold.
   */
  requiresSkills?: readonly string[];
  /**
   * Skills (ids) any one of which reveals the resource, as an alternative to
   * `unlocksTech`. When a resource has a tech or these skills, it is visible
   * if the tech is researched or any of the skills is known.
   */
  revealedBySkills?: readonly string[];
  /**
   * A village id. The resource is hidden until that village is friendly, the
   * `revealedByTech` tech is researched, or the player holds the Trade Partner
   * Faith buy for it.
   */
  revealedByVillage?: string;
  /** A tech id that also reveals a `revealedByVillage` resource. */
  revealedByTech?: string;
  /**
   * When set, producing this resource also generates the named influence
   * resource: one unit of influence per baseFactor of this resource
   * produced. The generic tick logic reads this flag, so a job that
   * co-produces influence only declares the physical resource it makes;
   * the influence is derived from the realized production amount.
   *
   * Typed as a plain string (not ResourceEnum) to avoid the type cycle
   * ResourceEntry → makeResource → RESOURCES → ResourceEnum → ResourceEntry,
   * which widens ResourceEnum to string and breaks inference across the
   * codebase. The engine narrows it to ResourceEnum at the read site.
   *
   * A plain string sends all of the influence to one resource. A record
   * splits it by share (shares sum to 1), e.g. discourse feeds both the
   * cultural and scientific chains half and half. Read it through
   * `getProductionInfluenceShares`.
   */
  productionInfluence?: string | Readonly<Record<string, number>>;
  /**
   * Seconds for the stock to lose half of what it holds. An unstable resource
   * dissipates while it sits in storage: each tick the stock is scaled by
   * `0.5 ^ (1 / (halfLifeSeconds × ticksPerSecond))`. The decay acts on the
   * stock as a whole, so no per-batch bookkeeping is kept. Omitted for a
   * stable resource.
   */
  halfLifeSeconds?: number;
  /**
   * The least an unstable resource loses each tick (while any is held), so a
   * small stock drains to nothing instead of shrinking forever. Only
   * meaningful with `halfLifeSeconds`.
   */
  minDecayPerTick?: number;
}

/**
 * The influence targets a resource co-produces and each target's share of the
 * influence (one unit of influence per baseFactor produced, times the share).
 * Empty when the resource does not co-produce influence.
 */
export function getProductionInfluenceShares(entry: ResourceEntry): Array<[string, number]> {
  const flag = entry.productionInfluence;
  if (!flag) {return [];}
  if (typeof flag === 'string') {return [[flag, 1]];}

  return Object.entries(flag);
}

/**
 * Identity helper that checks a resource entry against the `ResourceEntry`
 * interface at definition site, so optional fields stay optional without a
 * `typeof RESOURCES` derivation.
 */
const makeResource = <T extends ResourceEntry>(entry: T): T => entry;

/** All resources the engine tracks. */
export const RESOURCES = {
  /** The medium of exchange; never traded on the market. */
  gold: makeResource({
    capped: false,
    name: 'Gold',
    icon: 'delapouite/coins-pile',
    description: 'The medium of exchange. Spent and earned, never bought or sold.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'metaphysical',
    production: null,
    unlocksTech: 'exploration',
    revealedBySkills: ['merchant_expertise'],
  }),
  /** Accumulates from per-person research; used to unlock technologies. */
  research: makeResource({
    capped: true,
    name: 'Research',
    icon: 'lorc/bubbling-flask',
    description: 'Accumulates from everyday discoveries. Used to unlock technologies.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'metaphysical',
    production: null,
    unlocksTech: null,
  }),
  /** Grown by farmers; consumed by every person. */
  food: makeResource({
    capped: true,
    name: 'Food',
    icon: 'lorc/wheat',
    description: 'Keeps your population fed. A shortage stalls growth.',
    baseFactor: 0.25,
    baseRarity: 0.5,
    tradeable: true,
    category: 'rawMaterial',
    production: 'farmer',
    unlocksTech: null,
  }),
  /** The basic building material, harvested by lumberjacks. */
  wood: makeResource({
    capped: true,
    name: 'Wood',
    icon: 'delapouite/log',
    description: 'The basic building material. Used for construction of many buildings.',
    baseFactor: 0.45,
    baseRarity: 1,
    tradeable: true,
    category: 'rawMaterial',
    production: 'lumberjack',
    unlocksTech: null,
  }),
  /** Mined from quarries; the other basic building material. */
  stone: makeResource({
    capped: true,
    name: 'Stone',
    icon: 'lorc/stone-block',
    description: 'Mined for sturdy buildings, clay, and other earthen projects.',
    baseFactor: 0.65,
    baseRarity: 1,
    tradeable: true,
    category: 'rawMaterial',
    production: 'quarrier',
    unlocksTech: null,
  }),
  /** Mined by copper miners; a raw material for bronze. */
  copper: makeResource({
    capped: true,
    name: 'Copper',
    icon: 'delapouite/wire-coil',
    description: 'A reddish metal mined from deep deposits. Used in alloys for tools.',
    baseFactor: 2.5,
    baseRarity: 3,
    tradeable: true,
    category: 'rawMaterial',
    production: 'copper_miner',
    unlocksTech: 'mining',
  }),
  /** Mined by tin miners; a rarer raw material for bronze. */
  tin: makeResource({
    capped: true,
    name: 'Tin',
    icon: 'lorc/metal-disc',
    description: 'A soft, silver-white metal. Rare deposits make it prized. Used in alloys for tools.',
    baseFactor: 3.25,
    baseRarity: 4,
    tradeable: true,
    category: 'rawMaterial',
    production: 'tin_miner',
    unlocksTech: 'mining',
  }),
  /** Mined from deep deposits; the raw material for iron. */
  iron_ore: makeResource({
    capped: true,
    name: 'Iron',
    icon: 'faithtoken/ore',
    description: 'A heavy, dark ore dug from deep deposits. Can be cast into ingots for iron toolmaking.',
    baseFactor: 2.75,
    baseRarity: 3,
    tradeable: true,
    category: 'rawMaterial',
    production: 'iron_miner',
    unlocksTech: 'iron_mining',
  }),
  /**
   * Coal, a steel-age fuel.
   *
   * Dug by coal miners at the coal mine. Its `unlocksTech` (`coal_mining`)
   * gates the resource's visibility the same way iron's does.
   */
  coal: makeResource({
    capped: true,
    name: 'Coal',
    icon: 'delapouite/coal-pile',
    description: 'A black, combustible rock dug from seams beneath the hills. Burns far hotter than wood — the first step toward steel.',
    baseFactor: 3,
    baseRarity: 3,
    tradeable: true,
    category: 'rawMaterial',
    production: 'coal_miner',
    unlocksTech: 'coal_mining',
  }),
  /** Mined by zinc miners; a raw material for brass. */
  zinc: makeResource({
    capped: true,
    name: 'Zinc',
    icon: 'lorc/metal-scales',
    description: 'A bluish-white metal dug from scattered deposits. When alloyed with copper, it makes brass.',
    baseFactor: 3,
    baseRarity: 3.5,
    tradeable: true,
    category: 'rawMaterial',
    production: 'zinc_miner',
    unlocksTech: 'zinc_supply',
  }),
  /** Mined from limestone quarries; the raw material for concrete. */
  lime: makeResource({
    capped: true,
    name: 'Lime',
    icon: 'delapouite/powder-bag',
    description: 'Limestone cut from deep quarries and burned to quicklime. The raw material for concrete.',
    baseFactor: 2.75,
    baseRarity: 3,
    tradeable: true,
    category: 'rawMaterial',
    production: 'lime_miner',
    unlocksTech: 'masonry',
  }),
  /** Mined from sand quarries; the raw material for glass. */
  sand: makeResource({
    capped: true,
    name: 'Sand',
    icon: 'delapouite/sand-castle',
    description: 'Silica-rich sand dug from pits. The raw material for glass.',
    baseFactor: 1.75,
    baseRarity: 2,
    tradeable: true,
    category: 'rawMaterial',
    production: 'sand_miner',
    unlocksTech: 'glassblowing',
  }),
  /** Shaped by ceramists from stone; used for pottery and other wares. */
  clay: makeResource({
    capped: true,
    name: 'Clay',
    icon: 'delapouite/clay-brick',
    description: 'Shaped into pottery and other useful wares.',
    baseFactor: 3,
    baseRarity: 2,
    tradeable: true,
    category: 'manufactured',
    tier: 1,
    production: 'ceramist',
    unlocksTech: 'clay_making',
  }),
  /** Pressed from wood pulp; used for writing and record-keeping. */
  paper: makeResource({
    capped: true,
    name: 'Paper',
    icon: 'lorc/papers',
    description: 'Sheets pressed from processed wood pulp. The foundation of literacy and a strong organizing tool for knowledge.',
    baseFactor: 2.25,
    baseRarity: 1.5,
    tradeable: true,
    category: 'manufactured',
    tier: 1,
    production: 'paper_maker',
    unlocksTech: 'paper_making',
  }),
  /** Cast from copper and tin; a strong alloy for tools and weapons. */
  bronze: makeResource({
    capped: true,
    name: 'Bronze Ingot',
    icon: 'lorc/metal-bar',
    description: 'A strong alloy of copper and tin. Superior to either metal alone, and used for tools.',
    baseFactor: 8.25,
    baseRarity: 5,
    tradeable: true,
    category: 'manufactured',
    tier: 1,
    production: 'bronze_caster',
    unlocksTech: 'bronze_alloy',
  }),
  /** Smelted from iron ore; a tough metal for stronger tools. */
  iron: makeResource({
    capped: true,
    name: 'Iron Ingot',
    icon: 'lorc/anvil',
    description: 'A tough metal smelted from iron ore. Harder than bronze and the basis for stronger tools.',
    baseFactor: 9.5,
    baseRarity: 5,
    tradeable: true,
    category: 'manufactured',
    tier: 2,
    production: 'iron_caster',
    unlocksTech: 'iron_smelting',
  }),
  /** Made from iron ingots and coal; a steel-age metal. */
  steel: makeResource({
    capped: true,
    name: 'Steel Ingot',
    icon: 'delapouite/metal-plate',
    description: 'Iron refined with coal into a harder, tougher metal. The basis for sturdy, precise tools.',
    baseFactor: 24,
    baseRarity: 6,
    tradeable: true,
    category: 'manufactured',
    tier: 3,
    production: 'steelworker',
    unlocksTech: 'steel_production',
  }),
  /** Cast from copper and zinc; the metal of valves, gauges and fittings. */
  brass: makeResource({
    capped: true,
    name: 'Brass Ingot',
    icon: 'delapouite/melting-metal',
    description: 'A bright, workable alloy of copper and zinc. The metal of valves, gauges, and fittings; so too of beautiful artisanal crafts.',
    baseFactor: 12,
    baseRarity: 5.5,
    tradeable: true,
    category: 'manufactured',
    tier: 1,
    production: 'brass_caster',
    unlocksTech: 'zinc_supply',
  }),
  /** Fitted from steel, copper and brass; the parts of every steam engine. */
  steam_parts: makeResource({
    capped: true,
    name: 'Steam Parts',
    icon: 'lorc/cog',
    description: 'Boiler plate, tubing, valves, gauges, tanks and more; ready to be fitted into a steam engine.',
    baseFactor: 85,
    baseRarity: 7,
    tradeable: true,
    category: 'manufactured',
    tier: 4,
    production: 'steam_fitter',
    unlocksTech: 'steam_parts',
  }),
  /** Mixed from lime and stone; a building material that sets like rock. */
  concrete: makeResource({
    capped: true,
    name: 'Concrete',
    icon: 'delapouite/concrete-bag',
    description: 'A pourable mix of lime, stone and water that hardens into rock. The foundation of monumental building.',
    baseFactor: 8.5,
    baseRarity: 5,
    tradeable: true,
    category: 'manufactured',
    tier: 2,
    production: 'concrete_mixer',
    unlocksTech: 'masonry',
  }),
  /** Blown by glassblowers from sand; a precious manufactured material. */
  glass: makeResource({
    capped: true,
    name: 'Glass',
    icon: 'delapouite/glass-ball',
    description: 'Silica melted and blown into lenses, vessels, and windows. A precious classical material.',
    baseFactor: 10.5,
    baseRarity: 5,
    tradeable: true,
    category: 'manufactured',
    tier: 2,
    production: 'glassblower',
    unlocksTech: 'glassblowing',
  }),
  /** Written by playwrights; the raw material of cultural influence. */
  plays: makeResource({
    capped: true,
    name: 'Plays',
    icon: 'lorc/drama-masks',
    description: 'Written works performed for the people. The foundation of cultural influence.',
    baseFactor: 6.5,
    baseRarity: 3,
    tradeable: true,
    category: 'manufactured',
    tier: 2,
    production: 'playwright',
    unlocksTech: 'drama',
    productionInfluence: 'cultural_influence',
  }),
  /**
   * Discourse, generated by philosophers alongside their research.
   *
   * The second output of the Academia: philosophers debate and produce
   * discourse, the raw material the Scriptorium will bind into
   * manuscripts. Capped and tech-gated behind philosophy, with a small
   * base storage so a lone philosopher can work.
   */
  discourse: makeResource({
    capped: true,
    name: 'Discourse',
    icon: 'delapouite/chat-bubble',
    description: 'The recorded debates of philosophers. The raw material the Scriptorium binds into manuscripts.',
    baseFactor: 12,
    baseRarity: 6,
    tradeable: false,
    category: 'manufactured',
    tier: 3,
    production: 'philosopher',
    unlocksTech: 'philosophy',
    // Discourse feeds both chains: half cultural, half scientific influence.
    productionInfluence: { cultural_influence: 0.5, scientific_influence: 0.5 },
  }),
  /**
   * Manuscripts, bound by scribes from discourse and paper.
   *
   * The Scriptorium's output: a bound codex of recorded debates. Capped
   * and tech-gated behind manuscript_binding, with a small base storage.
   */
  manuscript: makeResource({
    capped: true,
    name: 'Manuscript',
    icon: 'delapouite/scroll-quill',
    description: 'A bound codex of recorded debates. The durable form of discourse, kept in libraries and academies.',
    baseFactor: 33,
    baseRarity: 7,
    tradeable: true,
    category: 'manufactured',
    tier: 4,
    production: 'scribe',
    unlocksTech: 'manuscript_binding',
    productionInfluence: 'scientific_influence',
  }),
  /** Bought from the second village; no job grows it. */
  coffee: makeResource({
    capped: true,
    name: 'Coffee',
    icon: 'delapouite/coffee-beans',
    description: 'Roasted beans from far away; reproducing the conditions for them will be difficult. Regardless, you don\'t know why, but people like it and it fuels late night conversations like nothing else.',
    baseFactor: 16.5,
    baseRarity: 5,
    tradeable: true,
    category: 'rawMaterial',
    production: null,
    unlocksTech: null,
    revealedByVillage: 'village-2',
    revealedByTech: 'salon',
  }),
  /** Drilled by oil drillers; unstable until a stabilization tech exists, so it dissipates in storage. */
  oil: makeResource({
    capped: true,
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    name: 'Oil',
    icon: 'skoll/oil-drum',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Crude oil drawn from deep reservoirs. Unstable: with no means to stabilize it, it dissipates from storage.',
    baseFactor: 9,
    baseRarity: 5,
    tradeable: false,
    category: 'rawMaterial',
    production: 'oil_driller',
    unlocksTech: 'drill_oil',
    halfLifeSeconds: 10,
    minDecayPerTick: 0.001,
  }),
  /** Oil an infuser has steeped in aether; stable, so it keeps. */
  infused_oil: makeResource({
    capped: true,
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    name: 'Infused Oil',
    icon: 'lorc/chemical-drop',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Oil steeped in aether until it holds its shape. Unlike raw oil it does not dissipate.',
    // Five oil per unit (see the infuser), at 1.5x the oil's value with margin.
    baseFactor: 70,
    baseRarity: 8,
    tradeable: false,
    category: 'aetherManufactured',
    tier: 4,
    production: 'infuser',
    unlocksTech: 'aether_infusion',
  }),
  /** Steel a steel infuser has steeped in aether; stable, so it keeps. */
  infused_steel: makeResource({
    capped: true,
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    name: 'Infused Steel',
    icon: 'lorc/anvil-impact',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Steel steeped in aether until it is harder and truer than any forge could make it. The stuff of tanks and warehouses that hold a great deal.',
    // Placeholder: eight steel per unit (see the steel infuser), at 1.5x the steel's value.
    baseFactor: 290,
    baseRarity: 9,
    tradeable: false,
    category: 'aetherManufactured',
    tier: 4,
    production: 'steel_infuser',
    unlocksTech: 'steel_infuser',
  }),
  painting: makeResource({
    capped: true,
    name: 'Painting',
    icon: 'caro-asercion/easel',
    description: 'Canvases of various design that carry your visionary culture into the home and beyond the village.',
    baseFactor: 35,
    baseRarity: 8,
    tradeable: false,
    category: 'manufactured',
    tier: 4,
    production: 'artist',
    unlocksTech: 'painting',
    productionInfluence: 'cultural_influence',
  }),
  sculpture: makeResource({
    capped: true,
    name: 'Terracotta',
    icon: 'delapouite/stone-bust',
    description: 'Figures, beautiful pottery, tiles and more, made in fired clay that carry your culture into the home and beyond the village.',
    baseFactor: 50,
    baseRarity: 8,
    tradeable: false,
    category: 'manufactured',
    tier: 4,
    production: 'sculptor',
    unlocksTech: 'sculpture',
    productionInfluence: 'cultural_influence',
  }),
  curios: makeResource({
    capped: true,
    name: 'Curios',
    icon: 'delapouite/glowing-artifact',
    description: 'Beautiful pieces for your people. They carry your culture into every room.',
    // Clears the 1.5x manufactured-value floor over its inputs with a modest
    // margin; its influence is baseFactor per unit, so it stays below the
    // painting and sculpture jobs' per-worker influence.
    baseFactor: 48,
    baseRarity: 8,
    tradeable: false,
    category: 'manufactured',
    tier: 4,
    production: 'artisan',
    unlocksTech: 'artisans',
    productionInfluence: 'cultural_influence',
  }),
  /** Accumulated by explorers; measures how much of the world is known. */
  geo_knowledge: makeResource({
    capped: false,
    name: 'Maps',
    icon: 'lorc/treasure-map',
    description: 'Surveys of the world around us and nearby resources. Perhaps we\'ll find something interesting.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'metaphysical',
    production: 'explorer',
    unlocksTech: 'exploration',
  }),
  /**
   * Seconds of divining the diviners have done this loop. A hidden, uncapped
   * uncapped bookkeeping resource: working diviners produce it, and a village that
   * needs divination to be found reads it as a pile of resources that must be
   * present. It is never shown.
   */
  divination_time: makeResource({
    capped: false,
    hidden: true,
    name: 'Divination Time',
    icon: 'lorc/crystal-ball',
    description: 'Time spent reading the unknown.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'metaphysical',
    production: 'diviner',
    unlocksTech: null,
  }),
  /**
   * Aether crystals, formed by crystallizers from the aether they capture.
   * Uncapped, and carried through time travel: the player spends them on the
   * time travel screen for a starting aether floor in the next loop.
   */
  aether_crystals: makeResource({
    capped: false,
    name: 'Aether Crystals',
    icon: 'lorc/crystal-cluster',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Aether settled into stone. They survive time travel, and can be spent before a loop begins to leave a little aether in the world that never fades.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'metaphysical',
    production: 'crystallizer',
    unlocksTech: 'aether_crystallization',
  }),
  /**
   * Cultural influence, generated from plays.
   *
   * A true accrued influence resource: it resets each rebirth. It promotes
   * outsider villages to friendly relations and is one of the three
   * components of World Influence (see `world_influence`).
   */
  cultural_influence: makeResource({
    capped: false,
    name: 'Cultural Influence',
    icon: 'delapouite/ancient-columns',
    description: 'The reach of your civilization\'s culture. Promotes outsider villages to friendly; a component of World Influence.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'influence',
    production: null,
    unlocksTech: null,
    requiresSkills: ['faith_instinct'],
  }),
  /**
   * Production influence, accrued from saturated production.
   *
   * A true accrued influence resource: it resets each rebirth. When a
   * capped raw-material or manufactured resource is still produced past
   * its cap, the discarded overflow becomes `overflow × baseFactor` of
   * this resource, scaled by the accrual multiplier. A component of
   * World Influence.
   */
  production_influence: makeResource({
    capped: false,
    name: 'Production Influence',
    icon: 'lorc/gears',
    description: 'Influence accrued by the sheer productivity of your people, building faith in your leadership. A component of World Influence.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'influence',
    production: null,
    unlocksTech: null,
    requiresSkills: ['faith_instinct'],
  }),
  /**
   * Scientific influence, accrued from saturated research.
   *
   * A true accrued influence resource: it resets each rebirth. When
   * research is capped but still generating, the discarded overflow
   * becomes `overflow × SCIENTIFIC_INFLUENCE_FACTOR` of this resource,
   * scaled by the accrual multiplier. A component of World Influence.
   */
  scientific_influence: makeResource({
    capped: false,
    name: 'Scientific Influence',
    icon: 'lord-berandas/microscope',
    description: 'Science inspires faith, influence - all is proper in this universe. Promotes outsider villages to friendly, like cultural influence; a component of World Influence.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'influence',
    production: null,
    unlocksTech: null,
    requiresSkills: ['faith_instinct'],
  }),
  /**
   * Aetheric influence, the mana counterpart of the other influence resources.
   *
   * An accrued influence resource that resets each rebirth. Every job that
   * pulls aether from the pool earns it: `AETHERIC_INFLUENCE_PER_AETHER` per
   * unit of aether actually drawn, scaled by the influence accrual
   * multiplier. It is visible once the avatar knows both Faith Instinct and
   * Mana Instinct.
   */
  aetheric_influence: makeResource({
    capped: false,
    name: 'Aetheric Influence',
    icon: 'lorc/magic-swirl',
    description: 'Influence accrued with the execution of aetheric works. A component of World Influence.',
    // for mana itself :sweat-smile:, not influence
    //description: 'Aristotle is redeemed; this planet has power infused in the Aether. Making use of it is not easy.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'influence',
    production: null,
    unlocksTech: null,
    requiresSkills: ['faith_instinct', 'mana_knowledge'],
  }),
  /**
   * World Influence, the compounding prestige layer (Pillar D).
   *
   * A *derived* influence resource — not accrued tick by tick. It is the
   * sum of the four accrued influence resources at the moment it is read:
   * `cultural_influence + production_influence + scientific_influence +
   * aetheric_influence`.
   * It resets each rebirth; only its history snapshots (taken at each
   * rebirth) survive, on `prestige.influenceHistory`, and those drive the
   * production boost and the accrual multiplier for future worlds.
   */
  world_influence: makeResource({
    capped: false,
    name: 'World Influence',
    icon: 'lorc/world',
    description: 'Influence from the momentum of YOUR thriving world. Derived from cultural, production, scientific, and other influences. Resets each loop; its history compounds into boosts in subsequent loops.',
    baseFactor: 0,
    baseRarity: 0,
    tradeable: false,
    category: 'influence',
    production: null,
    unlocksTech: null,
    requiresSkills: ['faith_instinct'],
  }),
};

export type ResourceEnum = keyof typeof RESOURCES;

export const RESOURCE_DISPLAY_ORDER: ResourceEnum[] = Object.keys(RESOURCES) as ResourceEnum[];

/** Represents a tally of 0 for all resources */
export const EMPTY_RESOURCE_BASE: Resource = Object.fromEntries(Object.keys(RESOURCES).map(k => [k, 0])) as Resource;

/**
 * Resources that have a storage cap (and a capped display in the UI).
 *
 * Derived from the catalog: every key whose entry has `capped: true`. The
 * `makeResource` helper preserves each entry's literal `capped` value, so the
 * mapped-type filter narrows to exactly the capped keys — flipping a
 * resource's `capped` flag in the catalog updates this union with no manual
 * list to keep in sync.
 */
export type CappedResource = {
  [K in ResourceEnum]: typeof RESOURCES[K] extends { capped: true } ? K : never;
}[ResourceEnum];

/** Runtime array of capped resource keys, derived from the RESOURCES catalog. */
export const CAPPED_RESOURCES: CappedResource[] = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.capped)
  .map(([key]) => key as CappedResource);

export type Resource = { [K in ResourceEnum]: number };
/** A resource record where omitted fields default to 0 at runtime. */
export type ResourceOptional = Partial<Record<ResourceEnum, number>>;

/** Fill a partial resource object with 0 for every missing key. */
export function fillResource(partial: ResourceOptional): Resource {
  const result = {} as Resource;
  for (const key of Object.keys(RESOURCES) as ResourceEnum[] as ResourceEnum[]) {
    result[key] = partial[key] ?? 0;
  }

  return result;
}

/** The tradable resources (those that can be bought or sold at market). */
export const MARKET_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.tradeable)
  .map(([key]) => key);

/** Raw materials: harvested or gathered directly from the world. */
export const RAW_MATERIAL_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.category === 'rawMaterial')
  .map(([key]) => key);

/** Manufactured resources: crafted from raw materials (the aether-manufactured ones included). */
export const MANUFACTURED_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => isManufacturedCategory(r.category))
  .map(([key]) => key);

/** Aether-manufactured resources: the infusers' output. They take no Faith productivity or challenge boost. */
export const AETHER_MANUFACTURED_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.category === 'aetherManufactured')
  .map(([key]) => key);

/** Metaphysical resources, such as research or faith */
export const METAPHYSICAL_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.category === 'metaphysical' && !r.hidden)
  .map(([key]) => key);

/** Influence resources: influence-type (reset each rebirth) prestige currencies. */
export const INFLUENCE_RESOURCES = (
  Object.entries(RESOURCES) as [ResourceEnum, ResourceEntry][]
)
  .filter(([, r]) => r.category === 'influence')
  .map(([key]) => key);
