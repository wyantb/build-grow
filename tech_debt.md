# Tech Debt


stat rolls include the original population of 5, not just net change in lives over RB


Known issues and planned work that is deliberately not done yet.

## Saves need a browser with the Compression Streams API

**Status:** Open, accepted for now.

**Where:** `src/systems/compression.ts`, called from `src/systems/saveSystem.ts`.

**The problem.** Saves are gzipped with the browser's Compression Streams API.
Safari only shipped `CompressionStream` in 17.4, so an older Safari cannot
save or load at all. The game reports this with a "no-compression" message
rather than failing quietly, and it keeps playing; the player just cannot
persist their progress.

**The fix.** Fall back to storing the plain JSON when the browser has no
Compression Streams API. The save format does not change: the `BG1:` prefix
names the encoding, so a second prefix could mark an uncompressed save. The
cost is a larger localStorage footprint, which is the reason compression was
chosen in the first place.

**Why it is not done now.** The game targets Chrome, Edge and Firefox. The
message tells anyone on an old Safari exactly what is wrong, and the export
and import buttons still work in a browser that has the API.

**Related.** If the state ever grows past the localStorage quota, the storage
backend should move to IndexedDB, which is asynchronous and has far more room.
The save format does not need to change for that: only the transport does.

## The rebirth rolls use Math.random

**Status:** Open, accepted for now.

**Where:** `src/systems/rebirth.ts`, called from `src/systems/gameEngine.ts`.

**The problem.** A rebirth rolls for better genes with `Math.random`, so the
rolls cannot be reproduced. A player who has a bad rebirth has no way to
replay it, and the game cannot tell a player what they were dealt. The
game already takes a random function through the engine's constructor, so
the roll is testable, but the source is still `Math.random` in the browser.

**The fix.** Replace `Math.random` with a seeded Mersenne Twister. The
generator would be seeded from a seed that is saved with the world, so the
same seed produces the same rebirth. A seed would also let the game show a
player the roll before they confirm it, and let a developer reproduce a
reported outcome exactly.

**Why it is not done now.** The mechanic is new and will change anyway, and
`Math.random` is good enough for a roll the player cannot see the inside of.
The engine's random function is already injectable, so swapping the source
later touches one place.

**Related.** The same generator would serve any future mechanic that needs
reproducible randomness.

## baseFactor is not yet a unified value-of-production concept

**The problem.** `baseFactor` is documented as a resource's gold-per-unit
market price (`game_design/market.md`), but it is also the conversion rate
between some flow resources and the abstract resources they feed. The
playwright's cultural-influence co-product uses `plays.baseFactor`, and the
dramaturge's cultural-influence output is hand-set to `1.5 × (consumed
plays × plays.baseFactor + consumed manuscripts × manuscript.baseFactor)`,
mirroring the market's 50% buy markup. These are the only two places the
convention is applied, and both are hardcoded in the job catalog rather
than derived from a single rule.

**The fix.** Make `baseFactor` the single source for "value of production":
every job's output of an abstract resource should be derived from the
baseFactors of its consumed inputs (and its own co-products), and the
market buy/sale prices should read the same field. A job that produces an
abstract resource would then need no hand-set rate; the engine (or a
catalog helper) would compute it from the consumption rates and the
baseFactor table. The market's 1.5× buy / 0.75× sale spread becomes the
one markup applied everywhere a flow becomes a stock or a stock becomes
gold.

**Why it is not done now.** Only two jobs produce an abstract resource, so
the hand-set rates are tractable and the gain from a helper is small.
Formalizing the rule before a third abstract producer exists risks
designing the abstraction against too few examples. The dramaturge's rate
is intentionally not asserted by a test until the rule is unified.

**Related.** The dramaturge's `production.cultural_influence` is the
hand-set instance of this convention; a literal invariant test for it is
deferred until the unification lands.

## Village influence multipliers need a reachability model before tuning

**Status:** Open, deferred to playtesting.

**Where:** `game_design/rebirth.md` (What this is not yet).

**The problem.** The village friendly-thresholds cascade 100×, 25×, 25×,
25× (≈1.56M× by v5), while both World Influence multipliers are
logarithmic in prior-birth influence:

- `productionBoost = clamp≥1(log10(WI(1))) × clamp≥1(log10(WI(2)))`
- `accrualMultiplier = clamp≥1(log5(WI(1))) × clamp≥1(log10(WI(2)))`

A product of two logs grows faster than a single log, but still
sub-linearly in WI. The question is whether a typical run generates
enough World Influence that the accrual multiplier lets a player reach the
25×-the-prior village threshold in a fun number of rebirths (3–10?), or
whether the curve flattens and stalls at v3/v4/v5.

**The fix.** Before committing the exact village multiples, model the
expected WI-per-rebirth for a canonical run (the pacing sim's policy is a
starting point) and check the reachability curve. If the math stalls, the
fix is either steeper accrual (a power, not a log) or shallower village
multiples — a design call, not an implementation detail. The exact
v1-equivalent threshold for v2 (and the 100× multiple) is left TBD until
this model exists.

**Why it is not done now.** The prestige loop does not exist yet, so
there is nothing to measure. The plan records the formulas and the
cascade shape; the numbers are tuned once the systems are in place and a
real run can be played.
