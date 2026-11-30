# Progression Timing: Estimating How Long an Era Takes

This is a methodology doc, not a spec. It defines a repeatable way to
estimate how long a stretch of the game should take a first-rebirth
player — e.g. "early game → first village discovered" or "start → first
rebirth" — from the catalogs alone, before any playtesting. It is meant
to be run for every period as new content lands (bronze, late bronze,
iron), so pacing can be tuned at design time instead of discovered at
playtest time.

## Why this is tractable here

Build & Grow is unusually well-suited to an analytical pacing model:

- The engine is **deterministic given a policy**. There is no RNG except
  the birth roll (which has a closed-form mean) and market prices
  (player-driven, not needed for lower-bound estimates).
- Every rate is **catalog-derived** (jobs, buildings, species), never
  measured, so `t = cost / rate` is exact under an assumed worker mix.
- The tick rate is fixed (5 ticks/s) and time is game-time, so a
  formula in seconds converts cleanly to wall-clock at 1× speed.
- The engine is headless-runnable (`createTestWorld` + `runTicks`), so
  an estimate can be **verified by simulation** in Vitest once written.

## The model

Time-to-milestone is a sum of *gates*. A gate is anything the player
must accumulate or afford, and each has a closed-form time:

### Gate types

| Gate | Formula | Notes |
|------|---------|-------|
| Research a tech | `researchCost / researchRate(t)` | researchRate = population × per-species research/tick × librarian multiplier, ×5 ticks/s |
| Afford a building | `max over cost resources of (remaining / rate)` | rates from the current worker mix; wood/stone/food production from jobs catalog |
| Population growth | `Σ 1 / birthRate(p)` or closed form below | housing must exceed population at each step |
| Resource accumulation | `threshold / rate` | e.g. geo-knowledge 50 for village-1 discovery |
| Storage cap | `cap − stock at switch time` | a resource can't pass its storage until the cap is raised |

The last is the interesting one: storage caps turn a linear accumulation
into a two-phase problem (accumulate to cap, build the cap-raiser, resume).
Model caps as: `rate × t ≤ cap(t)` — if the needed amount exceeds the cap,
insert the cap-raising building's own gate first.

### Worker-mix assumption (the one real assumption)

The dominant unknown in `cost / rate` is the worker mix, because a
player who builds 4 farms staffs more farmers than one who builds 1.
The model assumes a **canonical policy** that we define once and reuse:

> **Canonical policy (first rebirth, 1× speed):** build the cheapest
> job-building first; staff every built job slot at capacity; assign
> overflow to `settler`; never idle a slot; research the cheapest
> available tech whose period ≤ current period; build housing when
> population is within 1 of capacity.

This is deliberately simple and slightly suboptimal — it is a *typical*
first-rebirth player, not a speedrunner. To measure sensitivity, run the
estimate with 2–3 policy variants (greedy-cheapest, food-first,
research-first) and report the spread; if the spread exceeds ~2×, the
pacing depends more on player skill than on the catalogs, which is a
design smell for this genre (we want era length driven by content, not
by optimization skill).

### Population growth closed form

Births roll every `G = 25` ticks (5 s) with chance
`c(p) = 0.25 + 0.01·floor(p/40)` capped at 1. Mean wait for one birth at
population p is `G / c(p)` seconds. To grow from p₀ to p₁ (assuming
housing never binds):

```
T(p₀→p₁) = Σ_{p=p₀}^{p₁-1} 5s / (0.25 + 0.01·floor(p/40))
```

Below 40 pop this is exactly `20s` per person (4 people × 5 s). Housing
binding makes each step conditional: if population reaches capacity k,
no birth rolls succeed until housing is built, so insert the housing
gate (wood/stone cost) at that point. Because births are per-5-second
Bernoulli trials, this mean is also the *typical* experience (variance
is modest: each birth is a small multiple of the mean).

### Putting it together: era timeline

For a milestone M (e.g. "first village discovered"):

1. Enumerate the required tech chain (Dijkstra over `prereqs`, weighted
   by researchCost).
2. For each tech in chain order, compute the research gate time at the
   population/worker-mix expected at that point (population from the
   growth model, worker mix from the canonical policy).
