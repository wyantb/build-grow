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
| Rocket | `game_design/rocket.md` | The multistage rocket City Center project: the `rocketry` tech, locked stages built in 1% steps from resource bills, the launch that spends infused oil |
| Time Travel | `game_design/rebirth.md` | Player-facing terms are "Time Travel" (the act and tab) and "Loop" (one run); code, saves and the file name keep "rebirth". The time travel gate (a finished monument, Spring day 14), the time travel view, the gene roll, the prestige ledger, Faith Power, World Influence |
| Aether | `game_design/mana.md` | The world aether pool, pulses and decay, shamans, the Faith/tech/building unlock chain, the district boost and how its district is chosen |
| Resources | `game_design/resources.md` | Capped resources, job-based production, species consumption, resource lifetimes across loops, sand/glass/World Influence |
| Technology | `game_design/technology.md` | Per-person research generation, research storage, period tags (incl. Classical/Steel), the Glass/Observatory chain |
| Offline Boost | `game_design/offline-boost.md` | The banked offline time: how it accrues (paused, loaded saves, a late loop), the speed and jump spends, conversion rates |
| Challenges | `game_design/challenges.md` | How challenges work (the built Basic Restart Challenge, the Challenge Loop, completion, cancelling, the production reward); ideas for later challenges: type, restrictions, goal, limit, reward; the village/monument tech gates |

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

### Credits
- **Keep About & Credits in step.** Whenever a dependency (runtime, or a notable
  dev tool), a vendored asset or an icon set is added, update the credits data in
  `src/data/credits.ts` in the same change: the library list, the inspirations,
  and `ICON_AUTHORS` for a new icon author. Resource icons are the `icon` prop of
  each `RESOURCES` entry (SVGs in `src/assets/icons/`); the interface icons are
  `UI_ICONS` in `src/data/icons.ts`; the displayed author list derives from the
  icons in use plus `RETIRED_ICON_AUTHORS`.

### Icons
- **Icons are game-icons.net icons from `vendor/game-icons.net.svg/`.** Pick one
  from the vendored set (try candidates in the browser pane) and draw it with
  `GameIcon` (it takes `currentColor`). There is no hand-drawn SVG markup.
  Plain text glyphs that are punctuation rather than pictures (`×`, `✕`, `▾`,
  `‹ ›`, `•`) are fine, and so are plain Unicode emoji (e.g. ☺): they carry no
  license burden and browsers render them natively. Use emoji rarely, since
  each browser draws them its own way; the vendored icons are the default. CSS
  hatch patterns are not icons.
- **Lineage is tracked with `git mv`.** A new icon is `git mv`'d from its place
  in `vendor/` to `src/assets/icons/<author>/<name>.svg`, never copied, and the
  file stays byte-for-byte untouched.
- **Replacing an icon:** `git mv` the new one into place; if the old one is now
  used nowhere (`ALL_ICON_IDS`), `git mv` it back to its original path in
  `vendor/`. An icon still used elsewhere stays.
- **Credits follow:** a new author gets an `ICON_AUTHORS` entry
  (`src/data/credits.ts`). Never remove an author's link: when the last icon of
  an author is moved back to `vendor/`, add its folder to `RETIRED_ICON_AUTHORS`.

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
| `npm run test` | `vitest run`: the engine test suite. The default config (`vite.config.ts`) excludes the pacing sim and the slow sim-style tests, so a bare `vitest run`, `test:watch` and `npm run check` never pick them up. |
| `npm run test:pacing` | On demand only: the pacing sim (`pacing.test.ts`), via its own config so the default exclude does not silence it. |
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

A development tool, not a game system: it plays a canonical, slightly
suboptimal player policy on a real `GameEngine` and asserts that milestones
land inside time **bands**, to catch a balance change that breaks the game's
pace. The policy, simulator, bands, goals and milestone tech lists are in
`src/systems/__tests__/pacingSim.ts`; the tests are in `pacing.test.ts`.

- **Run it by hand:** `npm run test:pacing`. It is deliberately not part of
  `npm run check` (balance is in flux, and a stale band must not block a
  correctness change); run it when you touch balance, after re-measuring.
- **Bands, not points.** Births are Bernoulli rolls and the policy is one point
  in a wide space of player skill, so each milestone has a `{ min, max }` band
  (minutes at 1x) padded over the measured spread, with a `~p75` comment naming
  the typical cluster.
