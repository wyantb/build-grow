# Bronze → Iron Path: Exploration, Diplomacy, Culture

This is a plan, not a spec. It records the intended next tier and the open
questions that must be answered before implementation. Nothing here is
coded yet.

The goal is a quicker turnaround to interesting mechanics: exploration
unlocks diplomacy and trade, culture unlocks a rebirth-carried currency,
and both feed back into the bronze economy the player already runs. Iron
itself is deferred — the bridge to iron (charcoal → bloomery → blacksmith)
is noted at the end as a separate work package.

## Guiding constraints (from the prompt)

- No meaningful trade/gold work yet. Markets and caravanserais get gated
  behind a new tech and a friendly-village count, but the market *system*
  is not touched.
- Irrigation is already covered by bronze-age tech; do not re-add it.
- Foundry is moot. Each resource gets its own dedicated tech and building
  in its production chain (the brazier pattern).
- A new `abstract` resource type is introduced: carried across rebirth and
  spent on the rebirth screen. Distinct from `rawMaterial` /
  `manufactured` / `metaphysical`.

## Part 1: Exploration & Diplomacy

### Technologies

| Tech | Cost | Prereqs | Reveals / Unlocks |
|------|------|---------|-------------------|
| **Exploration** | ~650 research (slightly above the priciest bronze tech, `bronze_pick` at 600) | (open — see Q1) | Reveals `bronze_machete` and `trading` |
| **Bronze Machete** | ~750 research (slightly above Exploration) | `exploration` | Reveals `explorers_guild` building; lets bronzesmiths boost explorers |
| **Trading** | TBD (see Q2) | `exploration` (revealed by it) | Makes Market + Caravanserai *visible* in the Buildings tab |

Notes on the reveal mechanism: today a tech is visible in the Research
panel only when all its `prereqs` are researched. So "Exploration reveals
Bronze Machete / Trading" is implemented by listing `exploration` in those
techs' `prereqs` — no new reveal system needed. The wrinkle is that
Exploration itself has open prerequisites (Q1).

### Buildings

| Building | Category | Cost | Grants | Requires |
|----------|----------|------|--------|----------|
| **Explorer's Guild** | Rural District | TBD (wood/stone, maybe bronze) | 1 Explorer slot | `bronze_machete` researched |
| Market | Commercial District | (existing) | (existing) | `trading` researched **and** ≥1 friendly village (see Q3) |
| Caravanserai | Commercial District | (existing) | (existing) | same gate as Market |

The Market/Caravanserai gate is a *build* gate, not a visibility gate:
once `trading` is researched they appear in the Buildings tab, but
`addBuilding` refuses them until the friendly-village count is ≥ the
existing count of that building + 1. This is a special-cased line in the
build path and in the building tooltip (Q3).

### Jobs

| Job | Building | Produces | Consumes | Stats | Boosts |
|-----|----------|----------|----------|-------|--------|
| **Explorer** | Explorer's Guild | Geo-knowledge | nothing | TBD (charisma? wisdom? — see Q4) | Boosted by bronzesmiths when `bronze_machete` is researched (the brazier `byTech` pattern) |

**Special case — explorers do not function unless ≥1 bronzesmith is
effectively working.** This is a new gate, not covered by the existing
`boosts` system (which only scales output). See Q5: is "effectively
working" = staffed, or staffed *and* able to afford its bronze consumption
this tick?

### Resources

| Resource | Category | Capped? | Source | Notes |
|----------|----------|---------|--------|-------|
| **Geo-knowledge** | metaphysical (TBD — see Q6) | yes | Explorer job | Name is provisional. Drives village discovery |

### Diplomacy: outsider villages

- A new **Diplomacy** tab in the village view (alongside Buildings/Jobs/…).
  Visible once Exploration is researched (see Q7 — visible earlier?).
- Geo-knowledge accumulates; at thresholds, villages are *discovered*.
  First village: **50 Geo-knowledge**.
- Discovery state lives on the engine/world (so it survives save/load).
- Once a village is discovered, **Cultural Influence** thresholds can
  *promote* it to friendly. First village: **50 Cultural Influence**.
- Friendly-village count caps how many Markets/Caravanserai may be built
  (see Part 2 gating and Q3).

### Cache finds (per-tick random event)

While explorers are employed and functioning, each explorer job has a
**0.1% chance per tick** of discovering a resource cache:
- The resource is chosen randomly from `RAW_MATERIAL_RESOURCES` ∪
  `MANUFACTURED_RESOURCES` (see Q8 — exclude bronze? include paper/clay?).