3. For each building the tech chain requires (mines for bronze, brazier,
   explorers' guild...), compute the affordability gate with rates from
   the mix available at that point.
4. Add accumulation gates (geo-knowledge 50 → village-1; cultural
   influence 50 → friendly).
5. Sum. Report in minutes at 1× speed.

Milestones worth estimating per era, in order:

- Neolithic: first farm, first hut, population 10
- Bronze: bronze_alloy researched, first bronze tool tech, full bronze tool set
- Late Bronze: exploration researched, village-1 discovered (50 geo-knowledge),
  village-1 friendly (50 influence), first rebirth (1000 gold)

### Worked example: start → village-1 discovered

Rough pass with the canonical policy, using current catalog values:

- Starting research rate: 4 humans × 0.02 × 5 = **0.4/s**
- `hierarchy` (50) + `mining` (250) + `exploration` (650) = 950 research,
  minus the 200-cap issue: research storage caps at 200 until a library
  is built, so exploration (650) cannot be banked in one go. The cap
  gate means a library (paper chain: paper_making 95 → writing 150 →
  library building) is on the critical path before exploration can be
  *afforded*, though it can be researched in slices as research
  accumulates — no, research is spent instantly on research, so the cap
  only binds between techs, not during one. The binding constraint is
  simply `rate × t`, and the cap means research above 200 is wasted
  while idle. In practice the player researches techs in sequence, so
  the cap rarely wastes points until the late game.
- Exploration chain: hierarchy 50 + mining 250 + exploration 650 ≈
  **950 research**. At 0.4/s that's 2375 s alone, but population grows
  and librarians multiply, so the true rate climbs.
- Geo-knowledge: 1 explorer at 0.02/tick × 5 = 0.1/s → 50 geo-knowledge
  = 500 s, but exploration also needs the explorers' guild built and a
  bronzesmith boosting (bronze_machete tech, 750 research) for the
  boost to apply.

A full worked number for this milestone should be produced by the
simulator (below), not hand-summed — the hand pass above exists to show
the shape of the model and where its gates bind.

## Verification: the pacing simulator

Because the engine is headless, the estimate does not stay a guess — it
is a running test. `src/systems/__tests__/pacingSim.ts` implements the
canonical policy and `src/systems/__tests__/pacing.test.ts` asserts
four milestones land inside approved bands. The policy controller:

1. Builds a fresh world via `createInitialState()` (a real new game, not
   a `createTestWorld` stub, so the starting job assignments and stock
   are what a player sees).
2. Takes one policy step every growth interval (25 ticks):
   - research the first affordable tech in canonical order (earlier
     period first, cheapest within a period); the order is a
     *preference*, not a fence, so an unaffordable tech does not pin
     research at the storage cap and block everything behind it;
   - add a hut when the next birth would hit capacity;
   - build the next building in a preference order, gated on a food
     reserve so a starved city builds nothing;
   - rebalance the whole workforce in priority order (everyone returns
     to the default job first, so a job built later can actually draw
     workers); farmers are staffed to a food-rate floor, not to
     capacity, so they do not absorb every citizen; the bronzesmith
     waits on a bronze reserve, or its upkeep drains the stock the
     bronze-priced buildings need; librarians and chiefs step aside
     once every tech is researched, freeing their paper to the
     playwrights;
   - sell the dearest surplus at the market once one is built.
3. Runs `engine.runTicks(n)` in batches of 25 until the milestone
   condition is true (bronze_alloy researched, village discovered,
   village friendly, or gold ≥ 1000).
4. Asserts the total minutes fall inside the band declared in `BANDS`.

If the simulated time drifts outside the band after a balance change,
that is a *pacing regression* — the test pins it. The band, not the
point estimate, is the deliverable: RNG (births) and policy variance
mean a point value would be flaky.

Determinism note: `GameEngine(initialState, random)` accepts a seedable
RNG. It is seeded in the simulator for reproducibility across runs; if
the band is generous enough, an unseeded run is fine too, but seeded
runs make CI failures debuggable.

## The `period` tag as the grouping key

The methodology leans on the tech `period` field added in the catalog:

- **Era membership:** a period's techs define its research budget. Era
  length ≈ Σ period tech researchCosts / era-average researchRate.
- **Chain analysis:** prereq chains can cross periods (bronze_pick
  needs writing). The model reads the chain, not the period, for
  dependency order; the period tag only marks which chapter the tech
  belongs to.
- **Research tab headers:** the panel now groups buttons under period
  headers, so a player sees the chapters the model measures — and the
  pacing of what's left in an era is visible at a glance.

When iron content lands: tag the new techs `iron`, add their research
costs to the model, extend `TECH_PERIODS` ordering only if a new era
slot is needed (the slot already exists), and rerun the simulator to
produce the iron-era band.

## Caveats

- **Player skill swamps the model at the margins.** A player who never
  builds a library will sit on capped research; the model's canonical
  policy is one point in a wide space. The spread check (above) is the
  guard against over-fitting the model to one play style.
- **Market/gold is player-driven.** The first-rebirth gold requirement
  (1000 gold) depends on market prices and merchant count, which depend
  on what the player chooses to trade. For the rebirth milestone, either
  assume a fixed sell-the-surplus policy or accept a wide band.
- **Rebirth bonuses compound.** This model is for the *first* rebirth.
  Post-rebirth runs carry stat bonuses that raise every rate; a
  post-rebirth model would need the rebirth bonus factor as an extra
  multiplier, era by era.
- **Numbers drift.** The model's constants (0.02 research/person/tick,
  25-tick growth interval, 1.35× cost scaling, 50/50 village thresholds)
  live in the catalogs and `population.ts`. The doc cites them for
  grounding; the simulator reads them live, so it never drifts from the
  code. Update this doc's worked example only when the shape changes,
  not when a constant moves.
