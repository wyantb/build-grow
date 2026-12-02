# Plan: Rebirth, Faith Power, World Influence, and the Village Gate

This is a design + architecture plan, not a build spec. It records the
target shape of the interlocking systems, the pain points and ambiguities
found while grounding the design in the current code, and the order to
build them in. Each section ends with **Open questions** that should be
answered before that section's code is written.

A separate **Pain points / extrapolations** section at the end collects
the things worth debating that cut across the whole design.

---

## 0. What's here today (grounding)

Read before touching any of this. We'll change some of these facts.

- **Rebirth is gold-gated and gene-only.** `canRebirth()` is
  `gold >= REBIRTH_GOLD_COST (1000)`. `confirmRebirth()` builds a fresh
  `createInitialState()`, then carries over **only**: `rebirthPool`,
  `jobOrder`, improved species `stats`, `storyLog`, `storySettings`,
  `cumulativeGameDays`, `peakPopulation`. Everything else — resources,
  researched techs, buildings, exploration — is reset.
- **`cultural_influence` does NOT persist across rebirth today**, even
  though `resources.md` says it "carries across rebirth." This is a real
  discrepancy (the doc is stale, or the intent was never shipped). The new
  design makes this explicit: influence-type resources **reset each
  rebirth**; only the overall influence *capture* from prior rebirths
  survives (in the `prestige` ledger). Faith Power is a **rebirth-type**
  resource and does not reset. (See §6.) `resources.md` gets fixed here
  too — `cultural_influence` loses the "carries across rebirth" claim and
  the "abstract resource" phrasing; both influence and faith-power get
  distinct lifetime tags instead.
- **Villages are a single live village** (`Riverrun`) in
  `src/data/villages.ts`; two more are commented out. Discovery is by
  `geo_knowledge` threshold; friendly is by `cultural_influence`
  threshold. There is no per-village unlock criteria beyond the influence
  number today.
