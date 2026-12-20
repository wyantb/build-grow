# Jobs

Jobs define how your population is employed. Each job has a base production rate
per worker, a capacity (often tied to buildings), and optional default status.

## Core Rules

- **Jobs produce resources per tick.** The engine runs at 5 ticks per second.
  Each worker in a job generates a fixed rate per tick.
- **Job capacity comes from buildings.** Each building of a given type adds
  one capacity slot for its associated job. E.g., 3 Lumberjack Camps →
  3 Lumberjack job slots.
- **Uncapped jobs** (Settler, Unemployed) have no capacity limit and can be set as the
  "default" job. When a population point becomes available (new life), it
  is assigned to the default job automatically.
- **Default job indicator.** Jobs that can be defaulted show a `(D)` button.
  Jobs that cannot be defaulted, or are currently the default, show a blank
  space for layout consistency.
- **Food consumption.** Each population point (life) consumes food every
  tick, at a rate set by its species (`foodConsumption` in
  `src/data/species.ts`). This applies regardless of job.
- **Jobs have a priority order.** The Jobs panel lists the jobs top to bottom,
  and the player can move a job up or down with the buttons next to its name,
  or drag it by the handle to any place in the list. The order decides which
  species fills which job slot: the engine fills jobs top to bottom, assigning
  the best available species to each one, then rebalances after every change.
  Settler and Unemployed are always at the bottom and cannot be moved.
  The order holds every job, including the ones that are not on screen, so
  a job whose building is not up yet appears where the player left it once
  the building is.
- **A drag places a job among the jobs on screen.** The place a job is dropped
  on is counted among the jobs the player can see, so a job that is not on
  screen does not take a spot. The visible jobs keep the places they hold in
  the full order, so a job that is not on screen stays where it was.
- **Rates are derived, not measured.** The rate shown for a resource is the
  net per-tick rate summed over staffed jobs, multiplied by the tick
  frequency (5). The engine must not derive rates from a before/after
  snapshot of the resource amounts: that lags a tick behind and folds
  one-off events such as building costs into the rate. Market flows are
  included in these rates; see `game_design/market.md`.
- **Temple Boost column.** Once any monument has a finished copy, each
  job row has a Temple Boost button that assigns one of the temples' boost
  slots to the job, multiplying its production. Pure boosters cannot take one,
  nor can the aether jobs flagged `noTempleBoost` (shaman, oil and steel infusers, crystallizer).
  See `game_design/monuments.md`, "World Influence boosts".

## Merchants

- **The Merchant job gives trade capacity.** A worker assigned to it becomes
  a merchant and can carry market orders. It produces and consumes nothing
  beyond the food every worker eats.
- **Everything else about merchants lives in `game_design/market.md`.** How
  many trades a merchant carries, how those trades are allocated, how they
  settle, and what happens when a merchant is removed are all market rules.

## Job Catalog

See src/data/jobs.ts

### Building → Job Mapping

| Building | Job Provided |
|----------|-------------|
| Lumberjack Camp | Lumberjack (+1 capacity) |
| Quarry | Quarrier (+1 capacity) |
| Market | Merchant (+1 capacity) |
| Sand Quarry | Sand Miner (+1 capacity) |
| Glassworks | Glassblower (+1 capacity) |
| Observatory | Astronomer (+1 capacity) |
| Steel Furnace | Steelworker (+1 capacity) |
| Steelsmith | Steelsmith (+1 capacity) |
| School Supply Depot | Supply Administrator (+1 capacity) |
| Shaman Hut | Shaman (+1 capacity) |

Not every building appears in this table. A building that grants no job slot
is listed in `game_design/buildings.md` instead. The Caravanserai is one of
them: it adds no worker, but it gives every merchant an extra trade
position.

## Affected resources

A job may list `affectsResources`: resources it influences without producing
or consuming them. The Supply Administrator lists paper and research, since it
lifts the output of paper makers, philosophers and scribes. The Diviner lists geo knowledge (maps), since it boosts explorers. A resource's tab
and the Jobs-tab resource filter treat such a job as using every resource it
lists, so it appears (with its building) under each of them.

## Shaman

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Shaman | Shaman Hut | 0.15 research/tick | — | wisdom / intelligence |

The shaman's main effect is not its research. A staffed shaman pulls aether from
the world pool, and the aether caught boosts one district's production. The
pull scales with the shaman's aether sensitivity, not the job stats. See
`game_design/mana.md`.

## Compactor

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Compactor | Compactor Hut | — | — | intelligence / dexterity (faith efficiency scales the build rate) |

