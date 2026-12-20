# Buildings

Buildings are the physical infrastructure of your civilization. Each building
provides job capacity, production bonuses, adds storage, and/or unlocks
new capabilities.

## Core Rules

- **Buildings provide job slots.** Each building of a given type generally adds one
  capacity slot for its associated job. E.g., one Lumberjack Camp → one
  Lumberjack job slot.
- **Some buildings grant no job slot.** A building that improves something
  else — the Caravanserai boosts trade capacity rather than adding a worker
  — has no entry in the building → job mapping. See `game_design/jobs.md`.
- **Buildings have escalating costs.** Each additional building of the same
  type costs 1.35× more by default. A building may override the rate with
  `scaleFactor`: e.g. the smith forges (Bronzesmith, Blacksmith, Steelsmith) and the
  School Supply Depot declare `scaleFactor: 3.75` as a design criteria to limit
  how practical it is to boost, and to make them obviously productive jobs to staff.
- **Buildings are built instantly.** If the player can pay the cost, the
  building exists the moment they click it. There is no construction time and
  no construction state.
- **Buildings are permanent** once built.
- **A new game starts with no huts.** The City Center houses the starting
  5 people; every hut is built by the player and houses 2. Urban Rowhomes renames it
  Rowhome, raises that to 3 and adds 5 clay to a hut's base cost, before scaling. See
  `game_design/population.md`.

## Building Catalog

See src/data/buildings.ts

### Categories

| Category | Buildings |
|----------|----------|
| Residential Block | Hut, Insula, Shaman Hut |
| Rural Countryside | Lumberjack Post, Farm, Shed, Grain Silo, Oil Tank |
| Mines | Copper Mine, Tin Mine, Iron Mine, Coal Mine, Zinc Mine, Steam Drill Derrick |
| Quarries | Quarry, Limestone Quarry, Sand Quarry |
| Metalworks | Copper Kiln, Bronzesmith, Iron Smelter, Steel Furnace, Blacksmith, Steelsmith |
| Steamworks Quarter | Brass Foundry, Steam Works, Steam Engine House |
| Kilns & Masonry | Concrete Mixer, Glassworks |
| Crafts | Pottery Studio, Paper Mill, School Supply Depot |
| Mystic Circle | Compactor Hut, Scrying Pavilion, Infusion Chamber, Steel Infusion Hall, Infusion Lattice, Crystallization Hall |
| Research District | Estate, Library, Academia, Scriptorium, Observatory, Research Club, Research Lab |
| Cultural District | Theatre, Drama Guild, Salon, Painter Studio, Sculpture Studio |
| Commercial Core | Market, Caravanserai |
| Storage | Shed, Grain Silo |

## Shaman Hut

A Residential Block building behind the Shamanist Aether Rituals tech (see
`game_design/mana.md`). It costs 10 wood, adds 1 housing and one shaman job
slot, and only one may stand: the cap is `maxBuildings: 1`, the same cap
mechanism the shed uses. Shamanist Rituals raises it to 2 and the second
Shamanist Rituals to 3 (`maxBuildingUpgrades`). Its tooltip names the district the shamans boost.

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
storing wood, stone and clay. Three reinforcement techs expand it:

| Tech | Period | Prereq | Research Cost | New Storage per Shed | New Build Cost |
|------|--------|--------|---------------|----------------------|----------------|
| Bronze Reinforcement | Bronze | Bronze Alloy | 300 | +150 wood, +150 stone, +100 clay, +100 copper, +100 tin, +100 paper, +50 bronze | +15 bronze |
| Iron Reinforcement | Iron | Iron Smelting | 1100 | +150 wood, +150 stone, +100 clay, +100 copper, +100 tin, +100 paper, +50 bronze, +100 iron ore, +50 iron | +15 iron |
| Reinforced Concrete Shed | Classical | Iron Reinforcement, Urbanism | 3000 | +50 each existing resource, +100 concrete, +20 glass | +15 concrete |
| Infused Warehouses | Fusion Age | Steel Infuser | 40000 research + 150 infused steel | +50 of each metal, wood, stone, clay, paper, concrete; +30 glass; +100 each coal, zinc, lime, sand; +50 steel, brass, steam parts; +10 infused steel | none |

