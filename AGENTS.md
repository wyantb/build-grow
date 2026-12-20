# Project Conventions

The game is **Aether Rising Idle**. The repo, package
and deploy paths keep the `build-grow` name. Player-facing text says "Aether"
for the world's latent magic; internal ids, save keys and file names keep the
older "mana" spelling (`mana_instinct`, `worldMana`, `src/data/mana.ts`, and so
on), so saves stay compatible. Player-facing text is "Time Travel" and "Loop"
in the same way: code keeps "rebirth".

## Game Design Docs

Core game rules live in `game_design/`. Always consult the relevant document
before modifying the systems it describes:

| Area | Doc | What it covers |
|------|-----|----------------|
| Buildings | `game_design/buildings.md` | Building catalog, costs, job slots, scaling |
| City Center | `game_design/city-center.md` | Starting provisions, housing, storage, research caps |
| Jobs | `game_design/jobs.md` | Job types, production rates, capacity, defaults |
| Market | `game_design/market.md` | Tick-based orders, merchant trade capacity, prices, rates |
| Population | `game_design/population.md` | Housing capacity, the birth roll, the growth curve |
| Monuments | `game_design/monuments.md` | Monuments built 1% at a time in the City Center, the cost curve, the influence sink, Faith Power milestones, skills, the WI boost lock |
| Compaction | `game_design/compaction.md` | The compactor hut and job, the Faith Efficiency stat, the influence compaction project in the City Center, its draw from the largest influence, the per-loop charges it banks at time travel |
| Time Travel | `game_design/rebirth.md` | Player-facing terms are "Time Travel" (the act and tab) and "Loop" (one run); code, saves and the file name keep "rebirth". The time travel gate (a finished monument, Spring day 14), the time travel view, the gene roll, the prestige ledger, Faith Power, World Influence |
| Aether | `game_design/mana.md` | The world aether pool, pulses and decay, shamans, the Faith/tech/building unlock chain, the district boost and how its district is chosen |
| Resources | `game_design/resources.md` | Capped resources, job-based production, species consumption, resource lifetimes across loops, sand/glass/World Influence |
| Technology | `game_design/technology.md` | Per-person research generation, research storage, period tags (incl. Classical/Steel), the Glass/Observatory chain |
| Challenges | `game_design/challenges.md` | Challenge ideas (not built): type, restrictions, goal, limit, reward; the village/monument tech gates |

The docs describe mechanics and formulas and name the def, prop or constant
that holds a value (`COST_SCALE_FACTOR`, `MONUMENT_STEPS`); they do not
restate exact costs, rates, thresholds, multipliers or counts, which live in
`src/data` and the engine and are tuned often.

When implementing or refactoring features that touch buildings, jobs, markets etc read
the matching doc first and keep the implementation consistent with it. If the
doc and code drift, fix the doc or the code — but do not change both in
uncoordinated commits.

## UX Design Docs

UI/interaction specs live in `ux_design/`. Consult the relevant doc
before touching the area it describes:

| Area | Doc | What it covers |
|------|-----|----------------|
| General UI | `ux_design/general-ui.md` | Layout, color palette, tabs, buttons, tooltips, dialogs, Solid reactivity reminders |
| Particles | `ux_design/particles.md` | `@tsparticles/slim` tips: the Solid 2 `onSettled`-returns-cleanup trap, mount/unmount with `<Show>`, glow options, swirly `spin`, bleed-past-element CSS |

Keep new UI consistent with `general-ui.md`; reach for `particles.md`
when adding any `@tsparticles` effect. If a doc and the code drift, fix
the doc or the code — but not both in uncoordinated commits.

## UI Design Principles

- Keep UI compact with a minimal header (max 24px height).
- The header holds three columns: game name and theme toggle | season, day and
  the play/pause button | the game version.
- Resources always listed on the left column.
- Main section body uses tabbed navigation (Buildings, Jobs, Market, Settings).
- Mobile responsive design:
  - Wide screens: Left resources + tabbed main content
  - Narrow screens: Resources also becomes a tab
