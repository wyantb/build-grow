# Time Travel

A time travel throws the village away and starts a new one. The people carry
over with better genes.

**Terms.** Players see *Time Travel* (the tab, the act and its buttons) and
*Loop* (one run of the world: "Loop 3", "FP earned across all loops"). The
code, saves, debug states and this file's name keep the original word
`rebirth` (`rebirth.ts`, `pendingRebirth`, `rebirthCount`, the `'rebirth'`
story entry type), so saves stay compatible. If a deeper layer such as
ascension arrives, the tab can be relabeled and loops wrapped by it.

## The rules

- **A time travel is earned, not bought.** A time travel opens
  once three things are true at once:
  1. **A monument is complete (100%)** — building the first monument opens the
     time travel (see `monuments.md`). Unfinished progress does not count.
  2. **The world has reached Spring day 14** — the `gameTime` gate in `canRebirth` (the calendar reads day 14 of Spring, the first season).
  3. **The people have food** — the food stock is above zero, so a starving
     world cannot time travel.

- **The Time Travel tab appears once the world can time travel.** It is hidden until
  the first two conditions are met (a starving world keeps the tab, with the food line unmet), so the mechanic stays out of the way until it
  matters. The panel lists the conditions and which are still unmet.
- **The button takes two clicks.** The first click on "Time Travel" reveals a
  second button, "Really Time Travel?". The second click starts the time travel. A
  time travel is never a single stray click.
- **The time travel view is not the village.** It has no buildings, no jobs and
  no resources. The player is out of the world until they confirm. A time travel
  is irreversible: once the second click starts it, there is no way back to
  the village that was left behind.
- **Confirming starts a new world.** The new world is a fresh game: the same starting population, housed by the City Center, and no huts. The species carry the
  stats the time travel gave them. The world may end up exactly as it started:
  a time travel with no luck improves nothing.
- **The allocation is remembered.** Confirming a time travel, normal or
  challenge, records the composition it started with in
  `prestige.lastComposition`, which never resets. The next time travel opens
  with that allocation, shared by the Loop tab and the challenge dialog, kept
  as far as it still fits: species are taken in catalog order, each limited to
  the lives the pool offers now, and the total never passes the village's
  lives. A species no longer in the pool is dropped and a species with fewer
  lives keeps fewer. Whatever no longer fits stays unplaced for the player to
  fill; no other species is added in its place. With nothing remembered, the
  allocation is the default species plus the lives other pooled species earned.

## The time travel view

Entering the view pauses the game, and the pause cannot be lifted while the
view is open (the header button and the space bar do nothing), so no game time
passes there. The new loop starts paused.

Five tabs:

- **Avatar.** The text "This is You!" and the avatar's **skills**: permanent
  capabilities that survive time travel (see `monuments.md`, "Skills").
  Hidden skills are left out.
- **Species.** One sub-tab per species in the world. The most populous
  species opens first, because that is the species the player spent the
  most time with. Each species shows its stats before and after the
  time travel, as a table of `Stat | Stat Before -- Stat | Stat After`.
- **Faith.** The Faith Power panel. It shows the Faith Power the
  departing world earned (the friendly-village count, gated on Spring day
  14) and the banked total, plus the catalog of permanent point-buys. The
  player spends here before confirming; the buys apply to the next world.
  See the "Faith Power" section below.
- **Loop tab.** Where the player carries a normal time travel out, with the
  regular rules, from one Loop button.
- **Challenge tab.** A top-level tab beside Loop, shown with the
  `quest_for_power` skill or while a challenge is active. It shows tabs
  for the challenge types and, under them, for the type's challenges; the
  chosen one's Select Challenge button opens a dialog with its details and the
  species allocation (see `challenges.md`), whose Start button begins the
  challenge loop. A `reset` challenge uses the standard challenge reset; an
  `infinite` one carries everything a normal loop does. While a challenge is
  active a cancel button takes the list's place, behind a confirm dialog.
  The elf is on offer only once the first village is friendly: a village's
  `friendlyBoost.rebirthSpecies` (e.g. `{ elf: 1 }` for the first village and `{ gnome: 1 }` for the fourth, Per-Thoth) adds
  that many lives of the species to the time travel pool each time a time travel
  begins while the village is friendly. A village's `discoveryStoryId` fires
  its story beat once ever when it is first discovered, and its
  `friendlyStoryId` fires one once ever when it turns friendly (every village
  has both). A village may also carry a `secondLifeFriendlyStoryId`, fired
  once ever when it turns friendly while exactly one time travel is done (the
  first village has one).
