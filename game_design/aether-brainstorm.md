# Aether brainstorm: diviners, influence compaction, the aether chain

Status: ideas only, nothing here is decided or built. Everything marked
**OPEN** is a decision for Brian. This is the aether-and-influence half of
`scaling-brainstorm.md` (WI wipes, village gates, the oil sketch live there
and are not repeated). The aether rules as built are in `mana.md`; the
monument and WI rules are in `monuments.md` and `rebirth.md`.

Numbers below come from the current data files and from the
`brian3RbReady` and `brianLoop4TempleBoost` saves. They are back-of-envelope.
No pacing sim was run.

## 1. What the numbers say today

### The world aether supply is tiny

- A pulse is 60 aether x [0.5, 1.5] every 60 s, so the **whole world makes
  about 1 aether/s** on average. The pool halves every 90 s, so it sits around
  100 to 160 in steady state with a shaman or two (loop 4 save: 88).
- A puller (shaman) takes `0.0025 x pool x sensitivity/100` per second. At a
  pool of 100 that is 0.25/s for an elf (100), 0.19/s for a gnome (75) and
  0.01/s for a human (5).
- Eight neutral shamans catch about 72% of the inflow, which is about 0.7
  aether/s in total. **Nothing in the chain can ever exceed that** unless
  pulse size, half-life or the number of pulses grows.
- The district boost is `1 + 1.5 x log10(1 + captured/s)`, so one gnome shaman
  at a pool of 88 gives about x1.12, and eight elves about x1.36. Aether is
  currently a mild bonus, which is fine, but it means a real production chain
  has to be sized against about 1 aether/s, or the supply has to scale. See
  section 5.

### What loop 3 ended with

| Snapshot (`brian3RbReady`, 7821 s = 2h10m) | cultural | production | scientific | total |
|---|---:|---:|---:|---:|
| WI(1) at the end of loop 3 | 259M | 80.8M | 218.6M | **559M** |
| WI(2) (loop 2) | 9.5M | 3.1M | 4.4M | 17M |
| WI(3) (loop 1) | 79k | 60k | 168k | 0.3M |

Growth is back-loaded, **by design** (Brian): production is meant to peak
once population and booster jobs are maxed, and that peak is the edge each
loop's climb builds toward. `brian3RbReady` descends from `brian3Monu2`
(5970 s, just after the Monument of the Unknown: 6.1M / 1.7M / 2.7M, 10.5M
total), then went on to Artisans, optimized coal and the Temple of the Muse
(at 7560 s) before ending at 7820 s. Over those 1850 s (31 minutes) it added
about 548M, so roughly 300k influence/s on average, and more at the end.
The Muse's
`WI(3)` was empty in loop 3, so it added nothing that loop. Loop-to-loop
growth of cultural at snapshot: x121 (loop 1 to 2), x27 (loop 2 to 3). It is
slowing, but it is still enormous.

`brianLoop4TempleBoost` saves. They are back-of-envelope.
No pacing sim was run.

## 1. What the numbers say today

### The world aether supply is tiny

- A pulse is 60 aether x [0.5, 1.5] every 60 s, so the **whole world makes
  about 1 aether/s** on average. The pool halves every 90 s, so it sits around
  100 to 160 in steady state with a shaman or two (loop 4 save: 88).
- A puller (shaman) takes `0.0025 x pool x sensitivity/100` per second. At a
  pool of 100 that is 0.25/s for an elf (100), 0.19/s for a gnome (75) and
  0.01/s for a human (5).
- Eight neutral shamans catch about 72% of the inflow, which is about 0.7
  aether/s in total. **Nothing in the chain can ever exceed that** unless
  pulse size, half-life or the number of pulses grows.
- The district boost is `1 + 1.5 x log10(1 + captured/s)`, so one gnome shaman
  at a pool of 88 gives about x1.12, and eight elves about x1.36. Aether is
  currently a mild bonus, which is fine, but it means a real production chain
  has to be sized against about 1 aether/s, or the supply has to scale. See
  section 5.

### What loop 3 ended with