The compactor makes nothing itself: staffed compactors build the influence
compaction project in the City Center, at a rate set by their stats and, as a
secondary mechanic, their faith efficiency. See `game_design/compaction.md`.

## Diviner

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Diviner | Scrying Pavilion | divination time (hidden) | — | wisdom / intelligence (aether sensitivity governs the pull) |

The diviner pulls world aether like a shaman and, while it captures enough,
boosts astronomers and explorers (+0.5 each) and the rare-ore miners (+0.1
each) by the divinations the wrench switches on. See `game_design/mana.md`.

## Infuser

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Infuser | Infusion Chamber | 0.0042 infused oil/tick (placeholder) | 0.021 oil/tick (placeholder) | intelligence / wisdom; needs aether sensitivity |

An aether job (`aetherTech`, `aetherScaled`): it pulls aether, works only
while each worker captures its need, and scales its production by the aether
efficiency. See `mana.md`, Infusers. A `starved_infuser` job warning shows
while it is staffed and not working.

## Steel Infuser

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Steel Infuser | Steel Infusion Hall | 0.0042 infused steel/tick (placeholder) | 0.0336 steel/tick (placeholder, 8 steel per infused steel) | intelligence / wisdom; needs aether sensitivity |

The oil infuser's twin: an aether puller (`aetherScaled`) on the same pull
`aetherPull` and `aetherNeed`, so the two infusers share the
`starved_infuser` warning. It sits right behind the oil infuser in the default
job order.

## Lattice Tuner

| Job | Building | Production | Consumption | Boost |
|-----|----------|------------|-------------|-------|
| Lattice Tuner | Infusion Lattice | none | none (placeholder) | `1 + 0.02 x log10(World Influence)` per tuner on both infusers' output |

A booster (`boosts.worldInfluenceCoef` replaces `perWorker`, listing `infuser`
and `steel_infuser` under Influenced Infusions). It reads the *current* World
Influence, so the boost follows the world as it grows; about 1.24x at 1e12.
Like a shaman's boost it multiplies production only: the infusers pull the
same aether and burn the same oil or steel. A tuner's boost adds to other
tuners' (the granter's workers sum). The coefficient is a placeholder.

## Crystallizer

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Crystallizer | Crystallization Hall | 0.008 aether crystals/tick per aether captured per second (placeholder) | none | wisdom / intelligence; needs aether sensitivity |

An aether job with `aetherProportional`: it makes crystals in proportion to the
aether each worker captures, with no minimum. See `mana.md`, Crystallizers and
the aether floor.

## Oil driller

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Oil Driller | Steam Drill Derrick | 1.0 oil/tick (placeholder) | — | constitution / intelligence |

A job may list `poweredBy`: booster jobs that must each be working and
powering it, or it does nothing. The oil driller lists the steam engineer and
the diviner. A booster powers a job when it is staffed, has a researched,
switched-on target tech that lists the job (the steam engineer's `drill_oil`,
the diviner's `divination_oil`; both are entries of rate 0), and, for a
diviner, is working (see `mana.md`). The engine gives an unpowered job a
production multiplier of 0, and a `unpowered_driller` job warning shows
while the driller is staffed and not powered. The engineer's upkeep (coal and
steam parts) is what the powered job costs; the driller consumes nothing itself.

When the diviner powers a job, how well the diviners work scales its
production (`getDivinerEfficiencyState`): the diviner's `aetherNeed.minEfficiency` (0.25) while
each diviner captures just what it needs, rising linearly to full yield at
`aetherNeed.fullMultiple` (3) times that need.

## Required stats

A job's `JOB_STATS` entry may carry `requires: { stat, min }`
(`REQUIRED_STAT_MINIMUM`, 50). The shaman and diviner require aether
sensitivity, the compactor faith efficiency. It is a priority, never a gate: a
worker given to the job always gets some species. Among the species still free,
those with at least `min` of the stat are tried first, then the rest, and each
group is ordered by the required stat, then the primary stat, then the
secondary stat, highest first. A world of only humans therefore still staffs
every job. Jobs without `requires` take the species with the best job factor.

## Job category flags

`aetherTech` and `steamtech` are optional flags on a job in `src/data/jobs.ts`.
The Jobs tab's Aether and Steam category filters select the jobs carrying them
(the shaman and diviner; the steam fitter, steam engineer and oil driller). An option appears only when
a visible job carries the flag.

## Job warnings

A job warning flags a likely player mistake. The kinds live in
`src/data/jobWarnings.ts`; `getJobWarnings` (`systems/jobWarnings.ts`, read
through `engine.getJobWarnings()`) derives the active ones from the world on
every read, and nothing is saved.