- **Settings.** Save/load and reset controls, available mid-rebirth.

The stats shown are all eight: strength, dexterity, constitution,
intelligence, wisdom, charisma, aether efficiency and faith efficiency. A time
travel rolls only the first six.

## Choosing better genes

- **Each core stat is rolled on its own.** The six core stats are rolled
  separately, so a population can pass on a better strength and a better
  wisdom without either of them costing the other anything.
- **The roll is a normal distribution.** One person passes on a larger improvement rarely, a smaller one more often, and otherwise passes on nothing (`THREE_POINT_CHANCE`, `TWO_POINT_CHANCE`, `ONE_POINT_CHANCE` in `src/systems/rebirth.ts`).
- **Only better genes are chosen.** A stat never goes down. The player
  picks the best of their population, not an average of it.
- **The people the village bred get one roll each.** A village that grew by many has that many chances at each stat, and the best of them is what the species ends up with. A larger population is more likely to
  improve. The lives the village started with do not roll, so a species
  that bred nobody does not roll at all.
- **Aether efficiency does not improve.** It is shown in the table, but a
  time travel never raises it.

The rolls are made when the time travel begins, not when it is confirmed, and
they are saved with the world. A player who reloads the page in the middle
of a time travel is shown the same numbers they were shown before, and gets
the same result when they confirm.

## The prestige ledger

A time travel carries over more than genes. A `prestige` subtree on
`WorldState` survives time travel wholesale (copied onto the fresh state in
`confirmRebirth`, the same way `rebirthPool` is). It never participates in
the tick; it is a ledger. It holds:

- `faithPower` — banked, unspent Faith Power (a loop-type resource: it
  never resets).
- `purchases` — which Faith buys are owned, and to what tier/count.
- `influenceHistory` — per influence type (`cultural_influence`,
  `production_influence`, `scientific_influence`, `aetheric_influence`), a ring (`INFLUENCE_HISTORY_DEPTH` deep) of prior births' snapshots, most-recent first:
  `WI(1)` is the latest loop, `WI(2)` the one before, and so on. A first-ever loop has empty rings.
- `rebirthCount` — display only; not a gate.
- `faithPowerEarned` — Faith Power earned across every loop (time travel gains
  and monument grants), gross of spending. A display counter; it never resets.
  A save written before it existed has it rebuilt on load: the sum of the
  `faithPowerGained` its time travel story entries recorded, never less than the
  Faith Power still banked.
- `skills` — skill ids the avatar knows. Permanent; a new world starts with
  the starting skills (`research_skill`), and a village's discovery can
  grant one (village 2's discovery grants `faith_instinct`; village 3's
  friendship grants `mana_instinct`; the first monument grants `inspiring_faith`;
  researching Electricity grants the hidden `electric_useless`, which is never
  announced in the story log).
- `activeChallenge` — the id of the challenge the player is in, or null. It
  survives a normal Loop.
- `challengeCompletions` — completions per challenge id. Never resets.
- `boostPreferences` — the player's wrench choices for configurable booster
  jobs (the steam engineer): job id, target tech id, on or off. They survive
  time travel; see `jobs.md`.

The per-run influence resources (`cultural_influence`,
`production_influence`, `scientific_influence`, `aetheric_influence`, and the
derived `world_influence`) live on `resources` (so they reset each birth); only
their history snapshots persist, on `prestige`.

## Faith Power

A loop-type prestige currency: earned at time travel, spent on permanent
point-buys, never resets.

