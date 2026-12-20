# Technology

Every living person in your city makes small discoveries as part of their
daily life. These discoveries accumulate as **research**, a resource that
builds over time and unlocks new buildings, jobs, and civilization upgrades.

The tech catalog lives in `src/data/technologies.ts`; it is the source of
truth for individual techs, costs and prereqs. This doc covers the shape of
the tech tree: its eras, what each era feels like, and what the player has
done to get there. It deliberately does not list every tech.

## Per-person research generation

Each species produces a small, fixed amount of research per person per
tick, regardless of employment:

| Species | Research / tick |
|---------|----------------:|
| Human   | 0.020           |
| Elf     | 0.022           |
| Gnome   | 0.024           |

This means research grows proportionally with your population. At the
start, with 5 humans, you produce 0.100 research per tick (0.500 per
second).

## Research storage

Research is capped by the **City Library**, a facility that comes with the
City Center. The starting cap is 200 research. Libraries, academias,
patronage techs, monuments and Faith buys raise it. Research is clamped to
its cap at the end of every tick, and research past the cap is not wasted:
it becomes scientific influence (see `rebirth.md`).

Research cost is the main pacing lever: each era's techs cost roughly what
the research cap of that era can hold, so raising the cap is the real gate.

## Period tags

Every tech carries a `period` naming its era, ordered by `TECH_PERIODS`. A
tech's period is never earlier than any prereq's period (enforced by a
Vitest invariant), so each period is a chapter of the game.
Eras may overlap for the player: nothing gates a period on finishing the one
before it. The Research
panel groups buttons under period headers, and the pacing simulator
(`AGENTS.md`, "Pacing sim model") uses the tags to measure chapter length.

## The eras

Cost ranges are research points and approximate; check the catalog for
exact numbers.

### Neolithic (~40-350)
*Vibe:* settling down. Cheap, fast, obvious techs that give the player their
first tools and storage: clay, silos, paper, a chief, farm houses.
*Assumes:* nothing; the player has a handful of people and a few huts.

A skill can gate a tech: **Shamanist Aether Rituals** (10 research, Neolithic)
is hidden until the avatar knows the `shamanism` skill, which the Faith buy
Foundation - Shamanist Aether Rituals grants. It unlocks the Shaman Hut (see
`game_design/mana.md`).

### Bronze Age (~150-600)
*Vibe:* metal and writing. Mining, writing, bronze alloying, the first
shed reinforcement, and the **tool splits**: one tech per job that a
bronzesmith turns into a boost for that job.
*Assumes:* a library, a steady paper supply, and copper and tin coming in.
Research and bronze upkeep are the bottleneck.

### Late Bronze Age (~650-850)
*Vibe:* looking outward. Exploration, the bronze machete, trading, and
drama open the world map, villages, markets and the first cultural output.
*Assumes:* bronze tools running and a surplus of research storage. This is
the era that finds and befriends village 1.

### Iron Age (~1000-1450)
*Vibe:* the second metal tier. Iron mining and smelting, a second tool
split (stronger, blacksmith-forged), cross-era boosts for older jobs
(kiln, press), iron shed reinforcement, and philosophy.
*Assumes:* a working bronze economy, a blacksmith, and enough research
storage for four-digit techs (academias help).

### Roman Age (~1200-3500)
*Vibe:* civic building. Masonry and concrete, urbanism and dense housing,
glassblowing, and the patronage chain (capacity multipliers for libraries,
paper mills and academias).
*Assumes:* several libraries and academias, and sand and glass production
for the next era's Observatory bill.

### Islamic Golden Age (~1500-9500)
*Vibe:* scholarship and capstones. Manuscript binding and the drama guild,
then the capstones: **Astronomy** (the first-loop chapter's gate; it grants
geo-knowledge for village 2) and **Monuments**, with Shamanist Rituals II
after them. A few mid-priced techs lead into two very expensive capstones.
*Assumes:* the cultural chain running and sand and glass production for the
Observatory and monument bills.

Monuments is gated by a **skill** (Faith Instinct, earned by discovering
village 2) as well as prereqs, and shows in a locked style until then;
see "Skill gates" below. Finishing a monument opens the first time travel.

