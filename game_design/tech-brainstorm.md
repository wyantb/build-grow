# Tech / Job / Building Brainstorm

Status: brainstorm, not a decided design. Nothing here is in the catalogs;
built ideas (Salon, Learned Society, Research Lab, Painting, Sculpture) are
described in the other design docs.
Tiers are rough research-cost guesses; all numbers are placeholders.

## Goal

After steel, physical production stops being where new buildings and jobs
come from. New job sinks come from science, culture and housing. The gap to
fill is the stretch between today's top tech (about 4.5k) and the steel
research line (about 9.5k). New ideas favor jobs and housing over new
physical resources, and avoid niche product chains.

## Surviving ideas (ranked)

| # | Idea | Tier | Building / job | Feeds |
|---|------|------|----------------|-------|
| 2 | Printing Press | ~6k | Printer turns paper + discourse into more manuscripts | boosts Scribes and Librarians; gate for Learned Society |
| 3 | University | ~5k | In-place Academia upgrade; Scholar (consumes discourse) | research, research cap |
| 6 | Sanitation | ~5-6k | Bathhouse, Aqueduct, Sewers | housing capacity multiplier |
| 7 | Cartography | ~3k | Cartographer turns geo_knowledge into scientific influence | gives geo_knowledge a lasting sink |

Suggested starting chain: Mathematics, Printing, University.
It carries the 4.5k-9.5k stretch and gates the guilds.

### Housing (density, not new products)

- Terrace or Tenement (~8k), about 12 housing, built from steel and concrete.
- Collegium (~6k), about 8 housing plus research cap, gated on University.

## Maybe / middle ground

- **Newspapers (not yet).** Interesting as the first intentional
  information-distribution mechanism: a Gazette with a Journalist that
  spreads discourse or knowledge rather than producing a new product.
  Needs Printing first, and a design for what "distribution" does (for
  example, speeding discourse into Scriptorium/Society, or villages turning
  friendly sooner). Revisit once Printing exists.
- **Archive (~4k).** Archivist consumes manuscripts for research cap and
  scientific influence. Gives manuscripts a second sink beyond the
  Dramaturge.
- **Optics (~4.5k).** Lens Grinder using glass, as an Observatory upgrade.
  Uses an existing chain only.
- **Botanical Garden (~8k).** Botanist consumes food for scientific
  influence. Only if science needs another job sink.
- **Alchemy then Chemistry (~7-8.5k).** Skip until a later chapter; the
  Chemist is the first job that would benefit from steel.

## Electricity: skipped, steam and aether instead

Status: brainstorm, not a decided design. All numbers are placeholders.

Electricity is not a planned power system. The game gets its tradeoffs from
jobs and influence, and a supply-and-demand grid (Evolve's MW system) would
be a logistics puzzle on top of that. It also pulls in computers and AI. The
planned frontier stops around the Belle Epoque and reaches space through a
union of aether and steam.

### Schemes considered

| Scheme | What it is | Verdict |
|--------|-----------|---------|
| Pure building MW grid (Evolve) | Plants make MW, buildings draw it, a priority list and toggles decide brownouts | Rejected: toggle and priority chores, fuel-brownout spiral |
| MW resource with a supply/demand ratio | Operator jobs burn fuel for MW; electrified workers draw MW; one ratio scales every electric boost | Rejected for now: needs new engine work and may conflict with the infinite-scaling influence approach |
| Smith-like operator job (steam) | An operator job burns fuel and grants `boosts.byTech` to named jobs, like the smiths | Preferred: reuses the existing boost code with no engine change |
| District targeting | Power boosts one chosen district | Rejected: overlaps the shaman's aether boost |

Notes on the smith-like scheme: in `src/data/jobs.ts` the granter job pays the
consumption and techs add none. A boiler building with a high `scaleFactor`
and one stoker slot burns coal, and techs name the jobs it boosts. Different
boiler types could boost different job sets.

### Steam and aether union (ideas, cheapest first)

1. **Steam stokers.** Boilers with a stoker job, as above. Steady and
   predictable, in contrast to aether's decaying pulses.
2. **Aether-charged boilers.** Captured aether is spent as boiler pressure,
   which enlarges the stoker's boost or pauses its coal burn for a while. This
   gives aether a use besides the district boost.
3. **Aetheric-steam launch craft as the space gate.** The final chain needs a
   steady steam line and aether capture together. It could replace or sit next
   to the oil and gas onboarding planned for loop 3.

### Story beat: the electricity dead end

The avatar tries to make electricity in some loop and fails.

- The attempt is a short tech chain (a working title, `electric_experiments`)
  that the player can research. It looks like a power line, but it leaves the
  avatar with nothing usable.
- Failing grants a hidden skill, working title `failed_electricity`. The skill
  is not shown to the player as a normal skill, and it opens the alternative
  steampunk techs (the steam stokers and aether-charged boilers above).
- Which loop it happens in and what triggers it is open. Placeholder story
  text uses the story id, with `// TODO BRIAN` on any player-facing copy.
- Nothing from this section is in the catalogs.

### Belle Epoque to today without electricity

Misc ideas that fit a steam and aether world. Nothing here is decided, tiers
and numbers are open, and each idea names the job, housing, culture or
research sink it would feed, in keeping with the goal above.

**Production and logistics**
- **Railways and locomotives.** A steam locomotive line feeding the market,
  maybe more merchant trade positions or a Depot that raises storage. Pure
  steam, no electricity.
- **Assembly line.** A Foreman-style job that lifts the staffed jobs of one
  district. It extends the tool-tech boost pattern to a manufacturing split.
- **Artificial fertilizer (Haber-Bosch).** A chemist job turning coal and
  gas into a farmer boost. Gives gas an early sink.
- **Refrigeration.** Absorption cooling needs only heat. A larger food
  storage cap and less spoilage, if food ever spoils.
- **Internal combustion and refining.** The oil and gas loop-3 line. A
  Refinery job turns oil into fuel for later vehicles and the launch craft.
- **Plastics and synthetic dyes.** Chemistry from coal tar. A chemist job
  that gives culture studios a new ingredient.

**Housing**
- **Skyscrapers.** Steel-frame towers, an upgrade like Tenement, with
  elevators run by steam or counterweights. A big housing multiplier late.
- **Sanitation and germ theory.** Already in the sanitation idea above.
  Extends to vaccines and antibiotics as a research-line capstone, in the
  style of the `medicine` tech.

**Culture and research**
- **Phonograph and film.** Mechanical recording and a hand-cranked cinema:
  a Projectionist job producing cultural influence from the audience that
  Theatre already collects.
- **Mechanical computing.** Difference engine, punch-card tabulators. A
  clerk job that turns paper into research cap. This is how a "computer"
  lands without electricity, and it stays mechanical.
- **Newspapers and public schooling.** The Gazette idea from the maybe list.
  Universal schooling raises research per person.
- **Aether telegraph and radio.** Long-distance communication carried on
  aether instead of wires. Gives a use to the shaman's captured aether and
  could be how distant villages turn friendly sooner.

**Flight and space**
- **Airships.** Dirigibles for the explorer (the explorer gate already
  needs tools). Opens far villages and the late world map.
- **Rocketry.** Liquid-fuel rockets from refined oil and gas, the step
  between airships and the aetheric-steam launch craft above.
- **Orbital aether.** Aether is thicker off-world: space as the place where
  the shaman system scales up, tying space into the aether chain.

**Lines to avoid** (they imply electricity, so they pull the game back toward
a grid): radar, electronics, telephones, television, anything transistor or
networked.