- **Cultural Influence is already co-produced.** `applyProductionInfluence` reads
  a resource's `productionInfluence` flag (currently only `plays →
  cultural_influence`, at `1 unit per baseFactor of plays`). It uses
  *gross realized production*, not capped-overflow — see the pain points.
- **Storage caps are derived** in `getMaxStorageState`:
  `cityCenter.storage[resource] + Σ(building storageBonus × ceramistMult)
  + perJobResearchBonus`. Research storage additionally gets +100/librarian
  and +250/philosopher. Any % boost to caps multiplies into this sum.
- **Production is `rate = production[resource] × stat_multiplier −
  consumption`**, where `stat_multiplier = getJobFactor` = primary stat
  full + secondary stat half, both relative to `NEUTRAL_STAT (100)`. A %
  productivity boost will be an **independent, stacking multiplier** on the
  net rate (see P8) — never folded into `getJobFactor`, and the boosts
  stack **multiplicatively**, not additively.
- **The pacing sim** (`pacingSim.ts` / `pacing.test.ts`) is **not** part
  of `npm run check`. It has a `firstRebirth` band ("banks 1000 gold for
  the first rebirth") that the request asks to remove.
- **Calendar**: `SECONDS_PER_DAY = 60`, `DAYS_PER_SEASON = 30`. "Spring
  day 14" is `gameTime >= 13 * SECONDS_PER_DAY` = **780 seconds** of
  game-time (day is 1-indexed; day 14 starts at the 13th day boundary).
  The `>= Spring day 14` check is a `gameTime` threshold, evaluable from
  `getCalendarDate`.

---

## 1. Pillar A — New production chain: Glass, and the Observatory

The Observatory is the **classical-era super capstone**, a **story
trigger**, and the **unlock criterion for village-2**. It is also the gate
for the *first* (minimum viable) rebirth, replacing the gold placeholder.

### New raw material: Sand

A new `rawMaterial`, sitting between stone (0.65/1) and lime (2.75/3) in
value. Mined by a new `sand_quarry` building + `sand_miner` job, mirroring
the Limestone Quarry pattern (a Rural District mine gated by a classical
tech).

| Field | Value | Rationale |
|-------|-------|-----------|
| `id` | `sand` | |
| `category` | `'rawMaterial'` | matches stone/lime/copper/tin |
| `production` | `'sand_miner'` | new job |
| `unlocksTech` | `'glassblowing'` | the tech that introduces it |
| `capped` | `true` | |
| `baseFactor` | `1.75` | > stone (0.65), < lime (2.75); a common bulk material |
| `baseRarity` | `2` | traded in larger lots than stone (1), smaller than lime (3) |
| `tradeable` | `true` | |
| City center base storage | `400` | between stone (750) and copper (400) |
| Tech gate (in `getMaxStorageState`) | `'glassblowing'` | returns 0 until researched |

**Building — Sand Quarry** (`sand_quarry`), Rural District, mirrors
Limestone Quarry:

| Field | Value |
|-------|-------|
| `cost` | `{ wood: 120, stone: 100 }` (same as Limestone Quarry — same-tier mine) |
| `requiresTechs` | `['glassblowing']` |
| `category` | `'Rural District'` |
| job slot | `sand_miner` (1 per building) |

**Job — Sand Miner** (`sand_miner`): produces sand; consumption none.
Stats: strength primary, constitution secondary (a mining job, matching quarrier/lime
miner). Base production rate ~0.9/tick (between quarrier stone and lime
miner — tune in pacing sim).

### New manufactured resource: Glass

A `manufactured` resource, the output of the glassblower. Sits between
concrete (8.5/5) and discourse (12/6) in value — a high-tier classical
material.

| Field | Value | Rationale |
|-------|-------|-----------|
| `id` | `glass` | |
| `category` | `'manufactured'` | |
| `production` | `'glassblower'` | new job |
| `unlocksTech` | `'glassblowing'` | |
| `capped` | `true` | |
| `baseFactor` | `10.5` | > concrete (8.5), < discourse (12) |
| `baseRarity` | `5` | matches concrete/iron; a scarce manufactured good |
| `tradeable` | `true` | |
| City center base storage | `120` | small, like manuscript (80) — a precious material |
| Tech gate | `'glassblowing'` | |

**Building — Glassworks** (`glassworks`), Factory District, similarish to
Concrete Mixer (a converter building):

| Field | Value |
|-------|-------|
| `cost` | `{ wood: 40, stone: 150, concrete: 10, iron: 30 }` |
| `requiresTechs` | `['glassblowing']` |
| `category` | `'Factory District'` |
| job slot | `glassblower` (1 per building) |

**Job — Glassblower** (`glassblower`): consumes sand, produces glass.
Stats: dexterity primary (fine handwork), intelligence secondary.
Production ~0.3 glass/tick, consumption ~0.8 sand/tick (≈2.7 sand → 1
glass, a concentrating ratio like concrete's lime→concrete). Tune in
pacing sim.

### New tech: Glassblowing

| Field | Value | Rationale |
|-------|-------|-----------|
| `period` | `'classical'` | |
| `prereqs` | `['masonry']` | glass is a classical follow-on to concrete; masonry is the gate that already unlocks lime/concrete |
| `researchCost` | `1500` | between manuscript_binding (1500) and patronage_system (1400); a mid-classical tech |

### New tech + building: Observatory

The classical capstone. Most expensive classical building; the era's
terminal landmark.

**Tech — Astronomy** (`astronomy`):

| Field | Value | Rationale |
|-------|-------|-----------|
| `period` | `'classical'` | |
| `prereqs` | `['masonry', 'manuscript_binding']` | needs concrete (monumental building) AND manuscripts (recorded observations) |
| `researchCost` | `2400` | the most expensive classical tech (> dramatic_culture 2200-era; the capstone) |

**Building — Observatory** (`observatory`), Research District. The
bill is the request's: **iron + concrete + glass + ~5 discourse**.
No job slot (landmark, like Library/Shed) — see A2.

| Field | Value | Rationale |
|-------|-------|-----------|
| `cost` | `{ iron: 40, concrete: 30, glass: 20, discourse: 5 }` | the request's bill; iron is the structural frame, concrete the foundation, glass the lenses, discourse the scholarship |
| `requiresTechs` | `['astronomy']` | |
| `category` | `'Research District'` | |
| job slot | none (landmark) | per A2 |
| `storageBonus` | `{ research: 500 }` | a capstone should expand the research ceiling, like Academia's +250 but bigger |
| `scaleFactor` | (default 1.35) | a second observatory is wasteful but allowed |

**Story trigger on construction:** when `buildingCounts.observatory`
goes 0 → 1, push a `story` entry into `storyLog` (mirror
`recordRebirthBegin`'s pattern for a one-time construction event). Draft
text (tune): *"You can see cool stuff. Cool. Let's rebirth."*

Astronomers produce research and a large amount of geo knowledge per tick.

### Village-2 unlock

Add a field to `VillageSchema`: `requiresBuilding?: string` (or a
generic `unlockCriteria`). Village-2 sets `requiresBuilding:
'observatory'`. The exploration system's `discoverVillages` already
iterates in order; add a guard so a village with an unmet building
prereq stays `undiscovered` even if its geo threshold is crossed.
The observatory need not be staffed.

---

## 2. Pillar B — Rebirth redesign: the Observatory gate

Replace the gold placeholder rebirth. The first rebirth now requires the
Observatory built (not gold). This is a **criteria** change, not a
cost change — there is no "spend" of the observatory; it's a prerequisite
the world must satisfy.

### `canRebirth()` — new rule

The rebirth tab appears, and `canRebirth()` returns true, when **all
three** hold:

1. The Observatory building exists
   (`buildingCounts.observatory > 0`), AND
2. `gameTime >= 780` seconds (Spring day 14 — the `>=` check; day 14,
   1-indexed, starts at the 13th day boundary), AND
3. At least one village is `friendly`.

The Spring-day check and the friendly-village check both gate **Faith
Power earning** and rebirth eligibility

### Remove the gold cost

`REBIRTH_GOLD_COST` and the `gold >= cost` check are removed. Gold
becomes purely a market/trade resource again. The pacing test
`'banks 1000 gold for the first rebirth within the band'` is deleted (per
the request), along with its `BANDS.firstRebirth` entry. The
`firstRebirth` *scope* in `pacingSim.ts` may need renaming (it's used as a
policy label) — keep the label, drop the band.

### Rebirth still rolls genes

The gene-roll system (`rebirth.ts`) stays. It's good and tested. The
*entry condition* changes; the *reward* (better stats + now Faith Power)
expands.

---

## 3. Pillar C — Faith Power (the prestige currency)

A **rebirth-type resource**: it never resets. Earned at rebirth, spent on
permanent point-buys. (See §6: distinct from influence-type resources,
which reset each birth.)

Rebirth resources are only shown in leftnav when their amount is >0.

### Earning

At `beginRebirth()` (rolls made here, so they persist across a reload —
mirror the existing gene-roll timing):

```
faithPowerGained = friendlyVillageCount
```

So a birth that befriends 1 village and reaches Spring day 14 earns 1
Faith Power; a birth that befriends 3 earns 3. `faithPower`
accumulates on the `prestige` ledger (§6).

### Spending — point buys

Catalog of permanent upgrades purchased with Faith Power. Each is a
**once-or-repeatable** upgrade, sometimes with a cost curve. Modeled on Evolve's
CRISPR plasmid buys and *Idling to Rule the Gods* god-power buys, but
modified by Brian to our systems.

| Buy | ID | Cost | Repeatable | Effect |
|-----|----|------|------------|--------|
| **Foundation Storage** | `foundation_storage` | 1 FP | once | +25% to non-research **and** research storage caps |
| **Foundation Productivity** | `foundation_productivity` | 1 FP | once | +10% to raw **and** manufactured production |
| **Hoarding** | `hoarding` | 3 | repeat forever | +5% non-research storage cap per buy |
| **Scholarship** | `scholarship` | 5 | repeat forever | +5% research storage cap per buy |
| **Yield** | `yield` | 2 | repeat forever | +5% raw material productivity per buy |
| **Craftsmanship** | `craftsmanship` |  3 | repeat forever | +5% manufactured resource productivity per buy |
| **Lineage** | `lineage` | see below | repeat, per-species-per-stat | +N to a species stat |
| **City Vault** | `city_vault` | exponential, per resource | repeat, per-resource | +static storage to city center for one named resource |

#### Cost curves

- **Inf repeating % buys (Hoarding/Scholarship/Yield/Craftsmanship):** a
  Keep the two starter packs as one-time 1-FP discounts so the
  first rebirth feels meaningful (they're separate bonuses, not
  discounts on the tiers — see C2).
- **Lineage (species stats):** buying +2 to a species stat. Cost per buy
  depends on the stat's *current value* and which 100-pt band it's in.
  < 100 = 2 FP
  100-199 = 3 FP
  200-299 = 4 FP
  300-399 = 5 FP (etc)
  Humans start with mostly stats of 80, so working quickly on raising genes
  to the first floor is a strat. Not the best one, but viable. Raising mana
  sensitivity is 5x the cost of the other core 6 stats.
- **City Vault:** pick a resource, add `+200` flat storage to the city
  center for it. The *n*-th buy of a given resource costs `3 × 2ⁿ` FP
  (e.g. 1st: 6, 2nd: 12, 3rd: 24, 4th: 48, 5th: 96). Different resources
  track independently. This is the "deep storage for one thing" lever,
  analogous to Evolve's Spatial line but resource-specific and
  unbounded-but-costly. First buy per resource can be influenced by resource's
  baseRatio

#### Where the buys are presented

The rebirth view (`rebirth.md`'s three tabs) gains a fourth concept:
the **Faith** panel, showing current FP and the buy catalog. This sits
*outside the world* (like the species/confirm tabs), so a player in a
rebirth can spend before confirming. Buys apply to the *next* world.
Faith power can only be spent in the rebirth view.

---

## 4. Pillar D — World Influence (the compounding prestige layer)

A second prestige currency, but unlike Faith Power it is **derived, not
banked**: it's a function of the world's influence at the moment of
rebirth, and prior births' influences compound into a productivity boost.

**Lifetime (per P4, resolved):** World Influence is an *influence-type*
resource — it **resets each rebirth**. Only the *history* entries
(snapshot of influence at past rebirths) survive, on the `prestige`
ledger. Faith Power is the only resource that never resets.

### Influence components (at a point in time)

`World Influence(t)` = `Σ(influences)` at time `t`, all influence-type
and all per-world (reset each birth). Components:

- **Production Influence** (new): generated when a raw/manufactured
  resource is **capped but still being produced** (overflow discarded).
  `influence += discarded_quantity × baseFactor` of that resource. This
  rewards a thriving, saturated economy. Per resource, per tick.
- **Scientific Influence** (new): generated when **research is capped but
  still generating**. `influence += discarded_research × 100` (the
  "fair multiplier").
- **Cultural Influence** (existing, separate): the village-1 diplomacy
  currency. Now serves a second purpose by contributing to WI.

World Influence = production + scientific + cultural

The per-run `worldInfluence` total is an **uncapped, influence-type
resource** on `resources` (resets each birth); its history snapshots live
on `prestige.influenceHistory`.

### The rebirth ledger

At `beginRebirth()`, snapshot the current `World Influence` into a
**rebirth history** (a bounded ring of prior influences), most-recent
first:

- `WorldInfluence(1)` = influence at the rebirth *just started* (1 rebirth
  ago, from the perspective of the new world).
- `WorldInfluence(2)` = influence from 2 rebirths ago.
- (The request only names (1) and (2); the ring is depth-2 for now.
  Later rebirth types/challenges may extend it — per the resolved note
  that "we'll clear both these multis on later rebirth type/challenges.")

The current birth's influence does **not** boost the current birth. A
first-ever rebirth has no history → both multipliers are clamped to ×1
(neutral), per P2.

### The productivity boost (two distinct log applications — per P1)

There are **two different** log applications. They are named distinctly
in code and shown decomposed on the tooltip (per P1) so they cannot be
conflated.

**(1) Production boost — applied every tick to raw & manufactured net
rates.** Each prior birth contributes its own log10, and they are
**independent stacking multipliers** (per the resolved math-hazard note:
each boost is its own multiplier on production, not additive):

```
productionBoost = clamp≥1(1 + (log10(WI(1))/100)) × clamp≥1(1 + (log10(WI(2)) / 100))
```

- `clamp≥1(x) = max(1, x)` — a prior birth with influence ≤10 (log10 ≤1)
  contributes ×1, i.e. no change. (P2.)
- So a first-ever rebirth (no history, WI=0) → ×1.
- Applied as a **terminal multiplier on the net rate** (after
  consumption), not folded into `getJobFactor` (per P8), such that each stacks
  multiplicatively with tool boosts and Faith productivity buys.

**(2) Influence accrual multiplier — applied every tick when computing
overflow that becomes Production/Scientific Influence:**

```
accrualMultiplier = clamp≥1( log5(WI(1)) ) × clamp≥1( log10(WI(2)) )
```

- Note the **different base (5)** on the WI(1) term — `log5(x) ≈ 1.43·log10(x)`,
  so the accrual multiplier is more aggressive than the production boost.
  This is the intended "exponential" village-curve driver.
- Same `clamp≥1` so a fresh player isn't penalized (P2).
- A third rebirth where WI(1)=1000 and WI(2)=10000 →
  `log5(1000) × log10(10000)` = `4.29 × 4` = **×17.2** accrual. That's
  how a thrice-rebirthed player reaches the 100× village-2 threshold:
  their overflow influence accrues ~17× faster than a first-timer's.
- All influences are multiplied by this value

This is what drives the village influence requirements to "quickly and
exponentially increase": a player who has rebirthed generates influence
far faster (the accrual multiplier compounds), so village-2's 100×
threshold is reachable, but village-3 at 25× *that* demands the
compounding has continued. **The reachability math is tech debt (P7) —
model later via playtesting.**

### Village influence requirements

Per D2 (resolved): introduce a `worldInfluence` resource (uncapped,
resets each birth) and move village-2+ friendly thresholds onto it;
keep v1 on cultural influence for the early game.

| Village | Name theme | Currency | Threshold | Multiple vs prior | Building prereq |
|---------|-------------|----------|-----------|-------------------|-----------------|
| v1 | Buddhist-derived | `cultural_influence` | 50 (current) | baseline | none |
| v2 | Greek-god-derived | `cultural_influence` | 40000 | 100× | Observatory |
| v3 | Norse-god-derived | `cultural_influence` | 25× v2 | 25× | none |
| v4 | Roman-god-derived | `cultural_influence` | 25× v3 | 25× | none |
| v5 | Hindu-god-derived | `cultural_influence` | 25× v4 | 25× | none |

### Job tooltip

The Jobs panel's per-job tooltip gains a line, sourced from the engine
(single source of truth — see §7):

```
Productivity: ×1.42  (stats ×1.27, world influence ×1.12)
```

where `world influence ×1.12` = `productionBoost` decomposed, and the
accrual multiplier is shown on the World Influence resource's own
tooltip (it affects influence generation, not job output).

---

## 5. Pillar E — Locking content behind villages

"we're going to lock more content behind all these villages."

Each village, once `friendly`, unlocks content. Today only the *first*
friendly village grants a one-time production gift. Extend the
`VillageSchema` with an `unlocks` field (buildings, jobs, or techs) that
becomes available when the village flips to friendly.

> **Open question (E1):** Is the unlock *permanent* (survives rebirth,
> like a Faith buy) or *per-world* (re-locked each rebirth until you
> befriend that village again)? If villages reset on rebirth (they do
> today — `createInitialVillages()`), per-world unlocks re-gate content
> each run, which is the prestige loop's point. **Recommendation:
> per-world unlocks** that re-gate each birth; reserve *permanent*
> unlocks for Faith Power buys.

---

## 6. Where the persistent state lives (the schema question)

This is the load-bearing architectural decision. Today, only
`rebirthPool`, `storyLog`, `storySettings`, `cumulativeGameDays`, and
`peakPopulation` survive a rebirth (they're copied onto the fresh
`createInitialState()`). The new design adds a `prestige` subtree that
must survive too:

- `faithPower` (banked, **rebirth-type** — never resets)
- `purchases` (which Faith buys are owned, and to what tier)
- `influenceHistory` (the depth-2 ring of prior `worldInfluence` snapshots)

Per F1 (resolved below), Faith Power is earned per-run (this run's
friendly-village count), so no lifetime `friendlyVillagesEver` counter is
needed. The rebirth *count* is not used as a gate (P9 resolved: pure
influence), so it's optional on the ledger — keep it only if the UI
wants to display it.

### Recommendation: a `prestige` subtree on WorldState

Add a `prestige` object to `WorldState` that is **copied wholesale onto
the fresh state in `confirmRebirth`**, the same way `rebirthPool` is
today. It never participates in the tick; it's a ledger. Subtree:

```ts
prestige: {
  faithPower: number;                    // banked, unspent (rebirth-type)
  purchases: Record<FaithBuyId, number>; // buyId → tier/count owned
  influenceHistory: number[];            // [WI(1), WI(2)] most-recent-first
  rebirthCount: number;                  // display only; not a gate
}
```

Resource lifetime tags (per P4 resolved), to be reflected in
`resources.md` and the `ResourceEntry` type:

- **influence-type** (`cultural_influence`, `worldInfluence`,
  `geo_knowledge`, `gold`) — reset each rebirth.
- **rebirth-type** (`faithPower`) — never resets; lives on `prestige`.

Note `faithPower` is **not** on `resources` (which reset); it lives on
`prestige` so it survives. The per-run `worldInfluence` *is* on
`resources` (resets each birth); only its history snapshots survive, on
`prestige.influenceHistory`.

This keeps the prestige state in the save (so it's compressed + versioned
like everything else) and makes the "carries across rebirth" semantics a
single copy in `confirmRebirth`, not a scattered set of special cases.
**Fixes the `cultural_influence` discrepancy:** it's explicitly
influence-type (resets each birth); the stale "carries across rebirth"
doc claim is corrected in `resources.md`.

> **Open question (F1) — RESOLVED:** Faith Power is earned per-run (this
> run's friendly-village count × Spring-day gate), not as a lifetime
> counter. The influence history already captures the lifetime arc.

---

## 7. Engine ownership (the nonfunctional rule)

Per the codebase conventions: **the engine is the single source of
business logic.** All of the following become engine methods, and the
hooks/UI mirror them:

- `canRebirth()` — new Observatory + Spring-day rule (sole hard gate).
- `getFaithPowerGained()` — `friendlyVillageCount` if `gameTime >= 780`
  else 0 (shown on the rebirth screen before confirming).
- `getWorldInfluence()` — derived: Production + Scientific influence at
  the current tick (reads `resources.worldInfluence`).
- `getProductionBoost()` — `clamp≥1(log10(WI(1))) × clamp≥1(log10(WI(2)))`,
  a terminal multiplier on raw & manufactured net rates. Factored into
  `getTickRates` / the production loop.
- `getInfluenceAccrualMultiplier()` — `clamp≥1(log5(WI(1))) ×
  clamp≥1(log10(WI(2)))`, factored into `computeProductionInfluence`.
- `getMaxStorageState` — gains the Faith Power % boosts (Foundation
  Storage, Hoarding, Scholarship) as multipliers on the cap, and City
  Vault as flat addends to `cityCenter.storage`.
- `purchaseFaithBuy(buyId)` — mutates `prestige.purchases`, deducts
  `prestige.faithPower`. Applies Lineage buys to species stats.

The Jobs tooltip's "world influence ×N" line reads
`getProductionBoost()` and decomposes it, never recomputes. The
stacking order for a producing job's net rate (per P8):

```
netRate = (base × statFactor × toolBoost × faithProductivity × worldInfluenceBoost)
          − consumption