### Steel Age (~4500-12750)
*Vibe:* the post-monument frontier. Coal, then steel and the steelsmith's
tool split. These are researched in later lives: they need the skills a
finished monument (Inspiring Faith) and a Faith buy (Steel) grant, so the
player has time traveled at least once.
Steel Production (9500) unlocks the Steel Furnace and the steelworker.
The steel tool techs follow, 10000 to 12500: `steel_hoe`→farmer,
`steel_axe`→lumberjack, `steel_chisel`→quarrier, `steel_pick`→copper, tin,
iron, lime and sand miners, `steel_machete`→explorer, plus
cross-era boosts: `steel_kiln`→ceramist, `steel_mixer`→concrete mixer and
`steel_press`→paper maker. Each needs a steelsmith; the rate is set per job, all at 0.45.
*Assumes:* a completed monument, concrete and iron ingots in the thousands,
and for the steel line, the Foundation - Steel buy.

### Victorian Age (~9500-21000)
*Vibe:* parlors, societies and laboratories: the culture and research side of
the post-monument world. It runs alongside the Steel Age, and the player
works through both at once: the avatar shepherds the people in whichever
direction it prefers. These techs follow Monuments. Only Urban Rowhomes needs the
steel line to research.
- `salon` (9500): the Salon and its host, who drinks imported coffee and
  produces discourse in volume.
- `salon_theatre` (12000, needs Salon): a second playwright slot per theatre.
- `painting` (13750) and `sculpture` (13700), both after Salon: the Painter
  Studio and Sculpture Studio, whose works are pure cultural influence.
- `learned_society` (10750): the Research Club and the researcher.
- `research_lab` (15000, needs Learned Society): the Research Lab and the
  research assistant. The lab is built partly from steel, so building one
  needs the steel line.
- `medicine` (21000, needs Research Lab, Theatre Audience and Steel
  Production): the capstone of production, culture and science. No building
  or job. Births roll every 4 seconds instead of 5, and each person's base
  research is 10% higher.
- `urban_rowhomes` (15000, needs Monuments and Steel Production) turns every
  hut into a Rowhome: 1 more housing each, and 5 clay on the base cost.
*Assumes:* a finished set of Roman and Islamic Golden Age chains, a friendly Hephaestia for
coffee, and a deep discourse supply.

### Belle Époque (~19500-27500)
*Vibe:* organized learning and professional expeditions: the era after the
Victorian Age, entered once Medicine, the Research Lab and the Steel Press
are all in hand.
- `academic_organization` (27500, needs Steel Press, Medicine and Research
  Lab): no effect of its own; it gates the three techs below.
- `school_supply` (19500, needs Academic Organization): the School Supply
  Depot and the supply administrator, who lift paper makers (+0.25 each),
  philosophers (+0.16) and scribes (+0.10). Each depot also adds a paper
  maker slot.
- `dramatic_works` (21000, needs Academic Organization): each dramaturge
  lifts artists and sculptors by 0.10.
- `artisans` (30000, needs Zinc Supply and Dramatic Works; Belle Époque, the
  era of its latest prerequisite): the Artisan Workshop and the artisan, who
  makes curios, and the Temple of the Muse.
- `professional_explorers` (22500, needs Academic Organization): explorers
  produce 3x their base geo-knowledge and consume 0.4 paper/s (0.08/tick)
  each; every Explorer's Guild houses 1 more person.
- `electricity` (25000, needs Professional Explorers): the avatar's first try
  at electric power comes to nothing practical. It fires a story beat and
  grants the hidden skill `electric_useless`. A world that knows the skill
  hides Electricity from the research panel and cannot research it
  (`hiddenBySkills`), so the failure is not repeated in later loops.
- `zinc_supply` (22500, needs Professional Explorers and the
  `electric_useless` skill): unlocks zinc, the Zinc Mine and its miner, and
  the Brass Foundry and its caster. Without the skill it stays hidden, so it
  opens in the loop after electricity is tried.
*Assumes:* paper production beyond what research already asks of it.

### Steam Age (~23500-30000)
*Vibe:* brass, coal smoke and pistons: the world after electricity's failed
demos, where steam power drives the manufacturers. It follows Zinc Supply,
which stays in the Belle Époque.
- `steam_parts` (23500, needs Zinc Supply): unlocks the Steam Works, its
  fitters and steam parts.
- `steam_engine` (23500, needs Steam Parts): unlocks the Steam Engine House and
  the steam engineer. It boosts nothing until a target tech is researched.