- **Re-measuring.** Write a throwaway `*.test.ts` that calls
  `simulate(isDone, maxTicks, scope, seed)` per milestone across ~10 seeds and
  writes per-seed minutes with `fs.writeFileSync` (vitest hides `console`).
  Pad the measured range, then delete the scaffold. Use a generous `maxTicks`,
  and mind the `scope`: `'firstRebirth'` before the iron age, `'ironAge'` after
  (it lifts the research ceiling and changes late-game staffing).
- **Adding a milestone.** A predicate `(engine) => boolean` (for a tech set,
  export a `const` id array like `BRONZE_AGE_TECHS` and use
  `.every(isTechnologyResearched)`), a `BANDS` entry, and a `pacing.test.ts`
  case asserting the result is non-null and inside the band.
- **Goals.** On top of the status-quo allocation, the policy pursues an ordered
  `GOALS` list (eligible gate, `done` target, `jobCaps`, `buildCaps`,
  `tradeHold`, forced `trades`); `selectGoal` picks the first eligible,
  unfinished goal with a short latch. Add a goal for a new milestone chain
  rather than raising a status-quo cap, and raise job caps only for what the
  goal's bill needs, since goals compete for a small population.
- **Run artifacts.** Each `simulate` run writes a debug-state JSON plus a
  `pacingSim` timeline to the gitignored `__test_data__/` folder. Best-effort;
  no test reads them.
- **Canonical, not optimal.** If a change makes the policy unable to reach a
  milestone, either it broke a chain or the policy needs updating: tune the
  policy to keep the milestone reachable, re-tune the band when it lands at a
  new time.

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
  the tick frequency (`TICKS_PER_SECOND`). Never compute a rate from a before/after snapshot of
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
  the contributions of its workers and matching techs sum additively: `n`
  workers at `perWorker` `p` give `1 + n×p`. Across granters (e.g. bronzesmith
  + blacksmith), the per-granter factors **multiply**, so iron tools compound
  on bronze tools rather than merely adding.
  This is `getJobToolBoost` in `gameEngine.ts`; it returns the final
  multiplier (base 1), not `1 + sum`.
- **A granter that cannot pay its consumption grants nothing.**
  `getActiveGranters` snapshots the jobs whose stock covers their full
  per-worker consumption this tick. A starved bronzesmith/blacksmith is
  simply absent from the map.
- **The smiths front-load their boost onto a single worker, and their cost
  reflects it.** A second bronzesmith/blacksmith adds nothing but upkeep, so
  both forges declare a large `scaleFactor`, so a second copy costs far more
  than the default scaling, making a second forge a deliberate, expensive
  choice. `BuildingType.scaleFactor` is the per-building
  override; `getScaledCost(cost, count, factor)` defaults to
  `COST_SCALE_FACTOR` when it is absent.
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
forge grants, with escalating research costs; bronze set the pattern and iron
mirrors it. Beyond re-offering the previous tier's boosts, each tool tier also
introduces boosts for jobs from two eras back. When a later metal tier lands,
extend the same split and add its own "two eras back" boost techs. The
tech-to-job mapping and the `perWorker` values live in `src/data`.
- **New high-value, tech-gated resources break naive market surplus checks.**
  A resource whose cap is 0 (tech not researched) satisfies `have >= cap*0.8`
  trivially (`0 >= 0`). The pacing sim's `marketStep` skips `cap <= 0`
  resources, or it pins the sell allocation on an unsellable resource and
  banks no gold. Any new market-derivable resource with a high sell price
  and a tech gate hits this.

## Persistence / Saves

The game autosaves to local storage on a timer, and also when the tab is
hidden or closed. Settings → Data holds the manual controls.

- **The save holds gameplay state only.** Job rates, building costs and most
  other values that comes from `src/data/` are left out, so a balance change
  applies to an old save instead of being frozen inside it. The catalog is
  read back in on load; a job or building the catalog no longer knows about is
  skipped with a warning.
- **The encoding is gzip + base64** (Compression Streams, `BG1:` prefix).
- **Saves carry two versions.** `saveVersion` is the format of the save
  payload; `gameVersion` is the build of the game that wrote it. A different
  major game version is refused; a different minor version loads with a
  warning.
- **The engine is the single writer.** A load replaces the engine's world and
  then replaces the store's subtrees, so nothing from the old world survives.
  Use `replaceEngineState`, not `mirrorEngineState`, after a load: the mirror
  only adds and updates, and would leave stale building instances behind.
- **`useSaveSystem()` is called once**, from the component that owns the game
  loop; other components use `useSaveActions()`.
- **Migrations live in `saveSystem.ts`.** The chain holds the steps that move
  an older save format to the current one. Add a step when the *shape* of a saved object changes in a way the
  lenient schemas cannot paper over (a renamed field, a restructured object).
  A purely additive change — a new resource, a new optional field — needs no
  migration, because the save schema tolerates the missing key and
  `deserializePayload` fills it.