**Earning.** When a time travel begins (and the world has reached Spring day
14), `faithPowerGained = friendlyVillageCount`: each friendly village earns one Faith Power.
The gain is banked onto `prestige.faithPower` (and counted in
`prestige.faithPowerEarned`) when the time travel begins. Monument Faith
grants count toward `faithPowerEarned` too. Each loop's history entry
snapshots the running total, shown in its stats as "Faith Power earned (all
loops)"; the stats do not show final population.

**Spending — point buys.** A catalog of permanent upgrades purchased with
Faith Power, presented in the time travel view's Faith tab. Buys apply to the
*next* world. Faith Power can only be spent in the time travel view. Purchases
are permanent; the avatar/story dialog's Purchases tab lists every one made
to date, read-only, each with its description as a tooltip and a level count
`(n)` from the first buy of any repeatable or leveled buy.

Costs, percentages and level counts live in `src/data/faithBuys.ts` (and on the
monument defs for Devotion); this table names the mechanism.

| Buy | Repeatable | Effect |
|-----|------------|--------|
| Foundation - Steel | once | Grants the Steel skill (later post-coal-mining techs will require it) |
| Foundation Storage | once | Percentage boost to non-research storage caps |
| Foundation Research Cap | once | Percentage boost to the research storage cap |
| Foundation Productivity | once | Percentage boost to raw and manufactured production (not the aether-manufactured infuser outputs) |
| Foundation Craftsmanship | once | Percentage boost to manufactured production; the early, cheap copy of a Craftsmanship buy, which stacks with it |
| Foundation - Shamanist Aether Rituals | once | Needs the `mana_instinct` skill to be offered. Grants the `shamanism` skill, which opens the Shamanist Aether Rituals tech (see `mana.md`) |
| Foundation - Informed Infusion | once | Needs the `aether_study` skill (village 6, friendly) to be offered. Grants the hidden `informed_infusion` skill, which opens the Influenced Infusions tech (see `mana.md`) |
| Hoarding | forever | Percentage boost to non-research storage cap per buy |
| Scholarship | forever | Percentage boost to research storage cap per buy |
| Insight | forever | Percentage boost to research production per buy; multiplies the tick's whole research yield like the librarian and stacks multiplicatively with it. Yield and Craftsmanship never touch research |
| Yield | forever | Percentage boost to raw material productivity per buy |
| Craftsmanship | forever | Percentage boost to manufactured resource productivity per buy (not the aether-manufactured infuser outputs) |
| Single Yield | levels per raw resource | Boosts production of one raw resource per level; the final level doubles the total boost |
| Lineage | per-species-per-stat | Raises one species stat |
| City Vault | per-resource | Flat storage for one resource, at an exponentially rising cost |
| Smith Perks (bronze / iron / steel) | 2 steps per smith perk, bought in order | Step 1 makes the smith's tool improvement compound per worker; step 2 opens a tech in future worlds that extends the improvement to the matching caster |
| Production Influence | one-time; needs the `faith_production_knowledge` skill (village 4, friendly) | Raw and manufactured production co-produces production influence at the overflow rate, in place of overflow influence; a source at its cap takes the capped multiplier and cap bonus |
| Capped Influence | levels bought in order; needs the `faith_production_knowledge` skill | Raises the capped multiplier a level at a time |
| Building Queue | one-time | Grants the hidden `building_queue` skill, which opens the building queue (see `buildings.md`, "Building queue") |
| Instinctive Memory | one-time | Grants the hidden `instinctive_memory` skill: every tech researched in any loop shows on the research tab and can be queued (see `technology.md`, "Research queue") |
| Birth Policy: Preserved | one-time; needs `BIRTH_POLICY_MIN_SPECIES` chooseable species; Lineage tab | Births go to the species furthest below its starting share, so the starting mix holds at every multiple (see "Birth Policy: Preserved" below) |
| Monument Devotion (Forge Devotion) | levels, one buy per monument | Level 1 makes that monument's finished copies Temple Boost slots, level 2 unlocks its cap bonus (with the copies; see `monuments.md`) |

- The repeating % buys (Hoarding, Scholarship, Insight, Yield, Craftsmanship) are
  **flat-cost-forever**: the cost never rises with the count owned.
