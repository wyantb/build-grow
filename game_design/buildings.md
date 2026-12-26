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
- **Buildings have escalating costs.** Each additional building of the same type costs more by a default factor (`COST_SCALE_FACTOR`). A building may override the rate with `scaleFactor`: the smith forges (Bronzesmith, Blacksmith, Steelsmith), the School Supply Depot and the Steam Engine House declare a steep one as a design criterion, to limit how practical it is to boost and to make them obviously productive jobs to staff.
- **Buildings are built instantly.** If the player can pay the cost, the
  building exists the moment they click it. There is no construction time and
  no construction state.
- **Buildings are permanent** once built.
- **A new game starts with no huts.** The City Center houses the starting people; every hut is built by the player. Urban Rowhomes renames it Rowhome, raises its housing and adds clay to a hut's base cost, before scaling. See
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
`game_design/mana.md`). It adds housing and one shaman job slot, and its copies are capped by `maxBuildings`, the same cap mechanism the shed uses. The Shamanist Rituals techs raise the cap (`maxBuildingUpgrades`). Its tooltip names the district the shamans boost.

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

| Tech | Period | Prereq | Effect |
|------|--------|--------|--------|
| Bronze Reinforcement | Bronze | Bronze Alloy | Extra storage of the starting resources plus copper, tin, paper and bronze; adds bronze to the build cost |
| Iron Reinforcement | Iron | Iron Smelting | The bronze tier again plus iron ore and iron; adds iron to the build cost |
| Reinforced Concrete Shed | Classical | Iron Reinforcement, Urbanism | A little of every existing resource plus concrete and glass; adds concrete to the build cost |
| Infused Warehouses | Fusion Age | Steel Infuser | Research plus infused steel; storage for every metal and bulk material and infused steel; no added build cost |

Amounts live in `storageBonusUpgrades` / `costUpgrades` on the shed def
(`src/data/buildings.ts`) and in the tech defs.

The display name progresses: **Shed** → **Bronze Shed** → **Iron Shed** →
**Reinforced Shed**, reflecting the highest tier whose tech is researched.
Infused Warehouses ends the line: the building is a **Warehouse**. The Infused Warehouses numbers are placeholders.

The Shed and the Shaman Hut have tech-raised copy caps. A base cap applies before any reinforcement tech, and each reinforcement tech raises it (`maxBuildingUpgrades`). The cap is a
hard limit, not a cost gate: the build button is disabled at the limit
and re-enables the instant a reinforcement tech lands.

The ceramist's spacing multiplier applies to the full reinforced
bonus, not just the base.

## The Glass / Observatory chain (Classical Age)

Three Classical-era buildings form the chain that ends in the time travel
gate. Each is gated by a Classical tech (see `game_design/technology.md`).

| Building | Category | Requires tech | Job slot |
|----------|----------|---------------|----------|
| Sand Quarry | Quarries | Glassblowing | sand_miner |
| Glassworks | Kilns & Masonry | Glassblowing | glassblower |
| Observatory | Research District | Astronomy | astronomer |

Costs live in `src/data/buildings.ts`.

- **Sand Quarry** mirrors the Limestone Quarry: a Quarries building for
  a bulk raw material (sand).
- **Glassworks** mirrors the Concrete Mixer: a converter that consumes sand to produce glass, a high-value manufactured material (rates are on the job def).
- **Observatory** is the classical capstone — the era's terminal landmark.
  It grants research storage. Building the first one pushes a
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
ingots alone, sized against the storage and production of each that a late save holds; raw materials are not part of the bill.

| Building | Category | Requires tech | Job slot |
|----------|----------|---------------|----------|
| Steel Furnace | Metalworks | Steel Production | steelworker |
| Steelsmith | Metalworks | any steel tool tech | steelsmith |

- **Steel Furnace** starts from the Bessemer Converter, the first process
  that made steel at scale. It stores no steel; the City Center holds it. Copies escalate at the default factor.
- **Steelsmith** is the third tool forge, with the smiths' steep `scaleFactor`.
- Both sit behind the first finished monument: Steel Production needs the
  Inspiring Faith skill, and every other steel tech has it as a prereq.

## Belle Époque steam buildings