- **Save operations are serialized** through `runExclusive` in
  `useSaveSystem.ts`; the `busy` signal disables the Settings controls.
- **A hard reset empties the world, not the save.** It holds the autosave
  until the player saves or loads by hand, so the empty world is never written
  over a game they might want back.
- **Unlocked buildings merge on load.** `deserializePayload` merges the saved
  `unlockedBuildings` with the new-game set; a building that must be unlocked
  during play is not in that set, so the merge never hands one out early.
- **Saved resources are a lenient record** (`z.record(z.string(), z.number())`),
  merged over `EMPTY_RESOURCE_BASE` on load, so adding a resource needs no
  `SAVE_VERSION` bump or migration.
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

Playable builds ship to `https://wyantb.github.io/build-grow/<version>/index.html`,
one directory per release on the `gh-pages` branch, with a root landing page
listing every version.

- `npm run deploy` reads `GAME_VERSION` from `src/systems/gameVersion.ts`, runs
  `npm run check`, builds with `VITE_BASE=/build-grow/<version>/` and pushes
  `dist/` to `gh-pages/<version>/` (`scripts/deploy.mjs`; pass a version to
  override). The version must be `major.minor.patch`.
- `VITE_BASE` makes asset URLs resolve under the Pages subpath; never hand-edit
  the built `index.html`.
- The deploy never touches `main` and replaces only the target version's
  directory, so a save (which records `gameVersion`) always has the build that
  wrote it at its original URL.
- Pages must be enabled once in the GitHub UI (Settings → Pages → Source:
  `gh-pages`); the deploy token cannot do it.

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
- `src/components/ui/Tooltip.tsx` is the only tooltip implementation; wrap the
  trigger in `<Tooltip content="..." placement="top|right|bottom|left">`.
- The trigger wrapper is `display: contents` and the tooltip measures its anchor
  with a `Range`; do not swap it back to `inline-flex`, which re-breaks the flex
  layout of every row. The bubble renders through `Portal`, flips and clamps to
  stay on screen.
- The delay is app-wide, lives in `WorldState.settings.tooltipDelay` and is read
  with `getTooltipDelay()`. Read stored settings inside JSX, not the component
  body, to avoid `STRICT_READ_UNTRACKED`.
- Tooltips open on hover and keyboard focus; keep new triggers keyboard reachable.
- **Settings are one bundle.** `WorldState.settings` holds every setting
  (`tooltipDelay`, `paused`, `saveOnExit`, `researchQueueAnyOrder`,
  `shamanAttunement`, `story`). The engine is the single writer, the store
  mirrors it leaf by leaf, time travel and a hard reset copy it across, and
  `useSettings` is a thin facade over the engine's setters. Do not add settings
  as root properties of the world.

## Job Order

- `jobOrder` is a permutation of every job in the catalog; `getAvailableJobIds`
  filters it to the visible jobs, and an off-screen job keeps its slot.
- `reorderJob(jobId, targetIndex)` takes an index into the **visible** list and
  writes the visible jobs back into the slots they hold in the full order. The
  arrows (`moveJob`) and the drag handle (`reorderJob`) write the same saved
  `jobOrder`.
- The handle is the draggable and the row is the droppable (`createDraggable` /
  `createDroppable`, not `createSortable`, which would make the whole row
  draggable and swallow the arrow clicks). The `For` is keyed by job id.

## Debug Conditional Pattern

Gate debug-only features behind `DEBUG` from `src/utils/debug.ts`
(`{DEBUG && <DebugControl />}`, `DEBUG ? [...] : undefined`). Vite tree-shakes
the dead branches, so nothing debug-only ships to production.

## Coding Conventions

### Style Rules
ESLint enforces style (semicolons, two-space indent, single quotes, braces for
multi-line bodies, `prefer-const`); `npm run lint:fix` applies it. Use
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

Start with the browser console and network tabs, then `npm run lint` and
`npm run typecheck`. If the dev server misbehaves, stop it, `npm run clean` and
restart; if that fails, `npm run clean-all`, `npm install`, `npm run dev`.

A browser error like `The requested module '.../node_modules/.vite/deps/<pkg>.js?v=<hash>'
doesn't provide an export named: '<name>'` means a **stale optimized
dependency** in `node_modules/.vite`; `npm run clean` and restart. A package in
`node_modules/.vite/deps/_metadata.json` that is absent from `package.json` is
the stale one.