| Snapshot (`brian3RbReady`, 7821 s = 2h10m) | cultural | production | scientific | total |
|---|---:|---:|---:|---:|
| WI(1) at the end of loop 3 | 259M | 80.8M | 218.6M | **559M** |
| WI(2) (loop 2) | 9.5M | 3.1M | 4.4M | 17M |
| WI(3) (loop 1) | 79k | 60k | 168k | 0.3M |

Growth is wildly back-loaded: `brian3RbReady` added about 548M in its last
31 minutes after Monu2 (see above). Loop-to-loop
growth of cultural at snapshot: x121 (loop 1 to 2), x27 (loop 2 to 3). It is
slowing, but it is still enormous.

`brianLoop4TempleBoost` (loop 4, 3331 s = 56 min, Forge copy 1 built, only village 1
friendly so far, 1 shaman, 5 FP) holds 152k
cultural / 22k production / 212k scientific. That is only a position on the
curve, not a prediction.

### Sanity check on 1.5B

- 1.5B is **2.7x the whole of loop 3's total WI** and 5.8x its best single
  type.
- Loop 4's accrual multiplier is the main lever. Product of
  `log10(WI(i))` over built monuments:
  - loop 3: Forge 6.50 x Unknown 5.22 = **34**.
  - loop 4, Forge only: 7.91 x 5.22 = 41 (x1.2 over loop 3).
  - loop 4, all three monuments built early: 7.91 x 6.64 x 4.90 = **257**
    (x7.6 over loop 3).
- Rough loop-4 end totals: **about 0.7B (Forge only) to 4B (all three
  monuments early)**. So 1.5B is genuinely on the edge: a player who
  neglects the Unknown and the Muse misses it, a player who builds all three
  clears it near the end and has room for a second at 3B only in the best case.
  That seems like a good place for a "steep minimum cost" to sit.
- It is only crossed in the last 15 to 25% of the loop, because the
  loop's productive peak comes late by design. That suits a staff made at the time travel screen.
- Because every multiplier is `log10(WI)`, **spending 1.5B at the time travel
  screen barely hurts the next loop**. Taking 1.5B off a 4B snapshot lowers
  `log10` from 9.6 to 9.4. If the compaction comes out after the snapshot, it
  costs the ring nothing. The real costs are the opportunity (monument sinks
  already eat the same pile; the Forge's copy 3 sinks 750M production
  influence) and village thresholds, which read the live stock (v4 is 250M in
  `villages.ts`).
- Village 5 and 6 thresholds follow the same x15 to x40 climb (v3 16M, v4
  250M), so v5 lands near 4B and v6 near 60B. Compaction is paid from total
  WI, v5 from one type, so they do not compete directly.

## 2. Diviners

### What Brian wants

A booster job like the steam engineer (a wrench to pick targets, per-engineer
additive boost) that draws aether like a shaman does. It only works while
enough aether is flowing, captures like a shaman, and warns if it was shut off
recently. Targets are the "rare" raw resources (the metal and coal miners).
Efficiency 0.9x shared, not 0.75x. Some divinations draw more than others.

> Note: the brief said diviners draw "like a chief". The chief job has no
> aether in the code (zero production and consumption), so I read
> this as "like a shaman". Say so if the chief was meant.

### Proposed shape (builds on existing pieces)

- **A diviner is a puller.** It adds to the same `sum of pull factors` the
  shamans use, so shamans and diviners compete for one pool (and for gnome and
  elf sensitivity). Shaman prioritization settings could later say who gets fed
  first. This keeps the world-pool idea honest: the aether you put into
  divining is aether you did not put into the district boost.
- **Threshold in captured/s, not pool size.** Each divination (target) needs
  its own diviner to capture at least `need` aether/s that tick, in the same
  units as the shaman boost. At a pool of 100 a neutral puller gets 0.25/s, so
  needs of 0.10 / 0.15 / 0.25 are plausible for ore / coal / deep metal.
  Pulse randomness (0.5x to 1.5x) means the pool swings roughly 100 to 160,
  so the higher needs genuinely flicker off after a weak pulse.