| Building | Category | Requires tech | Job slot / effect |
|----------|----------|---------------|-------------------|
| Zinc Mine | Mines | Zinc Supply | zinc_miner |
| Brass Foundry | Steamworks Quarter | Zinc Supply | brass_caster |
| Steam Works | Steamworks Quarter | Steam Parts | steam_fitter |
| Steam Engine House | Steamworks Quarter | Steam Engine | steam_engineer |
| Steam Drill Derrick | Mines | Drill for Oil | oil_driller |
| Infusion Chamber | Mystic Circle | Aether Infusion | infuser |
| Crystallization Hall | Mystic Circle | Aether Crystallization | crystallizer slots, no housing |
| Steel Infusion Hall | Mystic Circle | Steel Infuser | steel_infuser, no housing; count limited by the levels of Steel Infuser |
| Infusion Lattice | Mystic Circle | Influenced Infusions | lattice_tuner, no housing; count limited by the levels of Influenced Infusions |
| Oil Tank | Rural Countryside | Secure Energy Storage | no job; adds infused oil storage per copy, no copy limit |

Costs live in `src/data/buildings.ts`; the Mystic Circle costs are placeholders.

- The Oil Tank's storage and cost are sized so a run of tanks adds a large
  block of infused oil storage on top of the City Center's, at the default
  escalation.
- The three steam buildings form their own district, the Steamworks Quarter, so
  the shaman's aether boost never lands on them and the metals together.
- **Steam Engine House** carries the smiths' steep `scaleFactor`: a second
  engine house is a deliberate, expensive choice. The other steam buildings escalate at the default factor.

## Victorian Age buildings

| Building | Requires tech | Job slot | Per copy |
|----------|---------------|----------|----------|
| Salon | Salon | salon_host | coffee and discourse storage |
| Painter Studio | Painting | artist | painting and plays storage, housing |
| Sculpture Studio | Sculpture | sculptor | sculpture and plays storage, housing |
| Artisan Workshop | Artisans | artisan | curios, plays and brass storage, housing |
| Research Club | Learned Society | researcher | research and discourse storage |
| Research Lab | Research Lab | research_assistant | research storage |

A building may be limited by another building's count
(`maxBuildingsFromBuilding`): there can never be more Research Labs than
Academias.

The Salon of the Theatre tech gives every Theatre a second playwright slot.

## Belle Époque buildings

| Building | Category | Requires tech | Job slot | Per copy |
|----------|----------|---------------|----------|----------|
| School Supply Depot | Crafts | School Supply Network | supply_administrator | an extra paper_maker slot |

- **School Supply Depot** keeps the schools supplied. It carries the smiths'
  steep `scaleFactor`, since its boost sits on a single worker. Its extra
  paper maker slot is added on top: the Paper Mill remains the paper maker's
  home building.
- **Explorer's Guild** houses one more person per copy once Professional
  Explorers is researched.

## Building queue

The **Building Queue** Faith buy grants the hidden `building_queue` skill,
which opens an ordered queue of buildings built automatically as their costs
are met.

- A building that cannot be built right now (unaffordable) is added to the
  queue by clicking it; a building that can be built is built by the click, as
  without the skill. The same building may be queued any number of times. The
  queue holds at most `BUILDING_QUEUE_CAP` entries, repeats counted. A
  building with no copy left to build (a copy cap, a village gate) cannot be
  queued, and a queued entry that loses its last copy is dropped.
- A queued copy is priced as the copy it will be: after the copies built and
  the copies of the same building queued ahead of it.
- By default only the front entry is built, once its costs are met. The
  Settings option **Build in any order** (kept in the settings bundle as
  `settings.buildingQueueAnyOrder`) builds any queued entry that is affordable.
- The queue shows as a top-level **Queue** tab while it holds entries, and as a
  **Building Queue** list under the Buildings list on a resource tab. Each
  entry shows its place; clicking one takes it off. An entry whose cost a
  storage cap cannot hold has a red border (`isQueuedBuildingOverCapState`).
- The buy turns on the accessibility setting `settings.shortTabLabels`, which
  shortens the Buildings tab to Build, the Research tab to Res and the City Center tab to CC. The
  setting `settings.resourceTabIcons` (on by default) shows the resource's
  icon on the resource tab in place of its name. Both live in Settings →
  Accessibility.
- The queue is per-world: it empties on time travel and is saved with the
  world. The order setting carries across time travel.