- The cache value = **1 minute of that resource's production**, ignoring
  consumption. "Production" here means the *catalog base rate* of the job
  that produces it (e.g. farmer's 0.3/tick food → 0.3 × 60 × 5 ticks/s
  — see Q9 for the exact definition, since rates are per-tick and a
  "minute" is 60s = 300 ticks at 5 ticks/s).
- The cache is added to storage but **cannot exceed the storage cap**;
  overflow is discarded (see Q10 — discard, or clamp, or roll a
  different resource?).
- This is a random event with `Math.random`; it will not be reproducible,
  like the birth roll (noted in `tech_debt.md`).

### First village's friendly gift

On promotion to friendly, the first village grants **15 seconds of
production of all resources**, ignoring consumption. Same "production"
definition as the cache (Q9 applies).

## Part 2: Culture & Cultural Influence

### Technologies

| Tech | Cost | Prereqs | Unlocks |
|------|------|---------|---------|
| **Drama** | TBD | `writing` (probably) | Theatre building |

### Buildings

| Building | Category | Cost | Grants | Requires |
|----------|----------|------|--------|----------|
| **Theatre** | Research District? Factory District? (see Q11) | "fair amount of stone/clay, tiny bit of bronze" | Playwright + Entertainer slots (see Q12) | `drama` |

### Jobs

| Job | Building | Produces | Consumes | Stats |
|-----|----------|----------|----------|-------|
| **Playwright** | Theatre | **plays** (capped) + **Cultural Influence** (abstract) | nothing? (see Q13) | TBD |
| **Entertainer** | Theatre | (TBD — see Q12) | plays? | TBD |

### Resources

| Resource | Category | Capped? | Source | Notes |
|----------|----------|---------|--------|-------|
| **plays** | manufactured | yes | Playwright | "Soonish we'll have spending for plays, just not yet" |
| **Cultural Influence** | **abstract** (NEW type) | no (carried to rebirth — see Q14) | Playwright, at rate `plays × resource.baseRatio` | Carried across rebirth; spent on the rebirth screen |

The `abstract` category is a fourth resource type alongside
`rawMaterial` / `manufactured` / `metaphysical`. Open questions about it
are grouped below (Q6, Q14).

### Cultural Influence generation rate

The prompt specifies: per tick, Cultural Influence = `plays ×
resource.baseRatio`. This needs `plays` to be a *stock* the rate reads
from, not a per-tick flow — i.e. the more plays you have banked, the more
influence you generate. See Q15: is `plays` here the current banked
amount, and is `resource.baseRatio` the plays resource's own baseFactor?
(There is no `baseRatio` field today; there is `baseFactor` and
`baseRarity` — see Q16.)

### Friendly-village promotion

- A discovered village becomes **friendly** when its Cultural Influence
  threshold is met (first village: 50).
- Friendly count gates Market/Caravanserai builds (Part 1).

## Part 3: The bridge to iron (deferred, for context)

Not in this work package. Recorded so the path is visible:

`Charcoal Making` (wood → charcoal at a charcoal kiln) → `Iron Mining`
(iron mine, iron ore) → **Bloomery** (ore + charcoal → iron) →
**Blacksmith** (consumes iron, boosts iron-tool-tech jobs — the brazier
pattern again). Each resource gets its own dedicated building, per the
"no foundry" constraint.

---

## Open questions (need answers before coding)

### Resolved decisions (confirmed by the prompter)

