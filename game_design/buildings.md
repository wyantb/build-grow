# Buildings

Buildings are the physical infrastructure of your civilization. Each building
provides job capacity, production bonuses, adds storage, and/or unlocks
new capabilities.

## Core Rules

- **Buildings provide job slots.** Each building of a given type adds one
  capacity slot for its associated job. E.g., one Lumberjack Camp → one
  Lumberjack job slot.
- **Some buildings grant no job slot.** A building that improves something
  else — the Caravanserai boosts trade capacity rather than adding a worker
  — has no entry in the building → job mapping. See `game_design/jobs.md`.
- **Buildings have escalating costs.** Each additional building of the same
  type costs 1.35× more by default. A building may override the rate with
  `scaleFactor`: the smith forges (Bronzesmith, Blacksmith) declare
  `scaleFactor: 3.5` because their boost sits on a single worker, so a
  second copy adds nothing but upkeep and should be a deliberate, expensive
  choice rather than the default.
- **Buildings are built instantly.** If the player can pay the cost, the
  building exists the moment they click it. There is no construction time and
  no construction state.
- **Buildings are permanent** once built.
- **A new game starts with one finished hut.** It is part of the starting
  world, not something the player builds. See `game_design/population.md`.

## Building Catalog

See src/data/buildings.ts

### Categories

| Category | Buildings |
|----------|----------|
| Residential Block | Hut, Insula |
| Rural District | Lumberjack Post, Quarry, Farm, Copper Mine, Tin Mine, Iron Mine, Limestone Quarry, Sand Quarry |
| Factory District | Copper Kiln, Bronzesmith, Pottery Studio, Paper Mill, Iron Smelter, Blacksmith, Concrete Mixer, Glassworks |
| Research District | Estate, Library, Theatre, Academia, Scriptorium, Drama Guild, Observatory |
| Commercial District | Market, Caravanserai |
| Storage | Shed, Grain Silo |

## Tech-Gated Upgrades

Some buildings evolve through the tech tree rather than being replaced by
new building types. A building declares `storageBonusUpgrades` and
`costUpgrades`, each entry gated by a technology. When the tech is
researched, every existing copy of the building gains the upgrade's
storage bonus instantly, and every subsequent copy costs the upgrade's
added resources on top of the base cost. The building's display name
changes to reflect the highest tier reached.

### The Shed Reinforcement Line

The Shed is the only building that uses this mechanic today. It starts
storing wood, stone and clay. Two reinforcement techs expand it:

| Tech | Period | Prereq | Research Cost | New Storage per Shed | New Build Cost |
|------|--------|--------|---------------|----------------------|----------------|
| Bronze Reinforcement | Bronze | Bronze Alloy | 128 | +100 wood, +100 stone, +50 clay, +100 copper, +100 tin, +50 paper, +50 bronze | +5 bronze |
| Iron Reinforcement | Iron | Iron Smelting | 128 | +100 wood, +100 stone, +100 iron ore, +50 iron | +5 iron |

The research cost is set to ~85% of the city center's storage cap for
the tier's metal (150 for both bronze and iron), so the upgrade is
affordable once the player is producing that metal but still a
deliberate spend.

The display name progresses: **Shed** → **Bronze Shed** → **Iron Shed**.

The Shed is the only building with a copy cap. Only 10 may stand before
any reinforcement tech; Bronze Reinforcement raises the cap to 15 and
Iron Reinforcement to 20. The cap is a hard limit, not a cost gate: the
build button is disabled at the limit and re-enables the instant a
reinforcement tech lands.

The ceramist's +5% spacing multiplier applies to the full reinforced
bonus, not just the base.

## The Glass / Observatory chain (Classical Age)

Three Classical-era buildings form the chain that ends in the rebirth
gate. Each is gated by a Classical tech (see `game_design/technology.md`).

| Building | Category | Cost | Requires tech | Job slot |
|----------|----------|------|---------------|----------|
| Sand Quarry | Rural District | 120 wood, 100 stone | Glassblowing | sand_miner (1) |
| Glassworks | Factory District | 40 wood, 150 stone, 10 concrete, 30 iron | Glassblowing | glassblower (1) |
| Observatory | Research District | 40 iron, 30 concrete, 20 glass, 5 discourse | Astronomy | astronomer (1, village-gated) |

- **Sand Quarry** mirrors the Limestone Quarry: a Rural District mine for
  a bulk raw material (sand, baseFactor 1.75).
- **Glassworks** mirrors the Concrete Mixer: a converter that consumes
  sand (~0.8/tick per worker) to produce glass (~0.3/tick), a precious
  manufactured material (baseFactor 10.5).
- **Observatory** is the classical capstone — the era's terminal landmark.
  It grants `+500` research storage. Building the first one pushes a
  one-time story entry and opens the path to rebirth (see
  `game_design/rebirth.md`). It is also the `requiresBuilding` that lets
  the second village (Hephaestia) be discovered.

The Observatory's astronomer job slot is **village-gated**: the
Observatory can be built as soon as Astronomy is researched, but the
astronomer cannot be staffed until village-2 (Hephaestia) turns friendly
and grants the `astronomer` job unlock. The building grants the capacity;
the village grants the job. See `game_design/jobs.md`.