- **The Faith screen is split into tabs**, one per class of buy: Upgrades (the
  simple buys and Single Yield), Monument Devotion, Smithing Perks, Lineage,
  City Vault and Trade (Trade Partners and Extra Trade Routes, once the
  `merchant_expertise` skill is known). A tab that offers nothing is hidden
  (Smithing Perks until the hidden `smithing_mastery` skill is known, and again once every line is maxed). Upgrades is the default tab.
- **Seen options** are tracked in `prestige.faithSeenOptions`, a list of option
  ids that never resets, so it survives time travel and is saved with the world.
  The ids are the simple buy id, `single_yield`, `devotion:<monumentId>`,
  `smith_perk:<jobId>`, `lineage:<stat>` (one per stat, shared by every
  species), `city_vault:<resource>`, `trade_partner:<resource>` and
  `extra_trade_routes`. Viewing a tab (the active tab counts as viewed on open,
  and an option that appears while the tab is open counts at once) marks every
  option the tab offers as seen. A tab holding an offered option that is not in
  the list is new, and its label carries "(New!)". The engine derives the
  offered options per tab (`getFaithTabOptions`) and the panel renders from the
  same list.
- **Lineage** raises a species stat. The cost depends on the band the stat's current value sits in, rising with each band (`floor(value/band) + base`), and raising **manaSensitivity** costs a multiple of the other core stats (see `src/data/faithBuys.ts`).
- **Birth Policy: Preserved** is a one-time buy (id `birth_policy_preserved`, a later-game quality-of-life buy) at the top of the Lineage tab, above the species sub-tabs.
  It is offered once the player can choose at least `BIRTH_POLICY_MIN_SPECIES` species for a time travel: the default species, every species in
  the rebirth pool, and every species a friendly village's DNA adds
  (`getChooseableSpeciesState`), so village 4's gnome counts the moment that
  village is friendly. Once owned, a birth no longer rolls its species.
  `pickPreservedBirthSpecies` gives the child to the species with the lowest
  count per person it started the loop with (`startingCount`); ties go to the
  species that started with more people, then to the one earlier in the roster.
  A start in proportion therefore stays in proportion at every multiple, and between multiples any species can lead by at most one. Species that
  started with no one never receive births. The pick draws nothing from the
  seeded source, and a birth only ever adds a person: nobody is removed or
  replaced. The game has no deaths today.
- **Monument Devotion** is the faith-buy section holding one Devotion buy per
  monument that defines `devotion` (name and level costs live on the monument
  in `monuments.ts`): **Forge Devotion**, **Scientific Devotion** and **Muse Devotion**, levels bought in order. The ledger
  key is `devotion:<monumentId>` and the level is its purchase count, capped at
  the monument's top level, so a third Forge buy is refused. A monument's
  gates read only its own Devotion level from `prestige.purchases`.
- **Smith Perks** is the faith-buy section (below Monument Devotion) with one
  two-step buy per smith job; it shows while any line has a step left. Every
  line requires the hidden `smithing_mastery` skill (`requiresSkills` on
  `SMITH_PERKS`), which nothing grants yet: it is meant for a future challenge.
  Without it the section is hidden and `purchaseSmithPerk` refuses; levels
  already owned keep their effect. The
  ledger key is `smith_perk:<smithJobId>` and the level is its purchase count,
  capped at its step count. Step 1 makes that smith's per-worker tool improvement compound:
  with the usual additive rule, `n` workers at rate `r` give `1 + n×r`; with
  the buy they give `(1 + r)^n`, and each matching researched tech multiplies in
  the same way. Step 2 grants a skill (`bronze_forging`, `iron_forging`,
  `steel_forging`) that opens a tech (Bronze Crucible, Iron Bellows, Converter
  Lining). Researching it adds the matching caster to the smith's `byTech`
  boost: bronzesmith to Bronze Caster, blacksmith to Iron Smelter, steelsmith to
  Steelworker, at the smith's own rate.