| Q | Decision |
|---|----------|
| Q1 | Exploration prereqs = `hierarchy` + `mining`. Cost 650 (slightly above `bronze_pick` at 600). |
| Q2 | Trading cost = 1.30 × Exploration = 845. Prereq = `exploration` only. |
| Q3 | Build gate is **per building type**, not shared: `canBuild(market)` = `existingMarkets < friendlyVillageCount`, and the same rule separately for caravanserai. |
| Q5 | "Bronzesmith effectively working" = **staffed AND able to afford** its bronze consumption this tick (the same canAfford gate the boosts system uses). The gate is **global**: one working bronzesmith anywhere keeps all explorers functioning. |
| Q6 | Geo-knowledge is **metaphysical** (a this-world progress meter, not carried to rebirth). `abstract` is reserved for rebirth-carried currency (Cultural Influence). |
| Q14 | Cultural Influence **resets on rebirth** (the carry-over/spend UI is deferred). The prompter will describe an "exponential persistence mechanism" later — for now, treat it as resetting with the rest of the world. |
| Q4 | Explorer stats = **wisdom (primary) / constitution (secondary)**. |
| Q9 | Cache "1 minute of production" = the **current staffed rate** of the producing job (scales with stats and boosts), × 300 ticks (60s at 5 ticks/s). Not the catalog base rate. |
| Q10 | Cache overflow = **add up to cap and discard the rest** (clamp). |
| Q12 | No separate Entertainer job. The Theatre grants only the **Playwright** job. |
| Q13 | Playwright **consumes paper** (closes the paper loop) and produces plays. |
| Q15 | Cultural Influence rate is **per-tick** (flow→flow), reading the per-tick plays production, not the banked plays stock. |
| Q16 | The rate multiplier is **`plays.baseFactor`** (5.0). Cultural Influence per tick = per-tick plays produced × `plays.baseFactor`. |
| Q7 | The Diplomacy tab is **hidden until `exploration` is researched**. |
| Q18 | A rebirth **resets** geo-knowledge, discovered villages, and friendly status (new world = new map). The rebirth-screen Cultural Influence spend UI is **deferred** — wire only the carry-over/reset for now (cultural influence resets with the rest of the world per Q14). |

The catalog scaffolding for all of the above is committed. What remains
below is still open.

### Tech structure

**Q1. What are Exploration's prerequisites?** "Slightly more expensive
than the priciest bronze tech" suggests it sits at the bronze tier's edge,
but is it gated by a bronze tech (e.g. `bronze_pick`, or `writing`), or
open like `mining`? This decides whether a brand-new player can beeline
it.

**Q2. What is Trading's cost and does it require anything besides
Exploration?** The prompt says Trading is *revealed* by Exploration, but
not its cost or whether it also needs e.g. `hierarchy` or a bronze tool
tech.

### Build gating

**Q3. How exactly does the friendly-village count gate Market/
Caravanserai?** Two readings:
  (a) `canBuild(market)` = `(existing markets) < friendlyVillageCount`, so
      the first friendly village allows one Market, the second allows a
      second, etc.
  (b) Any friendly village unlocks Markets up to the existing cap
      (population/storage), and the count is only flavour.
Reading (a) is implied by "we can only build markets and caravanserais to
the count of friendly villages" — confirm? And does the gate apply
*per building type* (markets and caravanseries each get their own count)
or *shared* (one friendly village = one of either)?

**Q4. What stats drive the Explorer job?** Charisma/wisdom fit the
"explorer/diplomat" flavour and use underused stats, but
strength/constitution fit "rugged travel". This affects the rebirth
gene-roll's value.

### The explorer functioning gate

**Q5. "At least 1 bronzesmith is effectively working" — does that mean
staffed, or staffed AND able to afford its bronze consumption this tick?**
The brazier `boosts` system already gates on affordability (a tender that
can't pay bronze grants no boost). But "explorers do not function at all"
is stronger than "explorers are unboosted". If the bronzesmith goes
broke mid-tick, do explorers produce zero Geo-knowledge that tick? And is
this gate per-explorer-Guild, or global (one working bronzesmith anywhere
keeps all explorers alive)?

### Resource taxonomy

**Q6. Is Geo-knowledge `metaphysical` or `abstract`?** The prompt
introduces `abstract` specifically for things carried to rebirth
(Cultural Influence). Geo-knowledge is *not* carried to rebirth (it's a
this-world progress meter), so by that definition it is `metaphysical`
like research. Confirm? Or should `abstract` cover "progress meters that
do not reset on rebirth" more broadly (in which case Geo-knowledge is
`abstract` too)?

**Q14. Does Cultural Influence reset on rebirth, or carry?** The prompt
says it is "carried over to, and spent on, the rebirth screen." So it
survives rebirth and is a spendable currency there. Does it also persist
*as a stock* into the new world (so you keep generating from it), or is
it consumed by the rebirth spend and starts at 0 in the new world? This
decides whether `abstract` resources are saved with the world or with the
rebirth-metadata.

### Caches and gifts

**Q7. When does the Diplomacy tab appear?** The prompt says villages are
shown there, but the tab itself — is it visible from the start, hidden
until `exploration` is researched, or hidden until the first village is
discovered?

