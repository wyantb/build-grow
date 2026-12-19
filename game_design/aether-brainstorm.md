# Aether brainstorm: the aether chain, crystallization, the staff options

Status: ideas only, nothing here is decided or built. Everything marked
**OPEN** is a decision for Brian. The built pieces are described elsewhere:
diviners and the world aether pool in `mana.md`, the compaction project and
its banked charges in `compaction.md`, the monument and WI rules in
`monuments.md` and `rebirth.md`. The oil sketch lives in
`scaling-brainstorm.md`.

Numbers come from the current data files and are back-of-envelope. No pacing
sim was run.

## Offtopic idea

From old research chain; a deep influence job that improves stat gains after this loop
requires exponential influence cost. (alt: Compaction spend option?)

## 1. The supply constraint

- A pulse is 60 aether x [0.5, 1.5] every 60 s, so the **whole world makes
  about 1 aether/s** on average. The pool halves every 90 s, so it sits around
  100 to 160 in steady state with a shaman or two.
- A puller takes its rate x `pool x sensitivity/100` per second. Eight neutral
  shamans catch about 72% of the inflow, about 0.7 aether/s in total.
  **Nothing in the chain can exceed that** unless pulse size, half-life or the
  number of pulses grows.
- The district boost is `1 + 1.5 x log10(1 + captured/s)`, so aether is a mild
  bonus today. A real production chain has to be sized against about 1
  aether/s, or the supply has to scale (section 3).

## 2. The Diviner's Staff option menu

Compaction banks charges (`compaction.md`); the screen that spends them is not
built. Each charge buys one option for the next loop. The five options Brian
named:

| # | Option | Notes |
|---|--------|-------|
| 1 | Research cap, or halve aether tech costs | Halving aether tech cost reuses the `aetherTech` flag and is cleaner than a cap, since the research cap already has a +25% FP buy. |
| 2 | Boost every "rare" resource | Overlaps with the diviner's own boost. Better: it widens the diviner's targets (clay, lime, sand, stone) or raises the per-diviner strength. |
| 3 | Exploration | Multiplies geo-knowledge. It is how you find village 6 and, with option 5, oil. The option with a real story hook. |
| 4 | Slow world aether decay | The strongest option for the chain: half-life 90 s to 135 s roughly multiplies the steady-state pool and every puller's catch by 1.5. Price it above the others, or give it levels. |
| 5 | Explorers can find oil locations | A gate for the oil chain; a one-loop gate makes it a deliberate decision. Should probably also need a tech. |

**OPEN:**
- One option per charge, or levels and stacking? Can the same option be
  picked twice (decay x1.5 twice is strong)?
- Pooled cost (drained pro rata from the three influence types) or typed cost
  (each option names a type, production weighted lower)? Typed makes
  influence "feed more meaningfully".
- `aetheric_influence` exists and nothing produces it. Option 4 is the natural
  place to make aether decay feed it (section 3).
- Where to spend: a card on the time travel screen's equipment tab.

## 3. A real multi-step aether chain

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
| **Staff option 4** | Half-life x1.5 | Section 2. |
| **Aether wells** | A building (a few copies) adding +X to pulse base, built like a shed upgrade or a monument copy | The simplest, no new influence plumbing. |
| **Gnome tool** ("thing" at village 6) | One-off x2 pulse base | The unlock for the village 6 beat. |

Reasonable target: pulse base x5 to x10 by loop 6. With the monument and
decay knobs both on, that is reachable.

### Chain shape (recommended)

Four steps, each a building plus a job, in the style of the steam line:

1. **Capture** (built: shamans and diviners). The captured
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

## 4. Aether crystallization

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
- **This is the supply knob section 3 needed.** The launch sizing wanted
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
- **Challenges.** Crystals are prestige data like FP, so they survive a
  standard challenge's World Influence wipe (see `challenges.md`). A wiped
  player has no accrual multiplier and no staff but can still burn crystals
  for ambient supply, so aether becomes the one progress axis a challenge
  cannot wipe; keep the ambient price steep enough that a challenge loop is
  not trivialized. **OPEN: does a challenge keep the banked crystals, or
  start them at 0?**

### Three currencies, one danger

FP is permanent, compaction is one loop and burns influence, crystals are
permanent but spent in loops. They need distinct jobs:
- **FP** buys permanent capability.
- **Compaction** is the per-loop *loadout* (chosen at the time travel screen).
- **Crystals** are *fuel* you burn during a loop.
If crystals also buy loadout, merge them (section 4, "Staff recharge") or
drop one of them.