- **Single Yield** is one row directly below Yield in the Upgrades list. Its
  button opens a dialog with a row per raw resource the avatar has ever
  discovered: the resource has no unlock tech, or its unlock (or reveal) tech
  is in `prestige.discoveredTechnologies`, the cross-loop researched-tech
  ledger Instinctive Memory reads. Each resource has its own three-level buy
  (a flat cost per level, in `SINGLE_YIELD_COSTS`). The ledger key is
  `single_yield:<resource>` and the level is its purchase count, capped at its level count. Each level adds a percentage to that resource's production, and owning every level doubles the total. It
  multiplies on top of Foundation Productivity and Yield for that resource
  only, and never applies to consumption.
- **City Vault** adds flat storage to the city center for one named resource. The *n*-th buy of a given resource costs exponentially more than the last. Different resources track
  independently. Only capped resources are eligible; gold is excluded by
  its `capped` flag.

The % storage and productivity boosts stack as **terminal multipliers**
on the cap / net rate, never folded into `getJobFactor`. The stacking
order for a producing job's net rate is:

```
netRate = (base × statFactor × toolBoost × faithProductivity × templeBoost × shamanBoost)
          − consumption
```

where `faithProductivity`, `templeBoost` and `shamanBoost` are each
`≥1` and stack multiplicatively. `shamanBoost` is 1 unless the job's building
sits in the district the shamans boost, and it applies to every resource the
job produces (see `game_design/mana.md`). The world aether pool and the shaman
settings are per-world: the pool resets at time travel, the settings carry over
with the rest of the `settings` bundle (tooltip delay, pause, save on exit,
research queue order, building queue order, shaman attunement, story log settings), which is copied
across, never reset.

## World Influence

A second prestige layer, but unlike Faith Power it is **derived, not
banked**: World Influence is the live sum of four accrued influence
resources, read at the moment it is needed, never accumulated tick by
tick. Prior births' influences compound into faster influence and the
monuments' Temple Boosts.

### The four accrued influence resources

Four influence resources are **true accrued resources** — they reset
each loop and accumulate tick by tick:

- **`cultural_influence`** — co-produced: a resource's `productionInfluence`
  flag yields influence in proportion to the base factor produced. `plays` (the
  Theatre/Drama Guild chain) feeds it fully; `discourse` feeds it half (the
  other half goes to scientific influence). Together with scientific
  influence it promotes outsider villages to friendly (see `game_design/market.md`).
- **`production_influence`** — accrued every tick, before resources are
  clamped to their caps. When a capped raw-material or manufactured
  resource is still being produced past its cap, the discarded overflow
  becomes `overflow × baseFactor` of this resource (raw materials divided by
  `RAW_INFLUENCE_MOD`), times the **capped multiplier** (a base value, raised by the Capped Influence Faith buy). With the
  **Production Influence** Faith buy owned, raw and manufactured resources
  co-produce instead, as culture and science do: every unit a job produces
  yields `baseFactor` (÷ `RAW_INFLUENCE_MOD` for raw materials) of this
  resource alongside the resource, and their overflow pays nothing, so no
  unit is counted twice. A source at its cap at the start of the tick takes
  the capped multiplier and the monuments' cap bonus on that co-produced
  influence. A resource that
  carries `productionInfluence` (plays) is excluded: it already pays out
  `cultural_influence` at production, so its overflow never also becomes
  production influence.
- **`scientific_influence`** — accrued every tick, before the clamp.
  When research is capped but still generating, the discarded research
  becomes `overflow × SCIENTIFIC_INFLUENCE_FACTOR`. It is also co-produced: `manuscript` feeds it fully and `discourse` feeds half of its
  influence, in proportion to the base factor of net production.

- **`aetheric_influence`** — accrued every tick by the jobs that pull aether
  from the pool: `AETHERIC_INFLUENCE_PER_AETHER` per unit of aether actually drawn (see
  `game_design/mana.md`). It has its own history ring and is a component of
  World Influence, but no monument reads it yet: the monuments' influence sinks
  and their `historyLookback` reads are on the other three influence types.

A co-producing source (plays, discourse, manuscript) that sits at its cap at
the start of the tick multiplies its co-produced influence by the same capped multiplier and adds the monuments' cap bonus.

