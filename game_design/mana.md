# Aether

Aether is the first fantasy system. The air around the village holds a
little latent aether, the classical purest air: pulses of it drift in, it
fades, and **shamans** draw it in. The aether a shaman catches lifts the
output of one district.

The player-facing term is "Aether". Internal ids, file names and save keys
keep the older "mana" spelling (`mana_instinct`, `mana_knowledge`,
`worldMana`, `MANA_*`, `manaSensitivity`, `src/data/mana.ts`,
`src/systems/manaSystem.ts`, this file's name), so saves stay compatible.

All tunable numbers live in `src/data/mana.ts`; the rules that read the world
live in `src/systems/manaSystem.ts`; the per-tick writes live in the engine
(`processMana`).

## The world aether pool

The pool is a per-world value (`worldMana` on world state). It is not a
catalog resource and not a prestige resource: it resets to 0 every loop.
It is shown in the Resources header (`Resources • <globe> 140`) once the avatar
knows the `mana_instinct` skill.

- **Pulses.** Every `MANA_PULSE_INTERVAL` of game time a pulse adds
  (`MANA_PULSE_BASE` plus the pulse bonus of the worn equipment) × a random factor in
  `[1 - MANA_PULSE_SPREAD, 1 + MANA_PULSE_SPREAD]`. Each Aether Siphon adds a flat 10 to the
  base (see `rebirth.md`, Equipment).
  `lastPulseTime` holds the game time of the last regular pulse.
- **First pulse.** A new world also gets one early pulse at
  `MANA_FIRST_PULSE_TIME`, drawn like any other pulse, so the pool is
  not empty for the first minute. It fires only if the avatar knows
  `mana_instinct` at that moment (the same gate as the pool indicator). It is
  spent at the mark either way (`firstManaPulseDone`), so gaining the skill
  later does not bring it back. It does not move the regular grid: the next
  regular pulse is still at `MANA_PULSE_INTERVAL`. A time travel starts a new world and gets its
  own first pulse. A save made before the mark fires it once on load; a save
  made after, and a save written before this existed, never fire it.
- **Randomness.** The size comes from the Mersenne twister seeded by
  `worldManaSeed` (same scheme as `rebirthSpeciesSeed`): read the seed, draw
  the size, then write the generator's next output back as the new seed. The
  seed and `lastPulseTime` are saved, so a reload and an offline catch-up draw
  the same pulses. A catch-up steps through every owed pulse in order.
- **Decay.** The pool halves every half-life, `MANA_HALF_LIFE` plus the half-life bonus of
  the worn equipment: each tick it is multiplied by `0.5^(tickSeconds / halfLife)`. Each Aether
  Siphon adds a flat 15 s to the half-life.
- **Tick order.** Production reads the pool as the last tick left it. Then the
  tick adds any due pulse, takes the shamans' pull, and decays what is left.
- **Aetheric influence.** Every job that pulls from the pool (shaman, diviner,
  infuser, crystallizer) earns `aetheric_influence` at
  `AETHERIC_INFLUENCE_PER_AETHER` (10) per unit of aether it actually draws:
  its capture for the tick (never more than the pool plus the floor leaves it
  after the pullers above it), not the amount it asked for. That base is scaled by the influence accrual
  multiplier (friendly villages, monument accrual), like every other
  influence. It is accrued in the tick's mana step, and the rate and the
  resource tooltip's Contributions list (one line per puller job) read the
  same derivation. A puller that draws nothing earns nothing. The resource
  is a component of World Influence.
- **Visibility.** The pool indicator needs only `mana_instinct`. The
  `aetheric_influence` resource stays hidden until the avatar knows
  `mana_knowledge`.
- **Seeding.** A new world and a time travel get a fresh seed and an empty pool. A
  save written before aether existed loads with an empty pool, a fresh seed, and
  `lastPulseTime` on the last whole interval, so it owes no backlog.

## Shamans

Every staffed shaman pulls the shaman job's `aetherPull` (0.00325) of the current pool per
second, multiplied by the stat factor of the shaman's **manaSensitivity**
(stat ÷ 100; the species catalog sets each species' value). The pull drains the pool: per tick
`pull = aetherPull × tickSeconds × pool × Σ factor`. In the long run
`shamans × rate` against the decay rate (ln 2 / half-life) splits the inflow:
the shamans catch `k / (k + λ)` of it, with `k = shamans × aetherPull` and
`λ = ln 2 / MANA_HALF_LIFE`. Each added shaman catches a larger share of the
inflow, with diminishing returns. `aetherUptime.test.ts` snapshots how the
puller combinations fare against the pulsing pool.

A shaman whose species has a `manaSensitivity` under `LOW_MANA_SENSITIVITY_THRESHOLD` raises a job warning (see `game_design/jobs.md`).

The shaman job produces 0.15 research per tick. Its stats are wisdom
(primary) and intelligence (secondary); aether sensitivity governs only the
pull. See `jobs.md`.

## Diviners

The diviner (job `diviner`, Scrying Pavilion) is a second puller on the same
pool, flagged `aetherTech`. Its stats are wisdom (primary) and intelligence
(secondary), like any job: they rank species for the slot and scale its
divination time; aether sensitivity governs only the pull.

- **Unlock.** The tech **Diviner Dedication** (`diviner_dedication`, Belle
  Époque, infinite) shows only while the world wears the Diviner's Staff (see
  `rebirth.md`, Equipment). Level 1 costs research and
  scientific influence, and each level multiplies both by the tech's `scaleFactor`
  (see `technologies.ts`). It
  unlocks the **Scrying Pavilion** (Mystic Circle, +1 housing, one diviner slot; see `buildings.ts` for the cost); each level allows one more.
- **Pull order.** The pullers take their share in job priority order: each
  takes its job's `aetherPull` rate (0.00325 for a shaman, 0.0045
  for a diviner) × sensitivity factor × workers of what the pool still holds, so a puller higher in the Jobs tab leaves less to those below. The
  shamans' boost reads the shamans' own share; the pool is drained by every
  puller's share.