## 5. Aether syphons (the counterfactual to crystallization)

// TODO BRIAN: every number in this section is a placeholder.

Crystallization (section 4) turns aether into a rationed stock that carries
across loops. The syphon is the opposite bet: aether is *spent against the
world*, inside one loop, and the loop pays for it.

- **The shape.** A **Mana Syphon** is a project built in steps like a
  monument copy (a few copies, steep resource bills, an aether bill drawn
  from the pool). Each finished syphon breaches the veil further: it adds a
  large, immediate payoff and a **permanent, stacking debuff** to the world's
  aether (pulse base x0.8 per syphon, or half-life x0.8). Permanent means for
  the rest of the loop and across loops, so a syphoning player starves their
  own chain.
- **The last syphon forces the reset.** The final copy cannot be built
  without ending the run: it triggers time travel (a victory-by-damage
  ending), the way a launch would. The syphon route is a deliberate end to a
  loop, and a challenge goal rather than a free buff.
- **What a syphon pays.** A large one-shot or steady boost drawn from the
  pool: a research or influence burst, or a production multiplier on the
  aether-boosted district. It competes with shamans, diviners and the chain
  for the same pool, like every other consumer.
- **Against crystallization.**

| | Crystals | Syphons |
|---|---|---|
| Aether goes to | A stock banked across loops | The world, within a loop |
| Cost | Pool draw, rationed | Permanent debuff to the pool |
| Pace | Slow, repeated | A few large steps |
| Loop effect | Fuel burned for one-loop supply | Ends the loop on the last copy |
| Fits | Ordinary loops | Challenges (a "reach space the hard way" rule) |

- **Both can ship.** Crystals as fuel for ordinary loops, syphons as a
  challenge mechanic (see `challenges.md`): a challenge whose restriction is
  that syphon debuffs apply from the start, or whose goal is to build every
  syphon.
- **OPEN: syphons permanent across loops, or only within the loop? Do they
  need the aether chain, or stand alone? Debuff on pulse base or on
  half-life? Is the last syphon a goal, or a trap?**

## 5b. Aether drill and stepped decay (idea, not built, undecided)

Brian's idea (2026-12-19), recorded only; nothing here is built or decided.

- **Aether drill job.** A second drill-type job that produces aether, as the
  oil driller does for oil. Drilled aether diffuses into the air, so it acts
  as a per-second input to the shared pool. It decays and is split among every
  puller, like the Diviner's per-pulse add. It is not an additive floor like
  crystallization: a floor never runs out and each infuser draws on it
  separately, while drilled aether settles near rate / decay rate and is
  diluted by more pullers. Drilling would compete with the diviner and shaman
  for its own output unless it feeds infusers directly.
- **Stepped extra decay (only if the drill is added).** Natural aether decay
  rises in chunks above thresholds: above 115 = +10% decay, above 125 = +20%,
  above 135 = +30%, and so on. Brian rejected superlinear (aether-squared)
  decay and wants no other contention mechanic for now.
- **Why.** A guard against a runaway aether loop. The current proportional
  decay already bounds the pool at inputs / decay rate unless an input grows
  with aether itself; the steps would only matter once a linear source like a
  drill exists.
- **Not simulated.** The reasoning uses the current model, which runs on
  placeholder constants. The thresholds and percentages are Brian's numbers,
  unvalidated.

## 6. Open decisions, in one list

1. Staff options: one per charge or levels? Pooled or typed cost?
2. Chain: 3, 4 or 5 steps? Binding by capital (M1), carrier (M2) or storage
   (M3)?
3. Supply: Arcane monument, aether wells, decay to aetheric influence, or all?
4. Crystals: one-loop buys, one-loop ambient supply (Brian), or both? Pulse
   base or trickle? Cost tiers? What a challenge keeps.
5. Launch size in aether, and so how many loops of supply.
6. Syphons: ship alongside crystals as a challenge mechanic, or instead of
   them?

## 7. Suggested order

If this ships in pieces, this order keeps each step playable alone:

1. The staff option screen with options 1 and 4.
2. Aether decay feeding `aetheric_influence` and aether wells (supply).
3. The four-step chain with M2 binding, ending in infused oil.
4. Crystallizer, burst and oil stabilizer.
5. Staff options 2, 3 and 5, the Arcane monument, the launch.
