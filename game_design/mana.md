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
  `MANA_PULSE_BASE` × a random factor in `[1 - MANA_PULSE_SPREAD, 1 + MANA_PULSE_SPREAD]`.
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
- **Decay.** The pool halves every `MANA_HALF_LIFE`: each tick it is
  multiplied by `0.5^(tickSeconds / MANA_HALF_LIFE)`.
- **Tick order.** Production reads the pool as the last tick left it. Then the
  tick adds any due pulse, takes the shamans' pull, and decays what is left.
- **Visibility.** The pool indicator needs only `mana_instinct`. The
  `aetheric_influence` resource stays hidden until the avatar knows
  `mana_knowledge`.
- **Seeding.** A new world and a time travel get a fresh seed and an empty pool. A
  save written before aether existed loads with an empty pool, a fresh seed, and
  `lastPulseTime` on the last whole interval, so it owes no backlog.

## Shamans

Every staffed shaman pulls `SHAMAN_PULL_RATE` of the current pool per
second, multiplied by the stat factor of the shaman's **manaSensitivity**
(stat ÷ 100; the species catalog sets each species' value). The pull drains the pool: per tick
`pull = SHAMAN_PULL_RATE × tickSeconds × pool × Σ factor`. In the long run
`shamans × rate` against the decay rate (ln 2 / half-life) splits the inflow:
the shamans catch `k / (k + λ)` of it, with `k = shamans × SHAMAN_PULL_RATE` and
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
  unlocks the **Scrying Pavilion** (Residential Block, +1 housing, one diviner slot; see `buildings.ts` for the cost); each level allows one more.
- **Pull order.** The pullers take their share in job priority order: each
  takes its rate (`SHAMAN_PULL_RATE` for a shaman, `DIVINER_PULL_RATE`
  for a diviner) × sensitivity factor × workers of what the pool still holds, so a puller higher in the Jobs tab leaves less to those below. The
  shamans' boost reads the shamans' own share; the pool is drained by every
  puller's share.
- **Working.** The diviners work while each captures on average at least
  `DIVINER_AETHER_NEED` aether per second. Below that they are starved:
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
multiply. The boost can never land on the Residential Block, Storage or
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