- No gradients — use flat colors without opacity.
- Minimalist approach with clear hierarchy; consistent spacing and alignment.
- Color palette:
  - Primary: Dark backgrounds (#1a1a1a)
  - Secondary: Medium grays (#333333)
  - Accent: Blue for interactive elements (#4d9de0)
  - Status colors: Green (positive), Red (negative), Yellow (warning)

## Development Workflow

Use sed, not str_replace, on this platform. str_replace often fails due to missing params.

### Working Style and Scope Discipline
- **Do only what was asked.** If the user requests a UI tweak, fix a bug, or add a
  specific feature, scope the change to exactly that. Do not add extra features,
  refactor unrelated code, or chase "nice to have" improvements in the same commit.
- **80/20 rule:** implement the obvious, direct solution to the stated problem.
  If you see an opportunity for a larger redesign, a speculative feature, or a
  refactoring that goes beyond the request, **mention it after pushing** as an
  optional next step — do not bake it into the PR.
- **Do not break existing working behavior to enable future plans.** If the current
  code handles a case correctly (even awkwardly), leave it alone unless the user's
  request directly touches that area.
- **Check what the engine already guarantees before adding state.** The species work
  needed to know how many people of a species the world held, and the roster now
  says so. Two real bugs surfaced from that: the pool of free workers was blind to
  species, so assigning an elf invented one. Reach for the engine's own invariant
  (`getWorking()`) rather than letting the caller invent a number.
- **Do not debate yourself on core game logic interpretation.** If you notice an
  ambiguity in the given spec, stop and ask the prompter for more examples to resolve
  the ambiguity. If you've looped with yourself 5 or 6 times on how a topic works,
  that's an additional sign to stop and ask the prompter.
- **Keep src/data files readable** Use tests and the type system to enforce invariants
  and cross-reference validity (e.g. jobs requiring a building to exist); e.g. a
  byTech entry that looks like `{ bronze_hoe: ['farmer'] }` maximizes human readability

### Wording
- Do not use "dear", "dearer" or "dearest" for cost or scarcity, in code, comments,
  player copy or docs. Write "expensive", "most expensive", "hardest to produce" or
  "hardest to find" instead.

### Multi-step Projects

If you generate a task list/md file, and you've worked out inconsistencies with the user,
you can keep pushing as you go after each step/task is completed, until the plan is
finished. Stop for ambiguity that must be resolved, not permission to push.

### Commands and Pre-Push Check (required)

| Command | Purpose |
| --- | --- |
| `npm run check` | `lint` + `typecheck` + `test` + `build`. **The full local gate — run this before pushing.** |
| `npm run lint` | ESLint: style + Solid reactivity rules. The required pre-push lint gate. |
| `npm run lint:fix` | Apply autofixable fixes (semicolons, whitespace, braces, quotes). |
| `npm run typecheck` | `tsc --noEmit`: type errors. |
| `npm run test` | `vitest run` (gated config): the engine test suite, excluding the pacing sim and the slow tests. |
| `npm run test:slow` | On demand only: the slow sim-style tests listed in `vitest.slow.ts` (`SLOW_TESTS`: aether uptime, steam engineer breakeven and sustainability). Never part of `npm run check`, a push or any routine check; run it when touching the systems those sims model. A test that takes several seconds joins `SLOW_TESTS`. |
| `npm run sync:story-debug` | Bring every `src/utils/debugStates/*.json` and root `*.json.gz` save in line with the game data: re-inject `story.ts` / `skills.ts` copy by matching story-log entry ids, add beats a world has earned (discovered or friendly villages) but never logged, and fill `prestige.faithSeenOptions` for a world past its first loop with the Faith screen options its prior-loop skills and purchases offered (options only the current loop unlocked stay unseen). Idempotent; prints what it changed. Run it after any story, skill, village-story or Faith screen option edit. |

Before pushing to `main`, the working tree must pass `npm run check`. Do not
push with a failing check; fix the cause instead.

Rules of the gate:
- Lint failures are never silenced with inline disables unless the rule is
  genuinely wrong for the code, and then the disable carries a short reason.
- `npm run lint:fix` is the first response to a lint failure. Only hand-fix what
  the autofixer cannot.
- Solid reactivity rules (`solid/reactivity`, `solid/removed-api`) catch real
  Solid 2 defects. Fix the code; do not turn the rule off.
- Do not commit generated output (`dist/`, `node_modules/`).

### Development Cycle
1. **Make the change**: Edit the source files the task touches, and add or
   update engine tests alongside the behavior you changed.
2. **Run the automated checks**: `npm run check` runs lint, typecheck, tests,
   and the build in one command (the slow tests and pacing sim are on demand only). This is the fast feedback loop, and it
   catches nearly everything.
3. **Commit**: source files only, not generated files.
4. **Offer followup ideas**, after pushing, of ideas that violated 80/20 rules
   from earlier, only as final output/text offered to the human reviewer. Ask
   if manual testing of the UI should be performed at all.

### Pacing sim model

The pacing simulator is a development tool, not a game system. It plays a
canonical, slightly-suboptimal player policy on a real `GameEngine` and
asserts that milestones land inside approved time **bands**. The point is to
catch a balance change that breaks the game's pace in regular play, when requested
by the dev. This section is how to use it; it deliberately carries no
captured timings, tech blocks, or game-specific numbers — those live on the
bands themselves in `pacingSim.ts`.

**Where it lives.** The policy, the simulator, the bands, and the milestone
tech lists are all in `src/systems/__tests__/pacingSim.ts`. The tests that
execute them are in `src/systems/__tests__/pacing.test.ts`.

**Running it.** The bands are a standalone suite, run on demand (not as part of push/'finish' checks):

```
npm run test:pacing
```

A milestone landing outside its band fails the test, which is the signal a
balance change shifted the game's pace. The pacing suite is **deliberately
not part of `npm run check`**: balance is in flux, and a band that has not
been re-measured yet must not block a correctness or feature change. Run
`test:pacing` by hand when you touch balance, and re-measure the bands (see
below) before expecting green.

**Why bands, not point values.** Births are Bernoulli rolls and the canonical
policy is one point in a wide space of player skill, so a milestone does not
land on a single number. The band is the deliverable: a min/max (in minutes at
1x speed) that the canonical policy's measured outcomes fit inside, padded to
absorb birth-roll variance and the player-skill spread. Each band carries a
`~p75` note — a vibe-level read of where the policy tends to land, not a
formal percentile — so a reader can tell at a glance whether a band is tight
around the typical outcome or padded wide for safety.

**Re-measuring the bands.** After a balance change that could shift pacing,
re-measure before re-tuning. The procedure:

1. Write a throwaway test (a `*.test.ts` file so vitest picks it up) that
   calls `simulate(isDone, maxTicks, scope, seed)` for each milestone across a
   spread of seeds (ten is enough), and writes the per-seed minutes to a file
   — vitest suppresses `console` output, so write with `fs.writeFileSync`.
2. Read the spread. The new band's `min`/`max` should pad the measured range;
   the `~p75` note should name the typical cluster.
3. Delete the throwaway test once the bands are set. It is a measurement
   scaffold, not a committed test.

Use a generous `maxTicks` during measurement so a milestone that genuinely
slipped is not masked by an artificial cap. Note the `scope`: milestones before
the iron age use `'firstRebirth'`; the iron suite uses `'ironAge'`, which lifts
the research ceiling and changes the policy's late-game staffing.

**Adding a milestone.** Three pieces:

1. A milestone predicate — a function `(engine) => boolean` that holds when
   the milestone is reached. For a tech-set milestone, export the tech ids as
   a `const` array (see `BRONZE_AGE_TECHS`, `IRON_AGE_TECHS`) and use
   `.every(isTechnologyResearched)`.
2. A `BANDS` entry: `{ min, max }` in minutes, with a comment carrying the
   `~p75` read and any fragility notes.
3. A test in `pacing.test.ts` that runs `simulate` with the band's `max` as the
   tick cap and asserts the result is non-null and inside `[min, max]`.

**Goals.** On top of the status-quo allocation (the job priority lists, build
order and market rule for the scope), the policy pursues an ordered list of
`GOALS` in `pacingSim.ts`. A goal has an `eligible` gate (composed from
`hasBuildings`, `hasTech`, `hasMonument`, `friendlyVillages`,
`villageDiscovered`, `tradePositionsAtLeast`, `allOf`, `not`), a `done` target,
`jobCaps` (a named job is staffed right after the food and raw-material basics
and ignores its step-aside rules), `buildCaps`, `tradeHold` (resources the
market never sells) and forced `trades`. `selectGoal` runs each policy step and
picks the first eligible, unfinished goal, keeping it for a short latch so a
flickering gate cannot thrash the staffing. Between goals the status quo plays.
Add a goal for a new milestone chain rather than raising a status-quo cap.
Goals compete for a small population: forcing too many jobs starves paper and
clay, so raise caps only for the jobs the goal's bill needs.

**Run artifacts.** Every `simulate` run writes one JSON file (named after
the running test, overwritten each run) to
`src/systems/__tests__/__test_data__/`, which is gitignored and never
committed. The file is a debug-state payload (the whole world, loadable like
`src/utils/debugStates/*.json`) plus a `pacingSim` key: the run's scope, seed,
finish time, the net per-second rate of every resource (influence included),
the stocks, workers and buildings, and a timeline of milestones (village
discoveries and friendships, monument copies, techs, goal changes). Open them
for debugging or curiosity. Writing is best-effort and no test reads them.

**The policy is canonical, not optimal.** `policyStep` encodes one plausible
player — build order, job priorities, reserves, market sells. It is tuned to
be not min-maxed, so the bands reflect a "real" first-loop pace. If a
balance change makes the policy unable to reach a milestone at all, that is a
real signal too: either the change broke a chain the policy depends on, or the
policy needs updating to match the new balance. Tune the policy when the goal
is to keep the milestone reachable; re-tune the band when the milestone is
reachable but lands at a new time.

## Nonfunctional Design Principles

- **Derive, don't hardcode, by default.** Use `Object.keys(RESOURCES)`, `CAPPED_RESOURCES`,
  `RESOURCE_DISPLAY_ORDER`, `BUILDING_TYPES`, `JOB_TYPES`, and other catalog-derived
  arrays instead of inline lists like `['wood', 'stone', 'food']` whenever possible. New resources
  (copper, tin, bronze, paper) have broken hardcoded paths before.
- **Initialize resource records from the catalog.** Never write
  `{ wood: 0, stone: 0, ... }` by hand. Use `EMPTY_RESOURCE_BASE` to zero-init a `Resource` object.
- **Loop over building cost keys.** When checking or deducting costs, iterate
  `Object.entries(buildingCost)` rather than a fixed set of four resources.
  Buildings like `library` (costs clay + paper) will otherwise silently skip unpaid resources.
- **Engine is the single source of business logic.** `gameEngine` owns the
  authoritative rules — `getPopulationCapacity`, `getMaxStorage`,
  `getStorageBreakdown`, `canRebirth`, `isTechnologyResearched`,
  `getMerchantCount`, `getCaravanseraiCount`, etc. Hooks and UI components should
  delegate to the engine, not reimplement the same logic from mirrored state.
- **Hook mirror, don't compute.** `useGameState` is a reactive mirror of engine
  state. If a method needs to compute something (rates, capacities, affordability
  checks), put it on the engine and delegate from the hook.

## Resource Rates

- **Rates are derived, never measured.** A resource's rate is the net
  per-tick change summed over staffed jobs (and market orders), multiplied by
  the tick frequency (5). Never compute a rate from a before/after snapshot of
  the resource amounts: that lags a tick behind, folds one-off events such as
  building costs into the rate, and drifts in floating point.
- **Market rates show what actually settles.** The engine plans the tick's
  trades from the current state and applies that same plan, so a buy that
  cannot be paid for never appears as realized flow. The gold figure in the
  market panel and the gold rate in the resources panel must agree.
- **The engine is the single source for rates.** `GameEngine.getTickRates()`
  and `getResourceRates()` are authoritative. The store mirrors them; it never
  recomputes them from mirrored state.

## Tool Boosts

- **Boosts stack in two layers.** Within one granter (e.g. the bronzesmith),
  the contributions of its workers and matching techs sum additively: two
  bronzesmiths at `perWorker` 0.25 give `1 + 2×0.25 = 1.50`. Across granters
  (e.g. bronzesmith + blacksmith), the per-granter factors **multiply**:
  one bronzesmith (1.25) and one blacksmith (1.35) give `1.25 × 1.35 =
  1.6875`, so iron tools compound on bronze tools rather than merely adding.
  This is `getJobToolBoost` in `gameEngine.ts`; it returns the final
  multiplier (base 1), not `1 + sum`.
- **A granter that cannot pay its consumption grants nothing.**
  `getActiveGranters` snapshots the jobs whose stock covers their full
  per-worker consumption this tick. A starved bronzesmith/blacksmith is
  simply absent from the map.
- **The smiths front-load their boost onto a single worker, and their cost
  reflects it.** A second bronzesmith/blacksmith adds nothing but upkeep, so
  both forges declare `scaleFactor: 3.75` — a second copy costs 3.75× the base
  (vs the 1.35× every other building uses), making a second forge a
  deliberate, expensive choice. `BuildingType.scaleFactor` is the per-building
  override; `getScaledCost(cost, count, factor)` defaults to
  `COST_SCALE_FACTOR` (1.35) when it is absent.
- **The explorer gate is a separate, global check.** Explorers need a
  staffed, affordable tool forge to work at all (see
  `explorationSystem.isExplorerGateOpen`); the tool boost is on top of that.
  Either forge qualifies: the bronzesmith (`brazier_tender`, gated by
  `bronze_machete`) or the blacksmith (gated by `iron_machete`). The engine
  records a tick-level `bronzeToolsMadeThisTick` / `ironToolsMadeThisTick`
  flag as each forge passes its affordability check, so the gate reflects
  whether tools were actually made this tick rather than a post-drain stock
  snapshot.
- **The cache-find chance scales like geo-knowledge.** The base
  `CACHE_CHANCE_PER_TICK` (exported from `explorationSystem.ts`) is
  multiplied by the explorer's stat factor and tool boost — the same two
  multipliers as its geo-knowledge production — and the product is what
  `rollCaches` rolls against. The engine computes the per-job effective
  chance in the resource-generation loop (`cacheChanceByJob`), passes it
  through `processExploration` → `rollCaches`, and exposes it read-only via
  `getCacheChancePerTick(jobId)` for the JobPanel tooltip (which shows it
  below a divider, with a gate-closed note when no forge made tools).

### Age-N tool-tech split

Each metal tier splits its "tools" into per-job techs that the matching
forge grants, with escalating research costs. Bronze set the pattern
(`bronze_hoe`→farmer, `bronze_axe`→lumberjack, `bronze_chisel`→quarrier,
`bronze_pick`→copper/tin miner, `bronze_machete`→explorer), granted by the
bronzesmith. Iron mirrors it (`iron_hoe`/`iron_axe`/`iron_chisel`/
`iron_pick`/`iron_machete`), granted by the blacksmith at `perWorker`
0.35. `iron_pick` also covers `iron_miner` (the iron-age miner).

Beyond re-offering the previous tier's boosts, each tool tier also
introduces boosts for jobs from two eras back: iron adds `iron_kiln`
(boosts ceramist) and `iron_press` (boosts paper_maker), both granted by
the blacksmith. When a later metal tier lands, extend the same split and
add its own "two eras back" boost techs.
- **New high-value, tech-gated resources break naive market surplus checks.**
  A resource whose cap is 0 (tech not researched) satisfies `have >= cap*0.8`
  trivially (`0 >= 0`). The pacing sim's `marketStep` skips `cap <= 0`
  resources, or it pins the sell allocation on an unsellable resource and
  banks no gold. Any new market-derivable resource with a high sell price
  and a tech gate hits this.

## Persistence / Saves

The game autosaves to local storage every 60 seconds, and also when the tab is
hidden or closed. Settings → Data holds the manual controls.

- **The save holds gameplay state only.** Job rates, building costs and most
  other values that comes from `src/data/` are left out, so a balance change
  applies to an old save instead of being frozen inside it. The catalog is
  read back in on load; a job or building the catalog no longer knows about is
  skipped with a warning.
- **The encoding is gzip + base64.** `CompressionStream` and
  `DecompressionStream` do the work, so there is no compression dependency.
  The stored value carries a `BG1:` prefix that names the encoding.
- **Saves carry two versions.** `saveVersion` is the format of the save
  payload; `gameVersion` is the build of the game that wrote it. A different
  major game version is refused; a different minor version loads with a
  warning.
- **The engine is the single writer.** A load replaces the engine's world and
  then replaces the store's subtrees, so nothing from the old world survives.
  Use `replaceEngineState`, not `mirrorEngineState`, after a load: the mirror
  only adds and updates, and would leave stale building instances behind.
- **`useSaveSystem()` is called once**, from the component that owns the game
  loop. Components that only need the buttons use `useSaveActions()`, so the
  autosave timer is never started twice.
- **Migrations live in `saveSystem.ts`.** The chain holds the steps that move
  an older save format to the current one (today: v2→v3 adds the prestige
  ledger). Add a step when the *shape* of a saved object changes in a way the
  lenient schemas cannot paper over (a renamed field, a restructured object).
  A purely additive change — a new resource, a new optional field — needs no
  migration, because the save schema tolerates the missing key and
  `deserializePayload` fills it.
- **Save operations are serialized.** `runExclusive` in `useSaveSystem.ts`
  puts every save, load, export and import on one queue, so two operations
  never overlap. The `busy` signal counts the operations that are queued or
  running, and the Settings controls stay disabled while it is on.
- **A hard reset empties the world, not the save.** It replaces the world with
  a fresh one and holds the autosave until the player saves or loads by hand,
  so an autosave cannot write the empty world over a game they might want
  back.
- **A save written before a building existed does not list it.** On load,
  `deserializePayload` merges the saved `unlockedBuildings` with the ones a
  new game starts with. A building that has to be unlocked during play is not
  in the starting set, so the merge never hands one out early.
- **Saved resources are a lenient record, not a strict catalog shape.** The
  payload's `resources` is `z.record(z.string(), z.number())`, so a save
  written before a resource existed (e.g. `worldInfluence`) still parses.
  `deserializePayload` merges the saved amounts over `EMPTY_RESOURCE_BASE`, so
  every catalog key is present on load and a missing one defaults to 0. This
  is why adding a resource does not require a `SAVE_VERSION` bump or a
  migration — only the runtime `ResourceSchema` (used for jobs/buildings) is
  strict, and those are filled with `fillResource` on load anyway.
- **`GAME_VERSION` gates compatibility, but it is a release coordinate, not
  a per-change bump.** It moves only when a version is published; do not
  bump it for an in-development change, even one that affects a saved world
  (a balance change to a job or a building, a new mechanic, a schema change).
  When you are about to publish, **ask the user for the desired version** and
  set it then. A different major version refuses the save; a different minor
  version loads it with a warning. Compatibility for an unpublished change is
  handled in code (optional schema fields, migration steps) rather than by a
  version bump.


See `tech_debt.md` for the known limits: compression needs a browser with the
Compression Streams API, and it falls back to the main thread when a worker
cannot be started.

## Releases / GitHub Pages

Playable builds ship to GitHub Pages at
`https://wyantb.github.io/build-grow/<version>/index.html`, one directory
per release on the `gh-pages` branch. A root landing page at
`https://wyantb.github.io/build-grow/` lists every released version and
links to the latest.

- **One command deploys the current version.** `npm run deploy` reads
  `GAME_VERSION` from `src/systems/gameVersion.ts`, runs the full gate
  (`npm run check`), builds with `VITE_BASE=/build-grow/<version>/`, and
  pushes the `dist/` output to `gh-pages/<version>/`. Pass an explicit
  version (`node scripts/deploy.mjs 0.2.0`) to deploy a tag that differs
  from `GAME_VERSION`. The script lives in `scripts/deploy.mjs`.
- **`VITE_BASE` is what makes the assets resolve.** Vite rewrites every
  asset URL to start with `base`. The default `/` is correct for `dev`
  and local `preview`; a release build sets it to the Pages subpath so
  the browser finds `/build-grow/<version>/assets/...` instead of
  asking for `/assets/...` and 404ing. Never hand-edit the built
  `index.html`; change `base` and rebuild.
- **The deploy never touches `main`.** It builds from the current
  working tree and pushes only to `gh-pages`, via a temporary worktree
  in `.gh-pages-worktree` (gitignored). Each run replaces only the
  target version's directory and rewrites the root landing page; every
  other released version stays intact, so old saves keep a playable
  build at their original URL.
- **`GAME_VERSION` is the release coordinate.** Bump it in
  `src/systems/gameVersion.ts` before deploying a new release, then run
  `npm run deploy`. The version must be `major.minor.patch`; the deploy
  refuses anything else. Because each version lands in its own
  directory, a player's save (which records `gameVersion`) always loads
  against the build that wrote it — point them at the matching URL.
- **Pages must be enabled once, in the GitHub UI.** The repo's GitHub
  Pages setting must point at the `gh-pages` branch, path `/`. The
  deploy script pushes the branch but cannot enable Pages itself (the
  token lacks `pages:write`). If `https://wyantb.github.io/build-grow/`
  404s after a deploy, enable Pages in
  `Settings → Pages → Source: gh-pages`.

## Testing

**Engine behavior is covered by Vitest. That is the primary strategy.**
Anything with a rule, a rate, a capacity, or a settlement order belongs in
`src/systems/__tests__/`, asserted against the engine rather than the UI.

- **Do not test math by UI clicking.** Resource rates, market settlement, and
  capacity limits are engine rules; assert them in Vitest. Reading a
  computed number off the screen is not a test.
- **`src/data` and the engine are the source of truth for numbers.** Costs,
  rates, thresholds, multipliers and counts change often. Tests do not
  restate them as literals; when a test needs one it reads it from the def
  (`JOBS`, `BUILDING_TYPES`, `TECHNOLOGIES`, `createInitialState()`, the
  exported constants).
- **Do not test data wiring.** A test that only enumerates what is visible in
  `src/data` or in the game UI (a tech's prereqs or period, `requiresTechs`, a
  building granting its job slot, storage appearing once a tech is researched)
  is not written when the content follows a stock scheme. Test novel
  mechanics and engine behavior: rules with a settlement order, a gate, a
  formula, an interaction between systems. Catalog-wide invariants in the
  type system or a single invariant test cover the rest.
- **Story tests assert the id of the beat that fired, never its copy.** The
  copy is placeholder text that gets rewritten freely, so a test checks
  `hasStoryEntry(STORIES.x.id)` (or an entry's `id`), not its `text`.
- **Reach a game state through the engine, not through clicks.** Build a
  market, assign merchants, or set up any other world through
  `createTestWorld` overrides rather than clicking through the tabs.
- **UI checks are optional and must be brief.** Check visibility at most:
  that a tab or pane appears when its condition is met, and that a control
  is present.

Writing engine tests:
- **Every test case starts with `expect.assertions(n)`**, where `n` is the
  exact number of assertions the case runs, loop iterations included. It is
  the first statement of each `it`/`test` body, `it.each` included. A case
  whose count follows a catalog needs `n` updated when the catalog changes.
- The engine takes an optional `WorldState` in its constructor, so a test
  can start from an exact world. `createTestWorld` in
  `src/systems/__tests__/testWorld.ts` builds one from a small set of
  overrides (population, resources, workers per job, buildings).
- Tests assert against the job table's numbers, not against values copied
  from the implementation. If a job's rates change, the test should fail.
- `engine.runTicks(n)` advances the world by `n` ticks and notifies
  subscribers once. Use it instead of a loop of `update()` calls: it is the
  same simulation and it is the path the game will use to catch up on a
  backlog of ticks.
- `engine.getState()` returns a **shallow** copy (`{ ...this.state }`).
  Nested objects (`resources`, `buildingCounts`, `exploration.villages`)
  are shared by reference, so mutating them on the returned copy reaches
  the real state. Top-level scalars (`gameTime`, `population`,
  `peakPopulation`) are copied by value, so assigning them on the copy does
  NOT reach the real state. To set a scalar in a test, either build the
  world with `createTestWorld({ gameTime })` and hand it to the constructor,
  or mutate the copy and call `engine.loadState(copy)`. Mutating
  `getState().gameTime` directly is a silent no-op.
- Use `toBeCloseTo` for resource amounts. Accumulating a per-tick delta
  over many ticks drifts in floating point (3.75 arrives as
  3.750000000000006).

## Code Organization

### File Structure
```
src/
├── main.tsx            # Entry point
├── styles/             # CSS files
├── types/              # Zod schemas and TypeScript types
├── data/               # Static game content (building catalog, etc.)
├── systems/            # Core game logic (gameEngine, marketSystem)
├── hooks/              # SolidJS hooks bridging engine and store
├── components/game/    # Game-screen components
├── components/ui/      # Reusable presentation components (Tooltip)
└── utils/              # Formatting helpers
```

### Component Architecture
- GameEngine: Core game state and logic. Owns the authoritative state and is the **single writer**.
- Solid store (`useGameState`): a reactive **mirror** of the engine, not a second writer.
- Never write state from a component, hook, or store. If a new piece of data is
  needed, add it to the engine and mirror it out.
- Components should be modular and reusable. State management through GameEngine events.

### SolidJS / TypeScript Conventions
- `verbatimModuleSyntax` is on: type-only imports must use `import type`, otherwise they
  survive into the bundle and break at runtime (e.g. `SetStoreFunction`, `Component`).
- `moduleResolution: node16` requires relative imports to carry a `.js` extension.
- The game engine must not be mutated through a Solid store proxy: the dev build of
  Solid's store blocks direct proxy writes ("Cannot mutate a Store directly").
- When mirroring engine state into a Solid store, write nested fields one by one.
  Passing the engine's own nested object hits Solid's identity check
  (`setProperty` returns early when `state[property] === value`) and silently skips
  the reactivity update, which freezes the UI counters.
- **Solid stores track at the leaf, not the object.** Reading `state.resources`
  (the proxy object) does NOT subscribe to `state.resources.wood` changes. A hook
  memo that delegates a computation to the engine (which reads its own plain
  `this.state`, invisible to the store) must read the reactive leaves by name —
  `void state.resources[key]` for each resource, `void state.buildingCounts[id]`
  for each building, `void state.jobs[jobId].workers` for each job — to establish
  tracking. The tab-badge memos (`getBuildableBuildingCount`,
  `getUnlimitedJobWorkerCount`, `getResearchableTechCount` in `useGameState.ts`)
  are the worked example. Reading only the parent object makes the badge render
  once and then freeze.
- When we have complex UI/state changes, ask if the Solid reactivity should be tested
  **in the browser** — see `## Testing`.

### Tooltips and Settings
- `src/components/ui/Tooltip.tsx` is the only tooltip implementation. Wrap the
  trigger in `<Tooltip content="..." placement="top|right|bottom|left">`.
- The trigger wrapper is `display: contents`, so it does not change the layout of
  its parent. Because the wrapper then has no box of its own, the tooltip measures
  its anchor with a `Range` over the wrapper's contents. Do not swap the wrapper
  back to a plain `inline-flex`: it re-breaks the flex layout of every row it is
  put in.
- The bubble renders through `Portal` into `document.body`, is positioned with
  `position: fixed`, flips to the opposite side when the preferred side would
  overflow the viewport, and is clamped to stay on screen.
- The delay is app-wide and user-configurable. It lives in the world's `settings`
  bundle (`WorldState.settings.tooltipDelay`, saved with the world); the default is
  250 ms and 0 ms means "show immediately". The tooltip layer reads it
  synchronously with `getTooltipDelay()`, which asks the engine.
- **Settings are one bundle.** `WorldState.settings` holds `tooltipDelay`,
  `paused`, `saveOnExit`, `researchQueueAnyOrder`, `shamanAttunement` and `story`
  (`maxRebirthEntries`, `dismissedHints`). The engine is the single writer, the
  store mirrors it leaf by leaf, time travel and a hard reset copy it across, and
  `useSettings` is a thin reactive facade over the engine's setters. Do not add
  settings as root properties of the world.
- Tooltips open on hover and on keyboard focus, and close on blur, pointer down,
  and mouse leave. Keep new triggers keyboard reachable.
- The Settings tab (`src/components/game/SettingsPanel.tsx`) exposes the delay.
  Read the stored setting inside JSX, not in the component body, to avoid
  `STRICT_READ_UNTRACKED`.

## Job Order

- **The order holds every job, not just the visible ones.** `jobOrder` is a
  permutation of every job in the catalog. `getAvailableJobIds` filters it
  down to the jobs the player can see, so a job whose building is not up yet
  takes no place on screen but keeps its slot in the full order.
- **A place is counted among the visible jobs.** `reorderJob(jobId,
  targetIndex)` takes an index into the visible list, not into `jobOrder`.
  It moves the job in the visible list, then writes the visible jobs back
  into the slots they hold in the full order, so the off-screen jobs keep
  their slots and the order stays a permutation of every job.
- **Two ways to change the order, one state.** The arrows call `moveJob`,
  the drag handle calls `reorderJob`. Both write the same `jobOrder`, and
  the order is already saved with the world, so a drag survives a reload.
- **The handle is the draggable, the row is the droppable.** `createSortable`
  puts both on one element, which would make the whole row draggable and
  swallow the arrow clicks. The panel uses `createDraggable` on the handle
  and `createDroppable` on the row instead.
- **Rows are keyed, so a row keeps its identity.** The `For` is keyed by job
  id. After a reorder, each row's handle and arrows stay bound to the job
  that row shows.

## Debug Conditional Pattern

Debug-only features should be gated behind the `DEBUG` flag from `src/utils/debug.ts`.
The pattern is:

```ts
import { DEBUG } from '../utils/debug.js';

// At module / hook level:
export const GAME_SPEEDS = DEBUG ? [5, 10, 25, 100, 1] as const : undefined;
```

UI gates use the same flag:
```tsx
{DEBUG && <DebugControl />}
```

Never ship debug-only code to production; Vite tree-shakes dead branches, so
`if (DEBUG)` is eliminated in the prod build.

## Coding Conventions

### Style Rules (all autofixable)
- Semicolons are required. The codebase is 100% semicolon-terminated.
- No trailing whitespace; files end with a newline; at most one consecutive blank line.
- Control statements: a single-line body is allowed (`if (x) return;`); a multi-line
  body must use explicit braces.
- Two-space indentation, single quotes, no trailing commas, `===` over `==`.
- `const` over `let`; `let` over `var`. `prefer-const` is on.
- `no-console` allows `console.info`, `console.warn`, and `console.error`. Use
  `console.info` for intentional game-event logging; `console.log` is rejected.

### Comments and Docs Describe the Present
- Code comments, doc comments, tests' comments, `game_design/` and `ux_design/` docs
  describe the world **as it is** and the **design intent** behind it. They do not
  narrate change history: no "now always X", "no longer Y", "used to be Z",
  "this equation is now A, not B", "regression: it was ...". Commit messages and
  PRs carry history; there is no changelog doc.
- When behavior changes, rewrite the affected comment or doc so it reads as if the
  current design had always been the design. Delete a comment that only explains
  what was removed.
- Exceptions: a comment explaining *why* a non-obvious current choice exists (state
  the reason, not the history), save-migration code that must name the old format,
  and `tech_debt.md`.

## Player-Facing Copy

- **Claude-written copy gets a marker.** Any player-facing text Claude authors
  (skill, tech, job, faith-buy and monument descriptions, story entries, tooltips)
  carries a `// TODO BRIAN` comment directly above it, so Brian can do a copy and
  flavor pass later. Text Brian wrote verbatim is not marked. When Brian edits a
  line, he removes the marker.
- **Placeholder story text is the story id.** A story entry awaiting real copy
  uses its own `id` (e.g. `'story-astronomy'`) as its `text`, never `PLACEHOLDER`, with a
  `// TODO BRIAN: placeholder story text.` comment after it on the same line, so a
  grep for TODO finds every placeholder.

## Troubleshooting

1. **Check console/network tabs** in browser dev tools for errors.
2. **Verify lint**: Run `npm run lint` to catch style and Solid rule violations.
3. **Verify TypeScript compilation**: Run `npm run typecheck` to check for type errors.
4. **Clean and restart**: stop the dev server, run `npm run clean`, restart with `npm run dev`.
5. **Full refresh**: if issues persist, stop the dev server, run `npm run clean-all`,
   `npm install`, then `npm run dev`.

### Stale Vite dependency cache
A browser error like `The requested module 'http://localhost:3000/node_modules/.vite/deps/<pkg>.js?v=<hash>'
doesn't provide an export named: '<name>'` means the browser is running a **stale
optimized dependency** from `node_modules/.vite`, not the current source. The hash
in the URL identifies the bundle the browser cached; it no longer matches anything
Vite has built. Clear it with `npm run clean` and restart the dev server. Check
`node_modules/.vite/deps/_metadata.json` to see which packages Vite actually
optimized — a package that appears there but is absent from `package.json` is the
stale one, which is what a removed package such as `solid-js-store` looks like
after the Solid 2 migration.