- **Working.** The diviners work while each captures on average at least
  the diviner job's `aetherNeed.need` (0.17) aether per second. Below that they are starved:
  they boost nothing, produce no divination time, and a `starved_diviner` job
  warning shows.
- **Divination time.** Working diviners produce `divination_time`, a hidden,
  uncapped resource (`hidden` in the catalog), at the rate the diviner job's
  production sets. It
  has no panel row, tooltip line, job filter or storage entry.
- **Divinations.** The diviner is a configurable booster (`targetConfig`): its
  wrench toggles two divinations, each its own tech researched after Diviner
  Dedication (`divination_heavens` and `divination_deep`), like the tool lines. **Divine the Heavens**
  adds a per-diviner boost to the astronomer and explorer; **Divine the Deep**
  adds one to the copper, tin, iron, coal and zinc miners (the rates are the
  diviner's `boosts.byTech` in `jobs.ts`). Boosts
  from several diviners add. The diviner consumes no resource; instead each
  divination past the first adds `consumptionPerExtraTarget` (0.9) of the base
  to its aether pull and to the aether each diviner needs, so one divination
  pulls 1x, two 1.9x, three 2.8x. The wrench dialog's footer shows this
  "Aether pull rate".
- **Oil.** A third divination, **Divine for Oil** (`divination_oil`), lists the
  oil driller at rate 0: it boosts nothing but lets the driller work, and
  the diviners' working efficiency scales the driller's oil (see `jobs.md`,
  Oil driller).
- **Village 5.** Srivijaya is found once geo-knowledge crosses its threshold
  and the village's `requiresResources` amount of divination time is
  present. A village's `requiresResources` is a pile of
  resources that must be held, not spent. Every village has a
  `discoveryHint`; the Diplomacy tab shows the next hidden village's under the
  found ones: "explore more" before villages 1 to 4, "faith works" before village 5. Befriending it
  grants `mana_knowledge`.
- **Village 6.** Atlantis is found once geo-knowledge crosses 400,000 and 600 divination
  time is held (not spent), so it comes after village 5; it shares village 5's
  hint. It turns friendly only while 5 infused oil is held (not spent), set by
  the village's `friendlyRequiresResources`. Befriending it grants the
  `aether_study` skill, which offers the Foundation - Informed Infusion Faith
  buy (1 Faith Power). That buy grants the hidden `informed_infusion` skill,
  which opens the Influenced Infusions tech (see `technology.md`). Its story
  beats are placeholders.

## Infusers

The infuser (Infusion Chamber, Mystic Circle) turns oil into infused oil and is the
strongest aether puller: it pulls its `aetherPull` (0.012) of the pool a
second per worker, against the diviner's 0.0045 and the shaman's 0.00325. The
pool is shared in job-priority order, so with the default order the shaman and
diviner take their share first and the infuser gets what remains.

Like the diviner, the infuser works only while each worker captures at least
its need (the job's `aetherNeed` in `data/jobs.ts`: `need` 0.45 aether a second,
`minEfficiency` 0.1 at that need, rising linearly to 1 at `fullMultiple` 3x the
need; the diviner's is 0.17, 0.25 and 3).
`getAetherEfficiencyState` is the one function for both jobs, and
`isAetherJobWorkingState` gates every consumption and production path. A job's
`aetherScaled` flag multiplies its production by that efficiency (the
infuser); the oil driller scales by its diviners' efficiency instead.

**The steel infuser** (Steel Infusion Hall, Mystic Circle) is the same puller on
the same `aetherPull` and `aetherNeed` values: it turns steel into
infused steel, and the pool is shared by job-priority order, with the steel
infuser right behind the oil infuser. Its Steel Infuser tech needs only the
village 5 skill (`mana_knowledge`).

**The lattice tuner** boosts both infusers' output by `1 + 0.02 x
log10(World Influence)`, read live each tick. It changes neither the aether
the infusers capture (so no extra pull from the pool) nor what they burn.

**The fill-time design.** One infuser should take about two real days (172,800
s at 1x) to make 1000 infused oil, with one shaman and one diviner competing
for the pool, so a full pile of tanks is possible and a bad idea. A loop is
about four hours, so an infuser banks roughly 80 to 85 infused oil a loop. The
City Center holds 20; ten Oil Tanks add the other 1000.

| Number | Value | Source |
|--------|-------|--------|
| Pulse | 60 aether x 0.5 to 1.5, every 60 s; half-life 90 s; each Aether Siphon: +10 aether, +15 s | code (`MANA_*`, `EQUIPMENT`) |
| Mean efficiency, shaman + diviner + infuser, all elves | 0.126 to 0.132 | derived: 24-seed pool simulation, and the real engine on a loop-4 save |
| Diviner uptime, same setup | 92% without the infuser, about 39% with it | derived |
| Efficiency, infuser alone / best case | about 0.255 mean (uptime 68%) | derived |
| Elf stat factor for intelligence / wisdom | 1.395 | save |
| Production, infuser | 0.0042 infused oil per tick | placeholder, sized so the competing setup makes 1000 in about 174,500 s |
| Consumption, infuser | 0.021 oil per tick (5 oil per infused oil) | placeholder |
| Fill time at efficiency 1, stat factor 1 | 1000 / (0.0042 x 5) = 47,600 s (13 h) | derived |

Efficiency does not depend on the production rate, so retuning production
rescales the fill time without touching the aether constants.

## Crystallizers and the aether floor

The crystallizer (Crystallization Hall, Mystic Circle) is a fourth puller. It
pulls its `aetherPull` (0.012, a placeholder) of the pool per worker,
last in the default job order, and turns what it captures into aether
crystals: its production in `jobs.ts` is 0.008 crystals per tick for each aether a worker
captures per second (`aetherProportional`), which is 1 crystal per 25 aether. Unlike
the infuser it has no need and no minimum: any capture makes crystals.

**Aether crystals** (`aether_crystals`) are uncapped, never traded, and carry
through time travel. On the time travel screen's Diffusing Aether section the
player spends them on a **floor**: an amount of aether (`aetherFloor`) settled
into the next world. Pullers draw on the pool plus what is left of the floor,
and the floor is never drawn down; the pulses and the 90 s half-life act on the
dynamic pool alone. Cost, for a floor of `f`:
`ceil(2f + 0.1f²)` crystals (`getAetherFloorCost`): the first point is a little
over 2 crystals, each point costs 0.2 more than the last, and 30 costs 150.
The floor is bought afresh each time travel.

**Diffusing.** The floor fades over the loop (`getDiffusedAetherFloor`, in
`data/mana.ts`), on a clock that steps once per game hour, `h` being the hour of the loop being
lived through (the first second after 6 hours is hour 7):

| Hours into the loop | Floor left |
|---------------------|------------|
| through hour 6 | all of it |
| 6 to 168 (day 7) | `floor / (1 + 0.0326 × (h − 6))`: about 63% at 24 h, 16% at 168 h |
| 168 to 336 (day 14) | a straight line from the day 7 value to 0, the same amount every hour |

For a floor of 10, a day is 6.3 left, day 6 is 1.8 and day 7 is 1.6. A normal
loop lasts about 4 hours, so the fade is felt only in long loops. The curve is
a placeholder rule. The Resources header's aether number is the pool plus what is left of the floor
(`getAetherAvailable`), so a new world with a floor of 6 shows 6 at once. Its tooltip carries one line (what is left and
when it next drops), and the City Center's Diffusing Aether tab, shown while a
floor was bought, has the starting and current floor, the time until the first
drop, the crystals spent and a table of the curve.

**Design numbers** (code = in the repo, derived = computed, placeholder = tunable):

| Number | Value | Source |
|--------|-------|--------|
| Crystallizers per hall | 2 | code (`extraJobSlots` + the base slot) |
| Pull rate | 0.012 per worker per second | placeholder |
| Aether captured by 2 crystallizers alone in 5,400 s (1.5 h), neutral stats | 4,064 (sd 125, 40 seeds) | derived: pool simulation |
| Crystals made in 5,400 s, same setup | about 164 (161 to 168, 4 engine runs) | derived: real engine |
| Crystal yield | 1 per 25 aether | placeholder |
| Floor of 30 | 150 crystals | derived from the cost curve |

So 1.5 hours of dedicated crystallizing (no other pullers) buys a floor of
about 30 with 10 to 15 crystals to spare. A floor of 30 alone gives each
infuser 0.012 × 30 = 0.36 aether/s, short of its 0.45 need, so it helps the
pool without carrying the infuser on its own.

## Unlock chain

1. The Faith buy **Foundation - Shamanist Aether Rituals** (1 FP, once) is
   offered only to an avatar with the `mana_instinct` skill (granted when
   village 3 turns friendly). It grants the `shamanism` skill.
2. The skill makes the tech **Shamanist Aether Rituals** (10 research) appear.
3. The tech unlocks the **Shaman Hut** (Residential Block, 10 wood, +1
   housing, one shaman slot), limited to one copy by `maxBuildings`, the same
   mechanism the shed uses. **Shamanist Rituals** (`shamanist_expansion_1`,
   9500 research, Classical, needs Monuments) raises the limit to 2 and a second
   **Shamanist Rituals** (`shamanist_expansion_2`, 45000 research, needs the
   first) raises it to 3, via `maxBuildingUpgrades`.

## The district boost

Aether the shamans capture each second gives a production multiplier:

```
boost = 1 + SHAMAN_BOOST_COEF × log10(1 + capturedPerSecond)
```

`capturedPerSecond` is the pull rate above, read from the pool as it stands.
With no staffed shaman or an empty
pool the boost is ×1.

The boost is a terminal multiplier on the production of every job whose
building sits in the **boosted district**, stacked with the other terminal
multipliers (see `rebirth.md`). Consumption is not boosted. The rates, the
resource breakdown and the job tooltip all read the same multiplier as the
tick.

A district is a building category on the Buildings tab: the category headings
are the options in the shaman fallback dropdown/prioritization. A building belongs to its category's
district (`getBuildingDistrict` in `src/data/mana.ts`). The smiths sit in the
category of the casters they boost, since they make nothing for the boost to
multiply. The boost can never land on the Residential Block, Mystic Circle (Compactor
Hut, Scrying Pavilion, Infusion Chamber, Crystallization Hall), Storage or
Commercial Core categories. The Steamworks Quarter (Brass Foundry, Steam Works,
Steam Engine House) is a district of its own, apart from Metalworks, so one boost
never covers the metals and the steam line at once.

## Choosing the district

The Settings tab holds **Shaman attunement** (shown with `mana_instinct`),
stored on world state and kept across loops:

| Option | Follows |
|--------|---------|
| Follow all monuments being built (remaining cost) — default | the sum of every monument being built, by remaining bill |
| Follow the cheapest monument (total cost) | the monument with the smallest whole bill |
| Follow the cheapest monument (remaining cost) | the monument with the smallest unpaid bill |
| Follow the most expensive monument (total cost) | the monument with the largest whole bill |
| Follow the most expensive monument (remaining cost) | the monument with the largest unpaid bill |

In every option the boost goes to the district that would produce the largest
share of the followed bill. **When no monument is being built, boost:** names
the district used otherwise (default Metalworks).

- **Being built** means at least one step is paid and the copy is unfinished
  and its build is still toggled on. A monument the player switched off is
  ignored.
- **Cost value** is `amount × baseFactor` summed over the bill; influence
  lines are left out. The remaining bill is the copy's bill times the unpaid
  fraction.
- **Resources that need no help.** A capped resource in the bill counts for 0
  (in the district values and in the cheapest/most-expensive comparison, for
  both the total and the remaining reading) when either its stock is at its
  cap, or its stock is at least `SHAMAN_NEAR_CAP_FRACTION` of the cap and
  also at least `SHAMAN_STEP_STOCK_MULTIPLE` steps of that resource, where a
  step is 1% of the resource's amount in the copy's whole bill. Uncapped
  resources always count. This only changes which district or monument the
  attunement picks: the boost on that district and the overflow into influence
  are unchanged, and the other lines of the bill keep steering. When every line
  of the followed bill counts for 0, the fallback district applies.
- **A resource maps to the district of the job(s) that produce it**, derived
  from the job and building catalogs (`RESOURCE_DISTRICTS`). A resource made in
  several districts splits its value evenly; one no boostable district makes
  counts for nothing.
- **Ties** between monuments go to the earliest in the catalog; ties between
  districts to the earlier in category order.
- **Hysteresis.** The boost only leaves its current district when the new top
  district's value is at least `SHAMAN_SWITCH_MARGIN` above the current
  district's, so near-equal districts do not trade the boost back and forth
  as the remaining bills shrink. The fallback district applies at once.

The Shaman Hut's tooltip names the boosted district and its multiplier.