The display name progresses: **Shed** → **Bronze Shed** → **Iron Shed** →
**Reinforced Shed**, reflecting the highest tier whose tech is researched.
Infused Warehouses ends the line: the building is a **Warehouse**. The
infused-steel storage numbers and the Infused Warehouses research cost are
placeholders.

The Shed and the Shaman Hut have tech-raised copy caps. Only 10 may stand before
any reinforcement tech; Bronze Reinforcement raises the cap to 15, Iron
Reinforcement to 20, and Reinforced Concrete Shed to 25. The cap is a
hard limit, not a cost gate: the build button is disabled at the limit
and re-enables the instant a reinforcement tech lands.

The ceramist's +5% spacing multiplier applies to the full reinforced
bonus, not just the base.

## The Glass / Observatory chain (Classical Age)

Three Classical-era buildings form the chain that ends in the time travel
gate. Each is gated by a Classical tech (see `game_design/technology.md`).

| Building | Category | Cost | Requires tech | Job slot |
|----------|----------|------|---------------|----------|
| Sand Quarry | Quarries | 120 wood, 100 stone | Glassblowing | sand_miner (1) |
| Glassworks | Kilns & Masonry | 40 wood, 150 stone, 10 concrete, 30 iron | Glassblowing | glassblower (1) |
| Observatory | Research District | 150 stone, 40 iron, 30 concrete, 40 glass, 3 manuscript, 5 discourse | Astronomy | astronomer (1) |

- **Sand Quarry** mirrors the Limestone Quarry: a Quarries building for
  a bulk raw material (sand, baseFactor 1.75).
- **Glassworks** mirrors the Concrete Mixer: a converter that consumes
  sand (0.45/tick per worker) to produce glass (0.15/tick), a high-value
  manufactured material (baseFactor 10.5).
- **Observatory** is the classical capstone — the era's terminal landmark.
  It grants `+500` research storage. Building the first one pushes a
  one-time story entry. It is a prerequisite of the Monuments research chain
  (via Astronomy); the time travel needs a finished monument (see
  `game_design/monuments.md`). It is not a gate for village 2's discovery.

The Observatory's astronomer job has no gate beyond the Observatory's capacity
slot: the Observatory can be built as soon as Astronomy is researched, and the
astronomer can be staffed at once.
See `game_design/jobs.md`.

## The Steel chain (Steel Age)

Two buildings arrive with Steel Production and its tool techs (see
`game_design/technology.md`). Both are built from concrete and iron
ingots alone, sized against the ~2.1k storage and ~5/s production of each
that a late save holds; raw materials are no longer part of the bill.

| Building | Category | Cost | Requires tech | Job slot |
|----------|----------|------|---------------|----------|
| Steel Furnace | Metalworks | 550 concrete, 600 iron | Steel Production | steelworker (1) |
| Steelsmith | Metalworks | 600 concrete, 650 iron | any steel tool tech | steelsmith (1) |

- **Steel Furnace** starts from the Bessemer Converter, the first process
  that made steel at scale. It stores no steel; the City Center holds it. Copies escalate at the default 1.35x.
- **Steelsmith** is the third tool forge, with the smiths' `scaleFactor`
  of 3.75.
- Both sit behind the first finished monument: Steel Production needs the
  Inspiring Faith skill, and every other steel tech has it as a prereq.

## Belle Époque steam buildings