- The steam target techs (each needs Steam Engine and the era's matching
  tech): `steam_bronze` (24000, bronze caster), `steam_iron` (25000, iron
  smelter), `steam_paper` (26000, paper maker), `steam_concrete` (27000,
  concrete mixer), `steam_steel` (28000, steelworker) and `steam_brass`
  (30000, brass caster). Each lets the steam engineer power its job.
- `optimized_coal` (29000, needs Professional Explorers and Steam-Driven
  Steelmaking): the steelsmith boosts coal miners by 0.075 per smith (a 1.075x
  step). It is not a steam engineer target.
*Assumes:* a steady supply of coal, steel, copper and brass.

### Fusion Age (~35000-42500)
*Vibe:* the deep ground read by aether and tapped by steam; the first
resource that cannot simply be stockpiled.
- `divination_oil` (Divine for Oil, 42500; needs Professional Explorers, Steam
  Engine and Divine the Deep): a diviner divination, switched on with the
  diviner's wrench. Researching it fires a story beat (`story-divine-oil`).
- `drill_oil` (Drill for Oil, 35000; needs Divine for Oil): unlocks the Steam
  Drill Derrick, the oil driller and oil, and adds an entry to the steam
  engineer's wrench. It costs less than the tech that unlocks it.
- The oil driller works only while a steam engineer and a diviner both power
  it, each with its oil option switched on; the two entries are boosts of rate
  0, which list the driller without boosting it. See `jobs.md`.
- `aether_infusion` (Aether Infusion, 40000 placeholder; needs Drill for Oil
  and the `mana_knowledge` skill from befriending village 5): unlocks the
  Infusion Chamber, the infuser and infused oil.
- `steel_infuser` (Steel Infuser, 20000 placeholder, Steel Age, scale factor
  2.5; needs Steel Production and the `mana_knowledge` skill): an `infinite`
  tech whose level is the number of Steel Infusion Halls allowed. Unlocks the
  steel infuser and infused steel.
- `influenced_infusions` (Influenced Infusions, 55000, Fusion Age, scale factor
  2.5; needs Aether Infusion and the `informed_infusion` skill, which the
  Foundation - Informed Infusion Faith buy grants once Atlantis taught the
  avatar `aether_study`): an `infinite` tech whose level is the number of
  Infusion Lattices allowed. Unlocks the lattice tuner.
- `infused_warehouses` (Infused Warehouses, 40000 placeholder + 150 infused
  steel, Fusion Age; needs Steel Infuser): sheds become Warehouses and hold
  more, including steam-age stock and infused steel. See `buildings.md`.
- `secure_energy_storage` (Secure Energy Storage, 45000 placeholder, Fusion
  Age; needs Steel Infuser and Aether Infusion, since the tanks hold infused
  oil): unlocks the Oil Tank.
- `aether_crystallization` (Aether Crystallization, 50000 placeholder; needs
  Divine for Oil, the `mana_knowledge` skill and the Aether Crystallizer
  equipment): an `infinite` tech whose level is capped by the copies of Aether
  Crystallizer equipment the world wears (`levelCapEquipment`). Each level
  allows one more Crystallization Hall (`maxBuildingsFromTechLevel`) and
  unlocks the crystallizer and aether crystals.
*Assumes:* a steady supply of steam parts and coal for the engineer, and
aether for the diviner.

Later eras (gas, space, anything aether-related beyond this) are planned in
`rebirth.md` but not built; each will get a section here
when its first tech lands.

## Patterns

- **Tool-tech splits.** Each metal tier splits its tools into per-job
  techs that the matching forge (bronzesmith, blacksmith, steelsmith) turns into a
  per-worker boost on the jobs those techs name. Iron also reaches two eras
  back (kiln, press), and steel reaches back to the kiln, press and concrete
  mixer. When a new metal tier lands, extend the same split.
- **Building reinforcement.** Some metal techs instantly expand every
  existing shed and make new sheds cost that metal. Their research cost is
  tuned near the city center's cap for the tier's metal.
- **Patronage.** A Roman Age branch whose techs double or boost the
  capacity of a family of buildings (library, paper mill, academia).
- **Tech grants.** A tech may `grant` resources when researched (the
  inverse of `materialCost`); today only Astronomy does, crediting
  geo-knowledge so village 2 is reachable without staffing explorers. Grants
  are per-research, and techs reset on time travel.
