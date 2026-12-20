# Resources

Resources are produced and consumed every tick by the jobs you staff. Most
resources are **capped** — your city cannot hold more than the storage
capacity allows.

Most storage comes from buildings' storageBonus.

Many resources (e.g. clay, copper, tin, bronze, etc) are not revealed, in storage
breakdowns, the resources leftnav, or otherwise prior to first production.

## Job-based production

Most jobs in the catalog declares a **production** rate per tick for one or
more resources and an optional **consumption** rate for resources it spends.

The per-tick rate for a resource is:

```
rate = Σ(staffed_jobs) production[resource] × stat_multiplier - consumption[resource]
```

`stat_multiplier` comes from the species stats of the worker assigned to
the job. The production is scaled by the relevant stats (e.g. strength for
woodcutters, constitution for farmers). Consumption is **not scaled** — it
is a flat cost the job pays each tick, regardless of who works it.

## Processed resources

Some resources represent raw materials - wood, stone, copper, tin, iron, etc.

Many more resources represent manufactured products - clay (fired stone "earth"),
bronze (allowed of copper and tin), cement, etc.

Steel (a tier 3 manufactured resource) is made from iron ingots and coal. The
City Center holds 150 of it (the Steel Furnace stores none), and it is locked
behind Steel Production. The City Center also holds 150 coal.

INVARIANT: generally speaking, every manufactured resource should have a higher
resource "base factor" (influences market value) and "rarity" (influences amount
traded per tick; units traded per tick = the universal base 0.5 / rarity).

## Species consumption and research

Each species has a base **food consumption** per person per tick and a base
**research production** per person per tick. These apply to every person
of that species, employed or not:

The numbers live in `foodConsumption` and `baseResearch` in
`src/data/species.ts`. Species differ: elves eat a little less and research
a little more than humans.

Food consumption reduces the food pool every tick. Research accumulates
into the research cap from the City Library.

## Resource rates are derived, never measured

A resource's rate is the net per-tick change summed over staffed jobs,
multiplied by the tick frequency (5). The engine is the single source of
truth for rates; the UI mirrors them.

## Resource lifetimes (across loops)

Resources split into two lifetimes, decided by what survives a time travel:

- **World resources** — everything on the `resources` record. They reset to
  a fresh world's amounts on every loop: raw materials, manufactured
  goods, food, gold, research, geo_knowledge, plays, discourse,
  cultural_influence, production_influence, scientific_influence,
  aetheric_influence, and the derived world_influence.
- **Prestige resources** — `faithPower` and the influence-history ring.
  They live on the `prestige` subtree of `WorldState`, not on `resources`,
  and survive time travel wholesale. See `game_design/rebirth.md`.

`cultural_influence`, `production_influence`, `scientific_influence`,
`aetheric_influence`, and `world_influence` are all **influence-type** world resources: they reset
each birth. `cultural_influence` is the village-diplomacy currency (it
promotes outsider villages to friendly, including village-2).
`production_influence` and `scientific_influence` are accrued every tick
from overflow; `world_influence` is the derived sum of all four accrued influences, and its history compounds into faster influence and
the monuments' Temple Boosts. None of them is a village gate. Monuments are an
**influence sink**: each names one influence component it deducts from, at the
same time as its other costs (see `game_design/monuments.md`). See
`game_design/rebirth.md` for all four.

## The influence resources

`aetheric_influence` is the aether-side influence resource. Every job that
pulls aether from the pool produces it, at 10 per unit of aether drawn, scaled
by the accrual multiplier (see `game_design/mana.md`).

In the resource panel, every influence (including `world_influence`) is hidden
until the avatar knows `faith_instinct`; `aetheric_influence` also needs
`mana_knowledge`. Maps (`geo_knowledge`) appear once the exploration tech is
researched. Gold appears once Exploration is researched or the avatar knows
`merchant_expertise`. Entries declare these gates with `requiresSkills` and `unlocksTech` / `revealedBySkills`.

The influence resources (`cultural_influence`, `production_influence`,
`scientific_influence`, `aetheric_influence`, `world_influence`) are uncapped
and not traded. The first four are true accrued resources; `world_influence` is derived:

- **Cultural Influence** is co-produced by the Theatre/Drama Guild chain:
  `plays` carries a `productionInfluence` flag that yields
  `cultural_influence` at `1 unit per baseFactor` of net plays produced
  (production minus consumption, summed over jobs), scaled by the accrual
  multiplier.
  It promotes villages to friendly when its amount (or scientific
  influence, whichever is larger; they do not add) crosses a village's
  `friendlyThreshold`, and it is a component of World Influence.
- **Production Influence** accrues every tick from overflow — when a
  capped raw-material or manufactured resource is still produced past
  its storage cap, the discarded amount becomes `overflow × baseFactor`
  of this resource (raw materials ÷ `RAW_INFLUENCE_MOD`) times the capped
  multiplier (x1.25, up to x2.0 with Faith buys), scaled by the accrual multiplier.
  With the Production Influence Faith buy, every unit produced pays the
  base amount instead, times the capped multiplier while the resource sits
  at its cap, and overflow pays nothing more (see `rebirth.md`). Plays,
  discourse and manuscript at their cap take the capped multiplier on their
  co-produced influence too. Resources that
  co-produce their own influence are excluded, so they are never counted
  twice: plays → cultural influence, manuscript → scientific influence,
  discourse → half cultural and half scientific (`productionInfluence`
  takes a resource id, or a record of shares).
