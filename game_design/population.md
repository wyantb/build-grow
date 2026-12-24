# Population

Population is the number of people in the world. The City Center and huts
house them, and they grow when there is room for another one.

## Core Rules

- **A new game starts with maxed capacity.** The City Center houses the starting people, and there are no starting huts. More pop housing will
  need to be built for new pops to be born, to populate new jobs.
- **Each hut houses a fixed number of people** (its housing on the building def). The City Center's housing comes on top of the huts. With Urban Rowhomes researched, a hut is called a Rowhome and houses more.
- **Every hut counts.** A building is finished the moment it is paid for, so
  a new hut adds its capacity straight away.
- **The population never exceeds the capacity.** A birth needs somewhere to
  live. When the huts are full, the world stops rolling for births entirely.
- **No food, no births.** While the food stock is at or below zero the roll is skipped, so
  growth stalls until the stock recovers. Time travel is locked while food is at or below zero.
- **The world rolls for a birth every growth interval** (`GROWTH_INTERVAL_TICKS`; Medicine shortens it).
  Each roll either produces one person or produces nothing.
- **A new person joins the default job**, which is where the unassigned
  people live.

## The Growth Rate

The chance of a birth rises with the size of the population, in steps:

```
p(n) = MIN_BIRTH_CHANCE + BIRTH_CHANCE_BONUS × floor(n / POPULATION_PER_BONUS)
```

with these constants (all in `src/systems/population.ts`):

| Constant | Meaning |
| --- | --- |
| `MIN_BIRTH_CHANCE` | The lowest chance of a birth per roll. |
| `POPULATION_PER_BONUS` | How many people share one step of the rate. |
| `BIRTH_CHANCE_BONUS` | What one step of the rate adds. |
| `MAX_BIRTH_CHANCE` | The highest chance of a birth per roll. |
| `GROWTH_INTERVAL_SECONDS` | How long one roll interval lasts. |

The rate is flat at the minimum until the population reaches one step, then it
rises by one bonus per step.

### Why stepped

The curve has three properties that matter for the game:

1. **It starts where the design wants it.** At the starting population the
   chance is the minimum, which sets a slow, readable early pace.
2. **It rewards a bigger civilization.** A larger population grows faster,
   so the player is rewarded for building housing early.
3. **It flattens out.** Every step adds the same bonus, so doubling the
   population never doubles the birth rate. The growth is proportional, not
   exponential, so the player cannot ride a runaway curve, and the capacity
   of the huts stays the thing that limits the world.

The rate does not move at all inside a step, which keeps the early game
readable: the first step's worth of people all grow at the same minimum rate,
so the player gets a steady, predictable pace before the bonuses start arriving.

### When the rate caps

The rate reaches `MAX_BIRTH_CHANCE` after
`(MAX_BIRTH_CHANCE - MIN_BIRTH_CHANCE) / BIRTH_CHANCE_BONUS` steps, so at a
population of that many steps times `POPULATION_PER_BONUS`. From that point on
the population grows by one person per roll interval, which is the fastest the
world can go.

### The mean time to the next birth

The wait between births follows a geometric distribution, so the mean wait
is one over the chance:

```
T(n) = GROWTH_INTERVAL_SECONDS / p(n)
```

The mean wait is a little pessimistic, because each new person can push the
population over a step boundary and raise the chance for the next one.

## Implementation

- `src/systems/population.ts` holds the constants and the math. The engine
  calls `getBirthChance()` and `getPopulationCapacity()`; nothing else
  computes them.
- `GameEngine.processPopulationGrowth()` runs the roll. It checks the tick
  is a multiple of `GROWTH_INTERVAL_TICKS`, checks the population is below
  the capacity, and then rolls.
- The engine takes its random source as a constructor argument, so a test
  can make every roll succeed or fail. Without one, the roll and the
  newborn's species draw from the world's `rebirthSpeciesSeed` (see
  `rebirth.md`, "The seeds").
- The newborn's species is a random draw weighted by the loop's starting mix
  (each species' `startingCount`), not by the current population, so a
  species that misses the first few births does not keep getting rarer. A
  species that started with no one is never drawn; a world with no starting
  counts draws by the current counts. Species only enter the roster at time
  travel, so none joins mid-loop with a zero weight.
- With the Birth Policy: Preserved faith buy, the newborn's species is not
  drawn at all: it goes to the species furthest below its starting share
  (see `rebirth.md`, Faith buys). The birth roll itself is unchanged.
- **Every finished monument copy houses `MONUMENT_HOUSING` people**,
  whichever monument it is. Each monument type with a finished copy is a row
  in the housing breakdown.
- The capacity is derived from the building counts, so it is not saved. A
  save holds the population and the huts, and the capacity follows from
  them plus the City Center's housing.