```

where `faithProductivity` and `worldInfluenceBoost` are each ≥1 and stack
multiplicatively.

---

## 8. Build order (dependency-respecting)

Each step is independently testable and committable. Do not skip ahead.

1. **Groundwork — schema + persistence.** Add the `prestige` subtree to
   `WorldState` (zeroed in `createInitialState`), copy it in
   `confirmRebirth`. Add `prestige` to the save migration chain if the
   save format changes. *No behavior change yet.*
2. **Remove the gold rebirth.** Change `canRebirth` to the Observatory +
   Spring-day rule; delete `REBIRTH_GOLD_COST`, the gold-check, the
   `firstRebirth` band + its pacing test. Update `rebirth.md` to match.
   *This is the "placeholder removal" the request asks for.*
3. **Glass + Observatory chain.** Sand resource, sand quarry, glass
   resource, glassblowing tech, glassblower job, observatory building +
   astronomy tech, story trigger on build. Tune costs so the pacing sim
   (re-measured) lands the observatory as the classical capstone.
4. **Village-2.** Add `requiresBuilding` to `VillageSchema`, uncomment +
   rename village-2 (Greek-derived name), gate on observatory. Add
   village-2 content unlocks (E).
5. **World Influence accrual.** Extend `applyProductionInfluence` (or a
   sibling) to compute overflow-based Production + Scientific influence;
   add `worldInfluence` resource (uncapped, persistent via `prestige` is
   wrong — it's per-world, see D1/D2; keep it on `resources` but carry
   the *history* snapshot in `prestige`). Add `getWorldInfluence()`.
6. **Influence history + multipliers.** Snapshot at `beginRebirth`;
   add `getProductivityMultiplier` and `getInfluenceAccrualMultiplier`;
   wire into the tick loop and `getTickRates`. Add the job tooltip line.
7. **Faith Power earning.** At `beginRebirth`, compute
   `faithPowerGained` (friendly count × Spring-day gate), add to
   `prestige.faithPower`. Surface on the rebirth screen.
8. **Faith Power spending.** Define the buy catalog (data file), add
   `purchaseFaithBuy`, wire the % boosts into `getMaxStorageState` and
   the productivity path, wire the Lineage buys into species stats. Add
   the Faith panel to the rebirth view.
9. **Villages 3–5.** Names, thresholds (25× cascading), building prereqs.
   These are content once the system exists.
10. **Re-measure pacing.** Re-run `test:pacing` across seeds; set new
    bands for the observatory/village-2 milestones.

---

## 9. Pain points / extrapolations (the debate section)

These are the things that do *not* obviously hang together, or where the
pattern extrapolates somewhere worth arguing about. Numbered for
reference. Resolved items are marked **RESOLVED** with the decision.

## 10. Summary: does it hang together?

**Yes — the design now hangs together, with the load-bearing decisions
resolved:**

- **P4 (two influence lifetimes): RESOLVED** — per-run `worldInfluence`
  (on `resources`, resets) vs. `prestige.influenceHistory` (persists,
  depth-2 ring). Faith Power is the only rebirth-type resource.
- **P7 (reachability math): DEFERRED as tech debt** — model the village
  multipliers via playtesting before committing the exact numbers.
- **P8 (stacking): RESOLVED** — each boost is an independent, stacking
  (multiplicative) terminal multiplier on the net rate, never folded into
  `getJobFactor`.
- **P9 (pure influence): RESOLVED** — keep pure-snapshot history; quick
  rebirths are a deliberate tradeoff.
- **P10 (first-rebirth timing): RESOLVED** — ~1.5hr+ is intended; flag
  it to the player.

**One doc bug to fix regardless:** `cultural_influence`'s "carries across
rebirth" claim in `resources.md` is false today; the new design makes it
explicitly influence-type (resets each birth) and removes the "abstract
resource" phrasing in favor of lifetime tags.

The rest (Faith Power bank, point-buy catalog with real cost curves,
Glass/Observatory chain with concrete numbers, village-name themes,
content locks) hangs together and maps cleanly onto
the existing engine-single-source-of-truth architecture — the main new
surface is the `prestige` subtree and the two log multipliers in the
tick loop.