- **Scientific Influence** accrues every tick from overflow — when
  research is still generating past its cap, the discarded amount becomes
  `overflow × SCIENTIFIC_INFLUENCE_FACTOR` (0.5, i.e. overflow ÷ 2) of this resource, scaled by the accrual multiplier.
- **World Influence** is **not** accrued. It is a derived value, read
  live as `cultural_influence + production_influence +
  scientific_influence + aetheric_influence`. Its per-run amount resets each loop; only its
  history snapshots persist. See `game_design/rebirth.md`.

## Aether crystals

`aether_crystals` is an uncapped, untraded metaphysical resource made by
crystallizers (Crystallization Hall) once Aether Crystallization is researched.
It lives on `resources` but is carried through time travel: the next world
starts with the crystals the player held, less the cost of the aether floor
bought on the time travel screen. See `mana.md`.

## World aether

The world aether pool is a per-world value kept beside the resources, not a
catalog resource: it has no cap, no market and no row in the resource list.
It resets each loop and is not a prestige resource. A purchased `aetherFloor`
(see `mana.md`) is added to what the pullers draw on, outside the pool. It is shown in the
Resources header once the avatar knows `mana_instinct`. See
`game_design/mana.md`.

## New raw and manufactured resources (Classical Age)

Two resources arrive with the Glassblowing tech (Classical era):

| Resource | Category | Produced by | Consumes | baseFactor | baseRarity |
|----------|----------|-------------|----------|-----------:|-----------:|
| Sand | rawMaterial | sand_miner (Sand Quarry) | — | 1.75 | 2 |
| Glass | manufactured | glassblower (Glassworks) | 0.45 sand + 0.3 wood/tick | 10.5 | 5 |

Both are capped and tradeable. Glass sits between concrete and discourse
in value — a high-value classical material. See `game_design/buildings.md`
and `game_design/jobs.md` for the buildings and jobs.

## Zinc, brass and steam parts (Belle Époque)

| Resource | Category | Produced by | Consumes | baseFactor | baseRarity | Tier | City Center storage |
|----------|----------|-------------|----------|-----------:|-----------:|-----:|--------------------:|
| Zinc | rawMaterial | zinc_miner (Zinc Mine) | — | 3 | 3.5 | — | 200 |
| Brass | manufactured | brass_caster (Brass Foundry) | 0.2 copper + 0.1 zinc/tick | 12 | 5.5 | 3 | 100 |
| Steam Parts | manufactured | steam_fitter (Steam Works) | 0.08 steel + 0.12 copper + 0.08 brass/tick | 55 | 7 | 4 | 100 |

All three are capped and tradeable. Zinc and brass are revealed, and have
storage, once Zinc Supply is researched; steam parts once Steam Parts is. Brass
sits between iron and steel in value; steam parts are the most expensive
manufactured good that is not a cultural product. Each job clears the 1.5x
manufactured-value floor in `catalogValueInvariants`.

## Oil (Fusion Age)

| Resource | Category | Produced by | baseFactor | baseRarity | City Center storage | Half-life | Tradeable |
|----------|----------|-------------|-----------:|-----------:|--------------------:|----------:|-----------|
| Oil | rawMaterial | oil_driller (Steam Drill Derrick) | 9 | 5 | 500 | 10 s | no |
| Infused Oil | manufactured (tier 4) | infuser (Infusion Chamber) | 70 | 8 | 20 (Oil Tanks add 100 each) | — | no |
| Infused Steel | manufactured (tier 4) | steel_infuser (Steel Infusion Hall) | 290 (placeholder) | 9 (placeholder) | 200 (placeholder) | — | no |

Oil is revealed, and has storage, once Drill for Oil is researched. It is
unstable: a resource entry may carry `halfLifeSeconds`, and each tick the stock
is scaled by `0.5 ^ (1 / (halfLifeSeconds × ticksPerSecond))`, before that
tick's production. The decay acts on the stock as a whole; no per-batch
bookkeeping is kept. A resource may also set `minDecayPerTick` (oil: 0.001), the
least it loses each tick, so a small stock drains to 0; the loss never exceeds
the stock. The rate panel and the resource breakdown show it as a
loss (the breakdown's "Dissipation" consumer), so a stock settles where
production balances dissipation. A stabilization tech is not built yet.

## Coffee, paintings and sculptures (Victorian Age)

| Resource | Source | baseFactor | City Center storage | Tradeable |
|----------|--------|-----------:|--------------------:|-----------|
| Coffee | bought from Hephaestia (village 2); no job produces it | 16.5 | 100 | yes |
| Painting | artist | 35 | 10 | no |
| Sculpture | sculptor | 50 | 10 | no |
| Curios | artisan | 48 | 10 | no |

- **Coffee** declares `revealedByVillage` and `revealedByTech`: it is hidden
  until village 2 is friendly or Salon is researched, either one. A Trade
  Partner Faith buy for coffee reveals it too. Trade in it opens only with a
  friendly village 2 or the Faith buy. Its rarity is 5, bronze's.
- **Coffee's price** is set so that one coffee buy position (0.1 coffee/tick,
  2.475 gold/tick) costs what 4 bronze sell positions earn. A Salon Host
  drinks 0.05 coffee/tick, half a position, so one position feeds two hosts
  and each host costs 1.238 gold/tick.
- **Painting**, **Sculpture** and **Curios** have no consumer except the
  Temple of the Muse's bill. Producing them yields cultural influence
  (`productionInfluence`), like plays. Curios arrive with the Artisans tech
  (Belle Époque) from the artisan, who burns wood, brass, glass and plays.