- **Low aether efficiency.** A job flagged `aetherTech` (the shaman) warns
  once per species that has a worker staffed on it and a `manaSensitivity`
  below `LOW_MANA_SENSITIVITY_THRESHOLD` (50). A species at or above the
  threshold, an unstaffed job and a job without the flag never warn.

- **Idle booster.** A staffed job with `targetConfig` that powers no target
  (none researched, or every box unchecked) warns once, since it consumes and
  boosts nothing. Unstaffed, or with any target on, it never warns.

- **Starved diviner.** A staffed diviner warns while the aether it captures is
  below the diviner's `aetherNeed.need` per diviner (see `mana.md`), since it then boosts
  nothing.

- **No food.** The farmer warns while the food stock is at or below zero,
  since births stall and time travel is locked until the people eat again (see
  `population.md`). It shows whether or not the job is staffed.

- **Idle compactor.** A staffed compactor warns while the compaction project
  is toggled off, since it then makes no progress (see `compaction.md`). It
  also shows on the City Center tab, the City Center's Projects tab and the
  project's heading. Unstaffed, or with the project on, it never warns.

- **Unstaffed project.** A project that is switched on or has a target (the
  compaction project) while the job that builds it has no workers warns on that
  job, since it makes no progress. The project def names the job
  (`COMPACTION_PROJECT.jobId`). It shows on the job's row, the City Center tab,
  the City Center's Projects tab and the project's heading. A project that is
  off with no target never warns.

The Jobs tab shows a warning icon while any warning is active and its tooltip
gives the count. The job's row shows the icon beside its name, with a tooltip
naming the species and its value, or, for an idle booster, saying the booster
is doing nothing and pointing at the wrench.

## Classical Age jobs

Three jobs arrive with the Glass / Observatory chain (see
`game_design/buildings.md`):

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Sand Miner | Sand Quarry | 0.6 sand/tick | — | strength / constitution |
| Glassblower | Glassworks | 0.15 glass/tick | 0.45 sand + 0.3 wood/tick | dexterity / intelligence |
| Astronomer | Observatory | 0.15 research + 2.0 geo_knowledge/tick | — | intelligence / wisdom |

- **Sand Miner** is a mining job (strength/constitution), sped by a steel
  pick when a steelsmith is staffed, like the lime miner. Iron picks do not
  boost it: sand arrives after the Iron Age, so iron tools are its baseline.
- **Glassblower** is fine handwork (dexterity/intelligence) and is **not**
  improved by metal tools.
- **Astronomer** needs only the capacity slot the Observatory provides. It produces a large amount of geo_knowledge (10/s) plus
  research, reflecting star-chart surveying.

## Steel Age jobs

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Steelworker | Steel Furnace | 0.25 steel/tick | 0.3 iron + 0.25 coal/tick | wisdom / strength |
| Steelsmith | Steelsmith | — (boost) | 0.4 steel/tick | none |

- **Steelworker** is a converter in the iron smelter's mold: it turns iron
  ingots and coal into steel at 1.25/s per worker. Steel's `baseFactor`
  clears the 1.5x manufactured-value floor in `catalogValueInvariants`.
- **Steelsmith** is the third tool forge. Each of its boosts is set per job,
  all at 0.45, and they
  multiply with the bronzesmith's and blacksmith's, like theirs with each
  other. `steel_pick` covers the copper, tin, iron, lime and sand
  miners; `steel_mixer` the concrete mixer; `steel_kiln` the
  ceramist; `steel_press` the paper maker. `optimized_coal`, a Steam Age tech, boosts the
  coal miner by a smaller 0.075 per smith. With `steel_machete` researched, a staffed steelsmith
  that can afford its steel also opens the explorer gate, like the bronzesmith
  and blacksmith.

## Victorian Age jobs

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Salon Host | Salon | 1.2 discourse/tick | 0.05 coffee/tick | charisma / wisdom |
| Painter | Painter Studio | 0.1 painting/tick | 0.4 paper + 0.15 plays/tick | dexterity / charisma |
| Sculptor | Sculpture Studio | 0.1 sculpture/tick | 0.6 clay + 0.15 plays/tick | dexterity / strength |
| Artisan | Artisan Workshop | 0.1 curios/tick | 0.6 wood + 0.08 brass + 0.1 glass + 0.12 plays/tick | dexterity / intelligence |
| Researcher | Research Club | 8 research/tick | 1.0 discourse/tick | intelligence / wisdom |
| Research Assistant | Research Lab | 0.8 research + 0.15 discourse/tick | 0.5 paper/tick | intelligence / dexterity |