The accrual (`production_influence` and `scientific_influence`), cap bonus
included, and the aether pull's `aetheric_influence` are multiplied by an **accrual multiplier** (below) before it is added.
Co-produced influence (the cultural share and the scientific share from
plays, discourse and manuscripts) arrives at the realized net production rate
(each job's production minus consumption, summed per source), not from
overflow, and is multiplied by the accrual multiplier too. So is influence a
job produces directly (e.g. the dramaturge's cultural influence): any resource
in the `influence` category that a job's production term names is scaled by
the multiplier.

### World Influence is derived

`world_influence` is **not** an accrued resource. It is a derived
property, computed at the point of read:

```
world_influence = cultural_influence + production_influence + scientific_influence + aetheric_influence
```

It is never written by the tick. Its value follows the four components
live, so a snapshot taken at time travel captures the world's total momentum
at that instant. Only the snapshot survives, on
`prestige.influenceHistory`; the four components (and the derived
value) reset each loop. Faith Power is the only resource that never
resets.

The current birth's influence does **not** boost the current birth —
the multipliers below read the history ring, not the live value.

**The log multipliers.** Both are unlocked and computed per monument
type (see `monuments.md`): a monument reads one snapshot of its own
influence, `historyLookback` loops back (the Forge reads `WI(1)` of
`production_influence`, the Unknown `WI(2)` of `scientific_influence`, the Muse
`WI(3)` of `cultural_influence`), `WI`. A third effect, the
**cap bonus**, needs no history: a monument type's third finished copy, with
its Devotion level 2, adds
`copies × log10(cap)` influence per second for each capped resource feeding its
influence type, added to the overflow gain before the accrual multiplier
(see `monuments.md`).

1. **Temple Boost** — with a monument type's Devotion level 1, each of its
   finished copies is a slot the player assigns to one job (see
   `monuments.md`, "World Influence boosts"). The job's production is
   multiplied, every tick:

   ```
   slotFactor(i) = clamp≥1(1 + log10(WI(i)) / WI_TEMPLE_BOOST_DIVISOR)
   ```

2. **Influence accrual multiplier** — applied every tick to the overflow that
   becomes new influence. Unlocked by the monument's
   **first** finished copy, and flat after that:

   ```
   villageMultiplier = VILLAGE_INFLUENCE_MULTIPLIER ^ max(0, friendlyVillages − 1)
   accrualMultiplier = villageMultiplier × Π clamp≥1( log10(WI(i)) )   over unlocked monuments
   ```

   It is universal: it scales every influence's overflow accrual (production
   and scientific), whichever type the monument reads. The village part
   (`VILLAGE_INFLUENCE_MULTIPLIER`) needs no monument and no history: every friendly village after the first multiplies all new influence, compounding. The first
   village is left out so the first loop's pacing does not change. Village
   status is per-world, so the village part resets each loop. The Diplomacy
   tab shows the current value.

A first-ever loop (no history) or a world without the matching monument
copies → ×1.

Both multipliers clamp to `≥1` so a fresh player is never penalized.

**Villages do not gate on World Influence.** A discovered village turns
friendly when `cultural_influence` **or** `scientific_influence` reaches its
threshold (whichever is higher; they do not add). Each village's `friendlyThreshold` is on its def in `src/data/villages.ts`, rising steeply from village to village. Village 5 grants `mana_knowledge` when friendly; village 6 (Atlantis) needs some infused oil held to turn friendly and grants `aether_study`. The thresholds are sized around the village multiplier so each loop reaches about one more village. World Influence drives the accrual multiplier and the production
boost, not village thresholds.
See `game_design/market.md` for village diplomacy.

## Equipment

Equipment is per-loop gear the avatar carries into the next world
(`src/data/equipment.ts`). It lasts one loop: it degrades over the loop and is
not preserved, so the next time travel replaces it with whatever that time
travel compacts. The world holds it in `equipment` (equipment id to count) and
the pending time travel holds the next world's in `pendingRebirth.equipment`.

**Compaction.** Compaction turns influence into compacted influence, which
equipment takes. Its first appearance is an automatic story beat that happens
once across all loops (`prestige.compactionDone`, which never resets). The
first time travel that begins with the `faith_production_knowledge` skill and
at least `COMPACTION_FAITH_POWER_COST` Faith Power (after the gain is banked) deducts it automatically, makes one compacted influence (`pendingRebirth.compactedInfluence`),
and fires `story-proto-diviners-staff`. That one is forced onto the Diviner's
Staff. In every loop, each copy the influence compaction project finished (see
`game_design/compaction.md`) adds one more compacted influence, left unspent.

The Loop tab's Influence Equipment sub-tab spends it with `<` and `>`
buttons like the species lives (`setEquipmentAllocation`; an allocation past
what was compacted, or past an equipment's `maxCount`, is rejected). The Diviner's Staff has a `maxCount` of one, so a later loop may spend on it once or not at all. Confirming is refused, by the engine and the button, while any
compacted influence is unallocated and some equipment could still take it.
An equipment may carry a `cost` (compacted influence per copy) and
`requiresSkills`: the **Aether Crystallizer** costs more than the default and needs the village 5
skill (`mana_knowledge`); it is not offered without it, and unlocks the
Aether Crystallization tech (see `technology.md`). The **Aether Siphon** has no `maxCount` (any number can be bought), needs the same skill, and each copy adds a flat amount to the base size of a world aether pulse and to the aether pool's half-life (see `mana.md`). More equipment options are planned.

**Aether floor.** When the world holds aether crystals, the Loop tab also
has a Diffusing Aether section: `<` and `>` choose a floor (`setAetherFloor`),
priced in crystals by `getAetherFloorCost` (see `mana.md`), held on
`pendingRebirth.aetherFloor`. Confirming carries the crystals, less the floor's
cost, and starts the next world with `aetherFloor`. A Challenge Loop buys no
floor, and its standard reset zeroes the crystals, the equipment and the World
Influence history.

**Effects are data.** An `EquipmentEffect` is one of three kinds.
`resourceProduction` is a multiplier: every job's production of one resource is
multiplied (consumption is untouched), folded in with the engine's per-resource
production multipliers, and owned copies multiply. `aetherPulse` and
`aetherHalfLife` are flat additions to the base pulse size and the half-life in
seconds; owned copies sum. The Diviner's Staff only opens the Diviner
Dedication tech, the Aether Crystallizer only the Aether Crystallization tech,
and the Aether Siphon carries the two aether effects.

**Visibility.** Both views need the `faith_production_knowledge` skill and
show the pending equipment during time travel, else the world's. The Confirm
tab has Species, Influence Equipment and Diffusing Aether sub-tabs, the latter listing every
equipment option; the in-game info dialog has an Equipment tab between Dr Aether
and Story. See `ux_design/general-ui.md`.

The option menu in `aether-brainstorm.md` is not built. The Loop tab shows
the copies finished this loop and the copies the last loop finished.

## The seeds

Births are reproducible. `WorldState.rebirthSpeciesSeed` is a short lowercase alphanumeric string (readable, saved with the world, carried across loops). The
birth roll and the newborn's species pick each read it, make a Mersenne
Twister (`pure-rand`) from it, take their value, and write a fresh seed back
(`src/systems/seededRandom.ts`). The same seed and the same sequence of draws
give the same births. A brand-new world gets a random seed; a save that lacks
one gets a random seed on load.

`WorldState.discoverySeed` works the same way for explorer cache finds (the
explorer is the first entity that makes discoveries). It is a separate seed, so
the births and the finds do not disturb each other's sequences.

An engine built with an injected random source draws both from that source
instead (tests, the pacing sim's first-birth runs); `seededRolls` overrides
either default.

## What this is not yet

The stat rolls use `Math.random`, so they cannot be reproduced. Village 5
(Srivijaya) has no building prereqs, but it is found only once enough divination time is built up (see `mana.md`), and its friendly threshold is a placeholder.
The reachability of the village-influence curve under the compounding
accrual multiplier is tech debt to model via playtesting. See
`tech_debt.md` for the planned work.