| Building | Category | Cost | Requires tech | Job slot |
|----------|----------|------|---------------|----------|
| Zinc Mine | Mines | 200 wood, 180 stone, 60 iron | Zinc Supply | zinc_miner (1) |
| Brass Foundry | Steamworks Quarter | 350 concrete, 300 iron | Zinc Supply | brass_caster (1) |
| Steam Works | Steamworks Quarter | 650 concrete, 500 iron, 25 brass | Steam Parts | steam_fitter (1) |
| Steam Engine House | Steamworks Quarter | 800 concrete, 600 iron, 40 brass | Steam Engine | steam_engineer (1) |

| Steam Drill Derrick | Mines | 650 concrete, 150 steel, 25 steam parts | Drill for Oil | oil_driller (1) |
| Infusion Chamber | Mystic Circle | 500 concrete, 100 steel, 100 glass (placeholder) | Aether Infusion | infuser (1) |
| Crystallization Hall | Mystic Circle | 300 concrete, 80 brass, 150 glass (placeholder) | Aether Crystallization | crystallizer (2), no housing |
| Steel Infusion Hall | Mystic Circle | 500 concrete, 100 steel, 100 glass (placeholder) | Steel Infuser | steel_infuser (1), no housing; count limited by the levels of Steel Infuser |
| Infusion Lattice | Mystic Circle | 400 concrete, 10 infused steel, 100 glass (placeholder) | Influenced Infusions | lattice_tuner (1), no housing; count limited by the levels of Influenced Infusions |
| Oil Tank | Rural Countryside | 100 concrete, 4 infused steel (placeholder) | Secure Energy Storage | none; +100 infused oil storage per copy, no copy limit |

- The Oil Tank is sized so ten tanks add 1000 infused oil on top of the City
  Center's 20, at the default 1.35x escalation (ten tanks cost about 220
  infused steel and 5,500 concrete in all).

- The three steam buildings form their own district, the Steamworks Quarter, so
  the shaman's aether boost never lands on them and the metals together.
- **Steam Engine House** carries the smiths' `scaleFactor` of 3.75: a second
  engine house is a deliberate, expensive choice. The other three escalate at
  the default 1.35x.

## Victorian Age buildings

| Building | Cost | Requires tech | Job slot | Per copy |
|----------|------|---------------|----------|----------|
| Salon | 300 wood, 300 stone, 200 clay, 30 glass, 50 plays | Salon | salon_host (1) | +20 coffee, +50 discourse storage |
| Painter Studio | 400 wood, 250 stone, 20 glass, 150 paper | Painting | artist (1) | +5 painting, +12 plays storage, 1 housing |
| Sculpture Studio | 250 wood, 500 stone, 250 clay, 40 concrete | Sculpture | sculptor (1) | +5 sculpture, +12 plays storage, 1 housing |
| Artisan Workshop | 500 wood, 350 stone, 40 glass, 120 bronze, 5 brass | Artisans | artisan (1) | +5 curios, +12 plays, +5 brass storage, 1 housing |
| Research Club | 400 wood, 500 stone, 40 glass, 300 paper, 10 manuscript | Learned Society | researcher (1) | +500 research, +25 discourse storage |
| Research Lab | 20 steel, 60 glass, 150 concrete, 2500 research | Research Lab | research_assistant (1) | +1000 research storage |

A building may be limited by another building's count
(`maxBuildingsFromBuilding`): there can never be more Research Labs than
Academias.

The Salon of the Theatre tech gives every Theatre a second playwright slot.

## Belle Époque buildings

| Building | Category | Cost | Requires tech | Job slot | Per copy |
|----------|----------|------|---------------|----------|----------|
| School Supply Depot | Crafts | 300 concrete, 200 glass | School Supply Network | supply_administrator (1) | +1 paper_maker slot |

- **School Supply Depot** keeps the schools supplied. It carries the smiths'
  `scaleFactor` of 3.75, since its boost sits on a single worker. Its extra
  paper maker slot is added on top: the Paper Mill remains the paper maker's
  home building.
- **Explorer's Guild** houses 1 more person per copy once Professional
  Explorers is researched.