- **Artisan** joins wood, brass fittings, glass and plays into curios, a
  cultural manufactured good (baseFactor 48, tier 4). The output is worth about
  1.57x its inputs, over the 1.5x floor in `catalogValueInvariants`. Curios
  carry `productionInfluence`, so each unit yields 48 cultural influence, which
  keeps one artisan's influence under a dramaturge's.
- **Salon Host** produces six philosophers' worth of discourse. Its coffee
  is half of what one trade position carries, so one position feeds two hosts.
- **Researcher** drinks five philosophers' worth of discourse, which is what
  limits how many can work.
- **Research Assistant** is also a boost job: each one lifts philosophers and
  researchers by 10%.

## Belle Époque jobs

| Job | Building | Production | Consumption | Stats (primary/secondary) |
|-----|----------|------------|-------------|---------------------------|
| Supply Administrator | School Supply Depot | — (boost) | none | none |
| Zinc Miner | Zinc Mine | 0.12 zinc/tick | none | strength / dexterity |
| Brass Caster | Brass Foundry | 0.2 brass/tick | 0.2 copper + 0.1 zinc/tick | wisdom / constitution |
| Steam Fitter | Steam Works | 0.12 steam parts/tick | 0.08 steel + 0.12 copper + 0.08 brass/tick | intelligence / dexterity |
| Steam Engineer | Steam Engine House | — (boost) | 0.6 coal + 0.85 steam parts/tick | none |

- **Supply Administrator** is a pure boost job in the smiths' mold. With
  School Supply Network each one lifts paper makers by 0.25, philosophers by
  0.16 and scribes by 0.10.
- **Zinc Miner** is slower than the copper miner (0.25), tin miner (0.15) and
  coal miner (0.18): zinc lies in scattered deposits.
- **Brass Caster** is the bronze caster's mold with zinc in place of tin.
- **Steam Fitter** turns steel, copper and brass straight into steam parts,
  with no intermediate plate or tube resource.
- **Steam Engineer** is the strongest boost job and the most expensive to run. Its
  upkeep is more coal than three coal miners dig and more steam parts than
  three fitters make, so one engineer needs a whole production chain behind
  it. It is a boost job in the smiths' mold (`boosts.byTech`, one tech per
  target), with two differences.
  - **Targets.** Each target tech lifts one job: bronze caster, iron smelter,
    steelworker, brass caster and concrete mixer by 2x (+1.0 per engineer),
    paper maker by 1.75x (+0.75 per engineer). Boosts add per engineer
    and multiply with other granters, as the smiths' do.
  - **Configuration (`targetConfig`).** The player chooses which researched
    targets the engineer powers, with the wrench button on its job row. Only
    the chosen targets are boosted. Consumption scales by economies of scale:
    N chosen targets cost `1 + 0.75 × (N - 1)` times the base (1.0x, 1.75x,
    2.5x, 3.25x, 4.0x, 4.75x for 1 to 6), so every extra target is cheaper
    than a second engineer. The multiplier scales the base upkeep (coal and
    steam parts) only. **Powered jobs consume more as they produce more.**
    The engineer's
    `consumptiveBoost.byTech` (same shape as `boosts.byTech`) gives, per
    tech and target job, the per-engineer additive consumption rate, kept
    apart from the output rate so a target produces slightly more than it
    consumes extra: concrete is +1.1 output and +1.0 consumption per
    engineer, so one engineer and eight concrete mixers work like sixteen
    mixers' inputs for 2.1x output (2.0x inputs). Paper is +0.8 output and
    +0.7 consumption. Bronze, iron, steel and brass match concrete. Rates add
    per engineer. Only configurable boosters have a `consumptiveBoost`; the
    smiths and other tool boosts raise output alone. The powered job's affordability check, rates and
    resource breakdowns use the scaled consumption, so a job that cannot pay
    the scaled inputs stalls. The choices are a
    persistent preference (`prestige.boostPreferences`: job, then target
    tech, then on or off), saved with the prestige ledger and carried across
    every time travel. In the first loop, before any time travel, every
    researched target is on, including ones researched later, until the player
    unchecks it. The first time a target is researched, its default (on in
    the first loop, off afterwards) is recorded as its preference; in later
    loops the recorded choice applies as each target is researched, and a
    target never seen before stays off until ticked. A staffed engineer with no target on does
    nothing: it consumes nothing, boosts nothing, and raises the idle-booster
    job warning.
- **Dramaturges** lift artists and sculptors by 0.10 each with Dramatic Works.
- **Explorers** with Professional Explorers produce 3x their base geo-knowledge
  and consume 0.4 paper/s (0.08/tick) per worker; with no paper in stock they
  stall like any consuming job. The tool-forge gate still applies.