- **Material costs.** A tech may charge physical resources on top of
  research (reinforcement techs, reinforced concrete).

## Tech levels

Most techs are one-shot. A tech with `infinite: true` and a `scaleFactor`
(`src/data/technologies.ts`) can be bought again: level N costs
`researchCost × scaleFactor^(N-1)`, and its `materialCost` scales by the same
factor. Levels live on the world
(`WorldState.techLevels`, optional in saves) and reset with it. A tech counts
as researched from level 1, so prerequisites are unaffected, and a researched
tech with no recorded level is level 1. The tech sits in `researchedTechnologies`
once however many levels it has. A building can take its limit from a level
(`maxBuildingsFromTechLevel`). Today the infinite techs are Influence
Compaction (see `compaction.md`) and Diviner Dedication (see `mana.md`).

Instinctive Memory covers level 1 only: later levels are not remembered across
loops and cannot be queued, and each loop offers level 1 at the base price. The
research button of an infinite tech never shows as finished: it shows its level
and the next level's price.

A tech may also carry `requiresEquipment`: it neither shows nor can be bought
until the world wears the piece of equipment (Diviner Dedication needs the
Diviner's Staff).

## Research queue

The prestige ledger keeps `discoveredTechnologies`: every tech the avatar has
researched in any loop, in first-researched order. It never resets, and a
loaded world's researched techs are folded into it, so a save written before
the ledger holds only the loaded world's techs.

The **Instinctive Memory** Faith buy (5 FP) grants the hidden
`instinctive_memory` skill, which turns the ledger into a research queue:

- A discovered tech shows on the research tab in later loops even when its
  prerequisites are unresearched. A tech locked or hidden by a skill the
  avatar lacks, or one only a village grants, stays out.
- Clicking a tech that cannot be bought right now queues it and every
  unresearched prerequisite, shallowest first (a tech with two bare
  prerequisites lists both before itself, in prerequisite order). A tech already
  queued keeps its place; later clicks append. Each queued tech shows its place
  number in its upper right corner. A tech that can be bought right now is
  bought by the click, as without the skill.
- Clicking a queued tech takes it off the queue along with every queued tech
  that depends on it. **Clear queue** (research tab toolbar) empties it.
- The queue pays every cost of a tech: research points and any material
  cost. By default only the front of the queue is bought, once its costs are
  met, so a tech waits for the ones ahead of it. The Settings option
  **Research in any order** (shown with the skill, kept in the world's settings
  bundle as `settings.researchQueueAnyOrder`) buys any queued tech whose prerequisites
  are researched and whose costs are met.
- **Warning.** In front-first order, when a storage cap cannot hold the front
  tech's cost, the tech can never be bought until storage grows, and everything
  behind it waits. The cost is its research cost and every material cost; a
  resource whose cap is below the amount (a cap of 0 for a resource not yet
  unlocked counts) is named. The front tech's button shows a warning icon and the
  tooltip line "Insufficient resource cap to research this yet", and the Research
  tab's tooltip adds "N warning(s)" after a divider. Only the front of the queue is
  checked, and any-order buying has no warning because it skips past a tech it
  cannot buy. The rule is a pure function of the world
  (`getResearchQueueWarningsState` in `engineLogic.ts`).
- The queue is per-world: it empties on time travel. It is saved with the world.
  The order preference is a setting, so it carries across time travel.

## Skill gates

A tech may list `requiresSkills`: it is hidden, and cannot be researched,
until the avatar knows every one. Skills are permanent and survive time travel
(`monuments.md`, "Skills"), so a skill gate is how a tech ties into the
prestige layer. A tech may also set `skillLockedNote`: it then shows
disabled in a hatched, dashed style (a `?` marks it) with the note as a
tooltip warning, so the player knows something out there is waiting to be
found. Prereq techs must still be researched for it to show.

A tech may also list `hiddenBySkills`, the inverse: it is hidden, and cannot be
researched, once the avatar knows any one of them. Electricity uses it with
`electric_useless`.

Today: Paper Making needs Research (`research_skill`, a hidden starting
skill every world knows; see `monuments.md`, "Skills"); Monuments needs Faith Instinct (discover village 2); Coal Mining and
Steel Production need Inspiring Faith (first monument); Steel Production
also needs Steel (Foundation - Steel Faith buy); Zinc Supply needs the hidden
skill Electric Useless (earned by researching Electricity).