**Q8. Which resources can a cache roll?** "Any rawMaterial or
manufactured" — does that include `bronze` (which would shortcut the
bronze chain), `paper`, `clay`? Or only the "basic" raws (wood/stone/
food) and their direct manufactures?

**Q9. Define "1 minute of production" precisely.** The engine is
per-tick; 1 minute = 60s = 300 ticks at 5 ticks/s. "Production ignoring
consumption" — is it the *catalog base rate* of the producing job (e.g.
farmer `production.food = 0.3` → 0.3 × 300 = 90 food), or the *current
staffed rate* (which scales with stats and boosts)? The former is
deterministic; the latter depends on the player's jobs. The 15s gift
"of all resources" has the same question, multiplied across every
resource that has a producing job.

**Q10. Cache overflow — discard, clamp, or reroll?** "Cannot exceed
storage capacity" — if a 90-food cache would push food over cap, do we
(a) add only up to cap and discard the rest, (b) skip the cache entirely,
or (c) reroll a resource that has room?

### Culture chain

**Q11. Which district does the Theatre go in?** Research District (with
Estate/Library) or Factory District (with the production buildings), or a
new "Cultural" district? It produces a manufactured resource (plays) and
an abstract resource (influence), so it straddles the line.

**Q12. Does the Theatre grant both Playwright and Entertainer slots, or
just Playwright?** The prompt says "this provides the Entertainer job"
but then describes Playwright as the producer. Is the Entertainer a
separate job with its own role (consumes plays → produces something),
or a rename/alternative? If separate, what does the Entertainer produce
and consume? (The research-chains sketch had Performers consuming plays
to make culture; the prompt replaces that with Playwright directly
making Cultural Influence from plays.)

**Q13. Does the Playwright consume anything?** The prompt says
Playwrights "provide two things: plays, and Cultural Influence" and does
not mention consumption. But the research-chains sketch had Playwrights
consuming paper. Keep the paper consumption (closes the paper loop) or
drop it (simpler, but paper then has only the librarian sink)?

**Q15. Is the Cultural Influence rate `plays × baseRatio` reading the
banked plays stock, or the per-tick plays production?** "At a rate of
culture * the resources baseRatio" — if `culture` here means the banked
plays amount, then influence scales with how many plays you've
accumulated (a stock→flow conversion, new to the engine). If it means
the per-tick plays produced, it's a normal flow→flow. The stock reading
is more interesting (bank plays → influence) but needs a new rate kind.

**Q16. There is no `baseRatio` field on resources today; there is
`baseFactor` and `baseRarity`.** Which one drives the Cultural Influence
rate? `baseFactor` is the market-value weight (food 0.4, bronze 8.25);
using it would make influence from bronze-plays worth ~20× influence
from food-plays. Is that intended, or should influence use a flat per-
resource constant?

### General

**Q17. Save/load.** New state to persist: discovered villages, friendly
villages, Geo-knowledge, plays, Cultural Influence, the
explorer-cache random rolls (do we seed them?). The save format
(`saveSystem.ts`) will need a migration step (the chain is empty today).
Confirm this is in scope?

**Q18. Rebirth interaction.** Cultural Influence is carried to rebirth
and spent there. Does a rebirth reset Geo-knowledge, discovered villages,
and friendly status (new world, new map)? Presumably yes, but confirm —
and does the *spent* Cultural Influence buy concrete things on the
rebirth screen (what?), or is the spend UI deferred with just the
carry-over wired now?

## Suggested build order (if the questions resolve toward the obvious)

1. Resource catalog: add `geo_knowledge`, `plays`, `cultural_influence`;
   add `abstract` category.
2. Tech catalog: `exploration`, `bronze_machete`, `trading`, `drama`.
3. Building catalog: `explorers_guild`, `theatre`; re-gate
   `market`/`caravanserai` requiresTechs to `trading`.
4. Job catalog: `explorer`, `playwright` (and `entertainer` if Q12 says
   separate).
5. Engine: explorer functioning gate (Q5), cache random event, village
   discovery/promotion state, Cultural Influence rate (Q15/16), build
   gate for market/caravanserai (Q3).
6. UI: Diplomacy tab, Diplomacy panel, Theatre in buildings, Explorer in
   jobs, new resources in ResourcePanel, rebirth-screen Cultural
   Influence display/spend.
7. Tests: engine rules for each new gate, rate, and threshold; cache
   clamping; village discovery at 50; promotion at 50.
8. Save migration.
