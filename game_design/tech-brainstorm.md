# Tech / Job / Building Brainstorm

Status: brainstorm, not a decided design. Nothing here is in the catalogs.
Tiers are rough research-cost guesses; all numbers are placeholders.

## Goal

After steel, physical production stops being where new buildings and jobs
come from. New job sinks come from science, culture and housing. The gap to
fill is the stretch between today's top tech (about 4.5k) and the steel
research line (about 9.5k). New ideas favor jobs and housing over new
physical resources, and avoid niche product chains.

## Surviving ideas (ranked)

| # | Idea | Tier | Building / job | Feeds |
|---|------|------|----------------|-------|
| 1 | Mathematics | ~1.5-2k | Counting House or school; Mathematician (consumes paper) | research; prereq for later science |
| 2 | Printing Press | ~6k | Printer turns paper + discourse into more manuscripts | boosts Scribes and Librarians; gate for Learned Society |
| 3 | University | ~5k | In-place Academia upgrade; Scholar (consumes discourse) | research, research cap |
| 4 | Learned Society (no "Royal") | ~7.5k | Fellow job; needs Printing + Philosophy; high `scaleFactor` | scientific influence, research per worker |
| 5 | Research guilds | ~8k | 2-3 guilds, each boosting a family of research or jobs per worker (like smiths boost tools) | research; many science jobs, no new materials |
| 6 | Medicine | ~3-4k | Apothecary / Infirmary; Physician | birth chance (population) |
| 7 | Sanitation | ~5-6k | Bathhouse, Aqueduct, Sewers | housing capacity multiplier |
| 8 | Cartography | ~3k | Cartographer turns geo_knowledge into scientific influence | gives geo_knowledge a lasting sink |

Suggested starting chain: Mathematics, Printing, University, Learned Society.
It carries the 4.5k-9.5k stretch and gates the guilds.

### Housing (density, not new products)

- In-place Hut upgrades (Cottage, then Townhouse) using the Shed-style
  tech upgrade pattern (`storageBonusUpgrades` / `costUpgrades`).
- Terrace or Tenement (~8k), about 12 housing, built from steel and concrete.
- Collegium (~6k), about 8 housing plus research cap, gated on University.
- Sanitation as a multiplier (above).

## Maybe / middle ground

- **Newspapers (not yet).** Interesting as the first intentional
  information-distribution mechanism: a Gazette with a Journalist that
  spreads discourse or knowledge rather than producing a new product.
  Needs Printing first, and a design for what "distribution" does (for
  example, speeding discourse into Scriptorium/Society, or villages turning
  friendly sooner). Revisit once Printing exists.
- **Archive (~4k).** Archivist consumes manuscripts for research cap and
  scientific influence. Gives manuscripts a second sink beyond the
  Dramaturge.
- **Storyteller's Circle (~400).** Bard produces discourse plus a little
  cultural influence. Cheap early discourse source. Risk: overlaps the
  early Theatre.
- **Coffeehouse / Salon (~6k).** Host produces discourse in volume.
  Reasonable if discourse supply needs a second source; otherwise skip.
- **Optics (~4.5k).** Lens Grinder using glass, as an Observatory upgrade.
  Uses an existing chain only.
- **Botanical Garden (~8k).** Botanist consumes food for scientific
  influence. Only if science needs another job sink.
- **Alchemy then Chemistry (~7-8.5k).** Skip until a later chapter; the
  Chemist is the first job that would benefit from steel.

## Rejected, and why

- **Opera House, novels, Museum, Crystal Palace/Exhibition:** pure-culture
  duplicates of the Theatre, or they need niche products (statues,
  chandeliers). The game at most assumes such things exist indirectly.
- **Sculptor / statues:** introduces a new product chain for one consumer.
- **Music / Odeon:** another cultural-influence building beside the Theatre
  with no new job role.
- **Law courts:** touches the excluded civics/government scope.
