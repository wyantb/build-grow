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

INVARIANT: generally speaking, every manufactured resource should have a higher
resource "base factor" (influences market value) and "rarity" (influences amount
traded per tick; units traded per tick = the universal base 0.5 / rarity).

## Species consumption and research

Each species has a base **food consumption** per person per tick and a base
**research production** per person per tick. These apply to every person
of that species, employed or not:

| Species | Food / tick | Research / tick |
|---------|------------:|----------------:|
| Human   | 0.025       | 0.020           |
| Elf     | 0.020       | 0.022           |

Food consumption reduces the food pool every tick. Research accumulates
into the research cap from the City Library.

## Resource rates are derived, never measured

A resource's rate is the net per-tick change summed over staffed jobs,
multiplied by the tick frequency (5). The engine is the single source of
truth for rates; the UI mirrors them.

## Resource lifetimes (across rebirth)

Resources split into two lifetimes, decided by what survives a rebirth:

- **World resources** — everything on the `resources` record. They reset to
  a fresh world's amounts on every rebirth: raw materials, manufactured
  goods, food, gold, research, geo_knowledge, plays, discourse,
  cultural_influence, and worldInfluence.
- **Prestige resources** — `faithPower` and the influence-history ring.
  They live on the `prestige` subtree of `WorldState`, not on `resources`,
  and survive rebirth wholesale. See `game_design/rebirth.md`.

`cultural_influence` and `worldInfluence` are both **influence-type**
world resources: they reset each birth. `cultural_influence` is the
village-diplomacy currency (it promotes outsider villages to friendly,
including village-2). `worldInfluence` accrues from saturated production
and its history compounds into a permanent production boost — but it is
**not** a village gate. See `game_design/rebirth.md` for both.

## The abstract resources

The abstract resources (`cultural_influence`, `worldInfluence`) are
uncapped and not traded. They are not produced by a job directly:

- **Cultural Influence** is co-produced by the Theatre/Drama Guild chain:
  `plays` carries a `productionInfluence` flag that yields
  `cultural_influence` at `1 unit per baseFactor` of plays produced.
  It promotes villages to friendly when its amount crosses a village's
  `friendlyThreshold`, and it contributes to World Influence.
- **World Influence** accrues every tick from overflow — when a capped
  resource is still being produced past its storage cap, or research is
  still generating past its cap, the discarded amount becomes influence
  (`overflow × baseFactor` for raw/manufactured goods, `overflow × 100`
  for research). It is multiplied by an accrual multiplier derived from
  prior births' influence history. Its per-run amount resets each
  rebirth; only its history snapshots persist. See `game_design/rebirth.md`.

## New raw and manufactured resources (Classical Age)

Two resources arrive with the Glassblowing tech (Classical era):

| Resource | Category | Produced by | Consumes | baseFactor | baseRarity |
|----------|----------|-------------|----------|-----------:|-----------:|
| Sand | rawMaterial | sand_miner (Sand Quarry) | — | 1.75 | 2 |
| Glass | manufactured | glassblower (Glassworks) | 0.8 sand/tick | 10.5 | 5 |

Both are capped and tradeable. Glass sits between concrete and discourse
in value — a precious classical material. See `game_design/buildings.md`
and `game_design/jobs.md` for the buildings and jobs.