- **Off and warning.** A diviner whose capture fell below a divination's
  need within the last 5 s shows the idle-style warning ("the air is too thin
  to read the ground"). Same warning plumbing as the low-aether-efficiency
  species warning; `aetherTech: true` already marks aether jobs.
- **Targets and strength.** Raw "rare" resources: copper, tin, iron ore,
  coal, zinc (not wood, stone, food, clay, sand, lime). Steam engineers give
  x2 on casters; a diviner should be strong because the pool limits it:
  maybe +1.5 per diviner on one ore. **OPEN: size.**
- **Efficiency 0.9.** Reading it as the steam engineer's
  `1 + 0.75 x (N-1)` becoming `1 + 0.9 x (N-1)`: a second target costs 90% of
  the first, so almost no economy of scale. That fits a pool-limited booster
  (the pool is the real constraint). **OPEN: Brian meant it this way?** The
  other reading (extra targets cost 0.9x of the previous one each, a
  geometric curve) is gentler.
- **World-aether cost per divination** is the `need`, plus an optional
  per-divination drain on the pool (so deep metals also starve the shamans).
  **OPEN: need only, or need plus drain?** Need only is simpler and still
  makes metals compete with shamans through the pull weight.
- **Humans (sensitivity 5) cannot divine.** Same warning as shamans. Elves
  and gnomes are the diviners, which pays off the village 1 and 4 species
  unlocks.

### Why diviners are worth building

They give raw metal production a second, non-steam booster. Steam engineers
already power the casters downstream (2x), so diviners multiply the *input*
side and make the whole metal line (bronze to steel to brass to steam parts)
scale, which is what the steam chain and the oil chain will need. Without
diviners, the oil and steam end game is gated only by how many miners you can
house.

## 3. Influence compaction and the Diviner's Staff

### The mechanic as described

At the time travel screen the player may **compact** influence into a staff
for the next loop. Cost is at least 1.5B and `2^n` for more. It does not
survive loops (spend it on the screen or it goes poof). Each staff picks an
option. A gnome device is the in-world explanation (their influence and
machining knowledge).

### Cost rules, with options

| Rule | What it means | Notes |
|---|---|---|
| **Pooled (recommended)** | Pay `1.5B x 2^n` from total WI, drained pro rata from the three types | Simple, the compaction screen is one number. The snapshot ring is taken first, so history is untouched. |
| **Typed** | Each staff option names a type (see below) and costs `1.5B x typeWeight x 2^n` | Makes the player choose which influence to grow. Production is about 1/3 of cultural at loop 3, so its weight should be lower (about 0.35) or its options are unbuyable. |
| **Fixed type** | Everything costs scientific | Simplest, but one type only ever matters. |

**OPEN: pooled or typed?** Typed makes influence "feed more meaningfully",
which was the stated goal, so it is worth the extra screen.

### Cost scaling

`2^n` with loop-to-loop growth of x10 to x30 means affordability climbs faster
than price, so a loop-6 player could afford many staffs. Choices:
- Keep `2^n` and cap total staffs at the number of options (5).
- Use `4^n` or `10^n` so the count stays at 1 to 3 per loop. At x27 per loop,
  `4^n` gives about 2 more per loop at first.
- Make later staffs cost 1.5B x `fib` like monuments (1, 4, 6, 10, ...), the
  same ladder the player already knows.

**OPEN.** I would use the monument ladder, because the player already reads it
and it grows slower than `2^n` at first and faster later.

### Staff options (Brian's five, with notes and a type each)

| # | Option | Type (typed variant) | Notes |
|---|---|---|---|
| 1 | Research cap, or halve aether tech costs | scientific | Halving aether tech cost reuses the `aetherTech` flag and is cleaner than a cap, since the research cap already has a +25% FP buy. A cap bonus per diviner makes diviners an unusual research source. Recommend halving. |
| 2 | Boost every "rare" resource | production | Overlaps with the diviner's own boost. Better: it widens the diviner's targets (adds clay, lime, sand, stone) or raises the per-diviner strength. Otherwise it is a flat second diviner boost. |
| 3 | Exploration | cultural | Multiplies geo-knowledge. It is how you find village 6 and, with option 5, oil. This is the option with a real story hook. |
| 4 | Slow world aether decay | aetheric (see below) | The strongest option for the chain: half-life 90 s to 135 s (+50%) roughly multiplies the steady-state pool by 1.5 and every puller's catch by 1.5. Price it above the others, or give it levels. |
| 5 | Explorers can find oil locations | cultural + scientific | Should probably also need a tech. Fine as a staff option because it is a gate for the oil chain, and a one-loop gate makes it a deliberate decision. |

Open points:
- **One option per staff, or several charges?** (A staff with levels.)
- **Can the same option be picked twice?** (Stacking decay by 1.5x twice is
  strong.)
- **Aetheric influence.** `aetheric_influence` exists and nothing produces it.
  Option 4 is the natural place to make aether decay feed it (see section 5).
  Until then, option 4 can use scientific.
- **Where to spend.** The Avatar/lab tab of the time travel screen, a "Staff"
  card with five rows and a confirm button. The cost shows against the
  snapshot, so the player sees "you have 2.1B, a staff costs 1.5B".

## 4. The arc for loops 4, 5 and 6

Two shapes, with Brian's note that "loop 3 should grant the first compaction
automatically" as the second.

### Arc A: as drafted

| Loop | Content |
|---|---|
| 3 end | Gnome device story beat. No staff. |
| 4 | Compaction is available at the end if the player reaches 1.5B. Village 5 is a placeholder. |
| 5 | Diviners (skill from the FP buy) and the first staff. The goal is to find village 6 plus some "thing". Aether unlocks. |
| 6 | Aether crystallization. |

The problem Brian already spotted: loop 4 has nothing to do with the compaction
until its very end, and a player with 0.7B (a Forge-only loop 4) arrives at
loop 5 with no staff and no diviner benefits. That is a dead loop.

### Arc B: grant the first staff at the end of loop 3 (recommended)

| Loop | Content |
|---|---|
| 3 end | The gnome device compacts a **free** staff for loop 4, because the loop 3 WI (559M) is below 1.5B anyway. This is the tutorial for the staff screen. |
| 4 | Diviners come in (village 4 friendly, a new FP buy, the diviner tech). The player picks one option (probably 1 or 4) and sees what it does. At the end, **1.5B pays for the second staff**, which now matters because the player has seen a staff. |
| 5 | Diviners are fully in use. The goal is village 6 plus a "thing" (a gnome tool or an aether source). Aether chain steps 1 to 3 open. Staffs cost `n`-th rung. |
| 6 | Aether crystallization, empowered oil, launch planning. |

Why B: the first staff teaches the screen for free, the 1.5B price becomes a
decision rather than a wall, and a Forge-only loop 4 still gets diviners.
Risk: the free staff is cheap, so tune its option menu (limit it to options
1 and 4 so it cannot hand out the exploration boost too early).

**OPEN: free staff or not?** If free, do the first staff's options include 5
(oil)? I would say no.

### Hard gate or soft gate

Brian's wording ("spent for loop 4 to have the diviner") could mean diviners
require a staff to work at all. That is a hard gate: no staff, no diviner. I
would use a **soft** gate. Diviners always work; the staff gives the extras.
A missed compaction should cost a loop's bonuses, not the loop's main
building. **OPEN.**

### Where the diviner unlock lives

Village 4 already grants `faith_production_knowledge` (the 5 FP buy for
production influence). A second gnome-themed skill needs a hook:

- **Option 1: a new FP buy**, same shape as Foundation - Shamanist Aether
  Rituals, needs the gnomes (village 4) to be offered, grants a `divination`
  skill that opens a tech and a building. Cost about 3 FP.
- **Option 2: village 5.** Befriending v5 grants `divination`. Keeps the
  placeholder village useful, and the "avatar thinking: I must find the
  secrets of the world" story beat fits.
- **Recommend 1 for loop 4 and 2 for the later "village 6 + thing" step**, so
  loop 4 has content without waiting on a village that the player may not
  reach.

## 5. A real multi-step aether chain

### The constraint

The chain is sized against about 1 aether/s (section 1). A chain that eats 10
aether per step produces at most a few units a minute. Either the supply
scales, or the numbers are tiny. I recommend both: **a chain with few, large
units, plus ways to scale supply**.

### Ways to scale supply (the influence connection)

These are where influence finally feeds the aether block, which was the
stated goal:

| Knob | Effect | Cost |
|---|---|---|
| **Monument of the Arcane** reading `aetheric_influence` WI | Multiplies `MANA_PULSE_BASE` by `clamp>=1(log10(WI))`, like the Forge's accrual boost | A fourth monument, and the Arcane needs a way to accrue aetheric influence. |
| **Aether decay becomes aetheric influence** | Pool decay and capped aether feed `aetheric_influence` at the same rate (and the accrual multiplier) | Needs the unbuilt decay hook. Gives aether a real WI to read. |
| **Staff option 4** | Half-life x1.5 | Section 3. |
| **Aether wells** | A building (a few copies) adding +X to pulse base, built like a shed upgrade or a monument copy | The simplest, no new influence plumbing. |
| **Gnome tool** ("thing" at village 6) | One-off x2 pulse base | The unlock for the village 6 beat. |

Reasonable target: pulse base x5 to x10 by loop 6. With the monument and
decay knobs both on, that is reachable.

### Chain shape (recommended)

Four steps, each a building plus a job, in the style of the steam line:

1. **Capture** (already built: shamans, now also diviners). The captured
   aether either boosts a district (as today) or is **banked**. A banking
   tech (or a new Reservoir building) lets a share of each shaman's pull go
   into a capped, slowly leaking resource, **Raw Aether**. This is the
   competition: banked aether is not boosting a district.
2. **Condense** (Aether Still, "Aetherist" job). Raw Aether + glass -> an
   **Essence** (a bottled, storable unit). Glass gets a late-game sink.
3. **Bind** (Binding Forge, "Binder" job). Essence + a large, fixed amount
   of metal -> **Charged Ingot**. See below.
4. **Infuse** (Infusion Tank). Raw oil + Charged Ingots + aetheric influence ->
   **Infused Oil** (the scaling-brainstorm decay and soft-exponential
   storage rules apply).

An alternative 3-step chain skips Binding (Essence goes straight into oil),
which is simpler but makes metals irrelevant to oil. A 5-step chain adds a
**Purity** ladder (Impure -> Clear -> Pure Essence, 2:1 each), like a fib
ladder for aether. **OPEN: 3, 4 or 5 steps?** I recommend 4.

### Binding mana to metal

Three readings of the "bind aether to a metal, shitloads of metal for a small
amount" idea:

| Reading | How it works | Pros | Cons |
|---|---|---|---|
| **M1: capital** | The Binding Forge is built from a huge metal bill (monument-style copies). Each copy's metal grade raises its throughput. Metal is spent once. | Reuses buildings and monument-style costs, no new recipe system. | Metal is a one-time sink, not the continuous "shitloads". |
| **M2: carrier (recommended)** | The Binder consumes a fixed amount of metal per Essence (bronze 120, iron 60, steel 30, brass 40 as placeholders). A Charged Ingot is that metal now holding the Essence. A Binder recipe is chosen per metal with a wrench, like a steam engineer. | Matches the stated idea. Bigger consumption makes the steel and brass lines scale with the aether chain. Better metals needing fewer units but costing more baseFactor each makes the choice real. | New recipe plumbing (one more resource, a configurable job). |
| **M3: bound storage** | The metal is locked as the cap of a "bound aether" store: more metal locked, more aether holdable. | Elegant. | Hard to read: the player does not see a flow. |

"Better metals enable more infusion" (Brian): in M2 each grade carries more
aether per ingot (bronze 1, iron 2, steel 4, brass 3 placeholders). Gold, which
exists in the market and is rare, could be the best conductor (8), and would be
a way to make gold matter late.

**OPEN: M2 with a wrench-selected metal, or M1?** M2 fits the sentence best.

### Sizing the whole thing

Pick numbers backwards from the launch:

```
aetherPerOil = aetherPerEssence x essencePerOil
launchOil    = steps x oilPerStep
launchAether = launchOil x aetherPerOil
loopsOfSupply = launchAether / (capturedPerSecond x loopSeconds)
```

Example with placeholders: 10 aether per Essence, 2 Essence per oil, a launch
of 100 steps x 20 oil = 2000 oil = **40,000 aether**. A loop is about 7800 s,
so at 0.7 aether/s the whole loop captures about 5,500. The launch needs
**about x7 more supply** (or two loops). Pulse base x5 to x10 with 8 pullers
is the plausible fit, and it argues for keeping the chain's aether per unit
small. **OPEN: size of the launch.**

### Raw oil

Unchanged from `scaling-brainstorm.md`: needs a steam engineer on the pumps (a
wrench target) and storage silos in concrete and steel. Locations come from
staff option 5, which makes oil a loop-5 or loop-6 gate.

### Where this puts the three consumers of one pool

Shaman boost, diviners and the bank all draw from the same pool. That is the
design's tension, and the "Shaman attunement" setting (settings, priority)
becomes the control surface: **boost / divine / bank** priority. Fixing that
UI is cheap compared to adding a fourth resource.

## 6. Aether crystallization

### As described

Built incrementally like monuments, drawing from the world pool like a
shaman, accruing like FP, carrying across loops indefinitely, buying
one-loop boosts or bursts rather than permanent benefits.

### Proposed shape

- **A Crystallizer building** (a few copies, monument-ladder costs). Each
  copy is a puller that, instead of boosting a district, feeds a slow
  **Aether Crystal** meter. Crystals bank on `prestige` like FP and are never
  reset. Gain per second is `pull x efficiency`, with the monument-ladder
  cost keeping copies scarce. The pool competes again, which is the point.
- **Crystals cannot be a permanent boost.** They are spent for single-loop
  effects, so the stock is a resource to ration, not a ratchet. That avoids
  a second FP.
- **Cap the stock** or scale the cost exponentially per use in a loop, so
  banking 200 crystals over ten loops cannot all be dumped into one loop.

### What crystals buy (ranked)

| Buy | Effect | Notes |
|---|---|---|
| **Resonance burst** | For a short window, the pool refills each tick to a fixed value (for example 300) | Directly lifts shamans, diviners and the chain. Exponential repeat cost (`2^n` crystals for the nth burst in a loop). The cleanest burst. Recommend. |
| **Pulse seed** | Starts the loop with a pool and a stronger first pulse | Smoothes the weak first minutes. Good for a loop-start pick on the time travel screen. |
| **Oil stabilizer** | A one-loop reduction of infused-oil decay | Ties crystals to the oil chain and gives them a use that is not just "more aether". |
| **Staff recharge** | Adds a charge to the staff for this loop, at a crystal price | Connects crystals to compaction. It makes the second currency feed the first. Risk: it lets crystals replace influence. Use a hard cap (at most 1 per loop). |
| **Echo** | Reapplies a previous loop's staff | The nuclear option. Probably too much. |

**OPEN: what crystals buy.** I would ship the burst and the oil stabilizer, and
leave the rest.

### Variant: crystals buy ambient aether for one loop (Brian)

Burn crystals near the start of a loop to **add ambient aether supply that
lasts for that loop** ("permanent" meaning enduring through the loop, not
across loops), with an exponential cost: +5 is cheap, +50 takes a few loops
of accrual, +100 is out of reach early.

- **What "ambient aether" means.** The cleanest reading is a flat add to
  `MANA_PULSE_BASE` (60), so +5 is about +8% supply and +50 nearly doubles
  it, for that loop only. A second reading is a trickle that enters the pool every second,
  unaffected by pulse randomness; it smooths the swings that make diviner
  thresholds flicker. **OPEN: pulse base or steady trickle?**
- **This is the supply knob section 5 needed.** The launch sizing wanted
  about x5 to x10 supply. Ambient purchases are a direct, player-driven way
  to get there: 60 to about 600 is +540, far past "100 has no chance early".
  That means the cost curve has to be steep enough that +540 is a loop-6+
  goal at the earliest.
- **Cost shape.** Price the nth point, or each tier, as `base x growth^n`
  crystals, paid again every loop. The numbers Brian gave read like tiers: +5 cheap, +50 a few
  loops of accrual, +100 out of reach early. If crystal income is about 1
  per loop at first, tiers at 1 / 10 / 40 / 160 crystals fit. **OPEN:
  per-point or per-tier pricing, and the crystal income per loop.**
- **This fits the single-loop rule above.** The crystals are spent and the
  supply ends with the loop, so the stock is still something to ration, and
  every loop you choose again how much to burn. It also means a big purchase
  must be re-earned each loop, so the exponential price is what stops the
  supply from running away. Compared with the bursts, it is simpler to
  read (one number added to the supply) and it lifts everything that reads
  the pool, so I would now lean to **ambient supply as the main crystal
  sink, with the oil stabilizer as an optional one-loop extra and the burst
  dropped.** **OPEN.**
- **It stacks with every other supply knob.** Pulse base is multiplied by
  the Arcane monument, aether wells and the gnome tool, so the order matters:
  decide whether ambient points are added before or after those multipliers
  (added before makes the points grow with the knobs, so they are worth
  more later, and a crystal buys more each loop as the base grows). **OPEN.**
- **Burn "around the start of the loop".** The purchase screen could live on
  the time travel screen, spent as the new loop begins (matching the staff
  screen), or in a Crystallizer building once built. The time travel screen
  keeps all the loadout choices in one place.
- **Challenge setup (Brian).** In a standard challenge, aether (the ambient
  supply and the crystals) is brought into the loop while `WI(x)` is reset
  and compaction is reset. That is consistent with the scaling brainstorm's
  challenge idea, and with crystals being prestige data like FP: they
  survive a WI wipe. Effects: a wiped player has no accrual multiplier and
  no staff but keeps their banked crystals and can still burn them for
  ambient supply, so the aether chain still runs, only the influence-driven
  parts (staff options, Arcane pulse scaling) vanish. Aether becomes the one
  progress axis a challenge cannot wipe, so keep the ambient price steep
  enough that a challenge loop is not trivialized. **OPEN: does a challenge
  keep the banked crystals, or start them at 0?**

### Three currencies, one danger

FP is permanent, compaction is one loop and burns influence, crystals are
permanent but spent in loops. They need distinct jobs:
- **FP** buys permanent capability.
- **Compaction** is the per-loop *loadout* (chosen at the time travel screen).
- **Crystals** are *fuel* you burn during a loop.
If crystals also buy loadout, merge them (section 6, "Staff recharge") or
drop one of them.

## 7. Open decisions, in one list

1. Diviner efficiency reading: `1 + 0.9(N-1)` or a geometric 0.9?
2. Divination cost: need only, or need plus a pool drain?
3. Compaction: pooled or typed cost? Free first staff? Hard or soft gate?
4. Cost ladder: `2^n`, the monument ladder, or `4^n`?
5. One option per staff, or levels and stacking?
6. Diviner unlock: FP buy, village 5, or both?
7. Chain: 3, 4 or 5 steps? Binding by capital (M1), carrier (M2) or storage
   (M3)?
8. Supply: Arcane monument, aether wells, decay to aetheric influence, or all?
9. Crystals: one-loop buys, one-loop ambient supply (Brian), or both? Pulse
   base or trickle? Cost tiers? What a challenge keeps.
10. Launch size in aether, and so how many loops of supply.

## 8. Recommended minimum path

If this ships in pieces, this order keeps each step playable alone:

1. Diviner job, tech and the `divination` FP buy (no staff yet).
2. Compaction screen with a free first staff (arc B) and options 1 and 4.
3. Aether decay feeding `aetheric_influence` and aether wells (supply).
4. The four-step chain with M2 binding, ending in infused oil.
5. Crystallizer, burst and oil stabilizer.
6. Staff options 2, 3 and 5, the Arcane monument, the launch.
