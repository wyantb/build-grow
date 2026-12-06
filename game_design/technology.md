# Technology

Every living person in your city makes small discoveries as part of their
daily life. These discoveries accumulate as **research**, a resource that
builds over time and will eventually unlock new buildings, jobs, and
civilization upgrades.

## Per-person research generation

Each species produces a small, fixed amount of research per person per
tick, regardless of employment:

| Species | Research / tick |
|---------|----------------:|
| Human   | 0.020           |
| Elf     | 0.022           |

This means research grows proportionally with your population. At the
start, with 5 humans, you produce 0.100 research per tick (0.500 per
second).

## Research storage

Research is capped by the **City Library**, a facility that comes with the
City Center. The starting cap is 200 research. Future buildings will raise
this cap.

Research, like other capped resources, is clamped to its storage limit at
the end of every tick.

## Period tags

Every technology in the catalog carries a `period` naming its historical
era, ordered by `TECH_PERIODS`. A tech's period is never earlier than any
of its prereqs' periods — enforced by a Vitest invariant — so each period
is a chapter of the game. The Research panel groups its buttons under period
headers, and the pacing simulator (see the "Pacing sim model" section of
`AGENTS.md`) uses the tags to measure how long each chapter takes.

The periods, in order:

| Period | Name | Notes |
|--------|------|-------|
| `neolithic` | Neolithic | the starting chapter |
| `bronze` | Bronze Age | |
| `late_bronze` | Late Bronze Age | |
| `iron` | Iron Age | |
| `classical` | Classical Age | the Glass / Observatory chapter, and `monuments` |
| `proto_steel` | Proto-Steel Age | techs after `monuments` (today: `coal_mining`) |

## Tool-tech splits

Each metal tier splits its "tools" into per-job technologies that the
matching forge grants, with escalating research costs. The forge (the
bronzesmith for bronze, the blacksmith for iron) is a pure consumer that
boosts the jobs its researched techs list, per active worker.

- **Bronze** (bronzesmith, `perWorker` 0.25): `bronze_hoe`→farmer,
  `bronze_axe`→lumberjack, `bronze_chisel`→quarrier,
  `bronze_pick`→copper/tin miner, `bronze_machete`→explorer.
- **Iron** (blacksmith, `perWorker` 0.35): `iron_hoe`→farmer,
  `iron_axe`→lumberjack, `iron_chisel`→quarrier,
  `iron_pick`→copper/tin/**iron** miner, `iron_machete`→explorer.

`iron_machete` is also what lets a blacksmith satisfy the explorer gate
(see `## Tool Boosts` in `AGENTS.md`): an employed, affordable blacksmith
with `iron_machete` researched opens the gate, in addition to the
bronzesmith/`bronze_machete` path.

## Cross-era boost techs

Beyond re-offering the previous tier's boosts, a tool tier introduces
boosts for jobs from two eras back. Iron adds:

- `iron_kiln` → boosts the **ceramist** (a neolithic-era job).
- `iron_press` → boosts the **paper maker** (a neolithic-era job).

Both are granted by the blacksmith. When a later metal tier lands, extend
the same split and add its own two-eras-back boost techs.

## Building reinforcement techs

Some buildings upgrade in place rather than being replaced. A
reinforcement tech, once researched, instantly expands the storage of
every existing copy of the building and adds to the build cost of
future copies. See `game_design/buildings.md` for the full mechanic.

- `bronze_reinforcement` (Bronze, prereq `bronze_alloy`): lines sheds
  with bronze banding, adding storage for copper, tin, paper and bronze
  plus expanded wood, stone and clay. New sheds cost bronze.
- `iron_reinforcement` (Iron, prereq `iron_smelting`): fits sheds with
  iron frames, adding storage for iron ore and iron plus expanded wood
  and stone. New sheds cost iron.

The research cost for each is ~85% of the city center's storage cap for
the tier's metal — a lump sum, not a per-building retrofit, so the
upgrade never locks out a player who built many sheds in advance.

## Tech grants

A technology may carry a `grant` — the inverse of `materialCost`: a bill
of resources *credited* the instant the tech is researched. Capped
resources are clamped to storage; uncapped ones land whole. The grant is
per-research (techs reset on rebirth, so it is re-earned each life), and
`grantedOnly` techs never carry one (they go through the village-unlock
path, not `researchTechnology`).

Today only Astronomy uses it: it grants 350 geo-knowledge, enough to
cross village-2's discovery threshold, so the player does not have to staff
explorers all the way to the threshold to find Hephaestia.

## Classical Age techs

The Classical chapter adds the Glass / Observatory chain and the
dramatic-culture line. Each tech's period is `classical` and its prereqs
sit in earlier periods, so the invariant keeps the chapter ordered.

| Tech | Prereqs | Research cost | Unlocks |
|------|---------|--------------:|---------|
| Glassblowing | masonry | 1500 | Sand Quarry, Glassworks, glassblower (and the sand/glass resources) |
| Astronomy | masonry, manuscript_binding | 4000 | Observatory, astronomer; village-2 discovery; grants 350 geo-knowledge |
| Monuments | astronomy, **skill** `faith_instinct` | 5000 | Monuments (see `monuments.md`); the first-rebirth gate; coal_mining |
| Dramatic Culture | drama_guild | 2200 | boosts the scribe and paper maker (the dramaturge's craft spreads through the scriptorium and paper mill) |

Astronomy is the **classical capstone**: the most expensive Classical tech
before Monuments. `monuments` is gated by a **skill** as well as a prereq: a
tech's `requiresSkills` hides it until the avatar knows the skill (Faith Instinct, earned by
discovering village 2) and blocks its research. Finishing a monument is the
rebirth prerequisite (see `game_design/rebirth.md`). Glassblowing sits between manuscript_binding
and patronage_system in cost — a mid-Classical tech that opens the
material chain Astronomy needs (the Observatory's bill includes glass).

The `coal_mining` tech is `proto_steel` and is researched after `monuments`,
behind the `inspiring_faith` skill that finishing the first monument grants.
`steel_production` (6000 research, after `coal_mining`, needing both `inspiring_faith` and the `steel` skill from the Foundation - Steel buy) is the first
steel tech: a placeholder gate with no effect yet (proposal; tune freely).

A tech may set `skillLockedNote`: it then shows in the Research panel before
its skill is earned, disabled in a hatched, dashed-border style (a `?` marks
it), with the note as a warning in its tooltip. `monuments` does this: until
village 2 is discovered, "you need to explore and discover something".
