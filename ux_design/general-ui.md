# General UI Design

This document is the visual/interaction spec for the game screen. It
mirrors what is actually implemented in `src/styles/main.css` and the
`src/components/` tree, so if the doc and the code drift, fix one of
them — do not let them diverge silently.

The short version: flat colors, no gradients, no opacity, compact layout
with a minimal header, gold accents for the interactive language.

## Layout

The whole game lives in `.game-container`, a full-viewport flex column:

- **Header** (`.game-header`): max 24px tall, three columns.
  1. Game name (Aether Rising Idle) + theme toggle
  2. Season, day, and the play/pause button
  3. Game version
- **Body** (`.game-content`): a flex row on wide screens:
  - Left column: resources (`.resource-panel`)
  - Right/main: tabbed content (`.tab-content`)
- **Resource views and breakpoints**: see "Resource views" below. The
  resources can sit in the left column or in a block above the tabs, as a
  list or a grid, chosen by the viewport width.
- **Mobile header**: at the mobile breakpoint the game title is hidden, the
  header grows to `--header-height` (34px, from 24px) and its buttons are about
  40% taller and a little wider, with tighter gaps so it fits at 375px. The
  version label is a button at every width; it opens the Info dialog on its
  About & Credits tab.
- **Narrow screens** (`@media (max-width: 768px)`): a side-panel resource
  view stacks above the tabs and the page scrolls, so nothing is hidden
  behind a horizontal scroll.

The `min-width: 0` / `flex-direction: column` on the main section lets
the `.tabs` row scroll on its own instead of stretching the page.

## Color palette

| Token | Value | Used for |
|-------|-------|----------|
| Primary background | `#1a1a1a` | Dark theme body |
| Secondary | `#333333` | Panels, mid surfaces |
| Accent (blue) | `#4d9de0` / `#007acc` | Interactive: action buttons, workers chips |
| Gold | `#ffd700` (dark) / `#b8860b` (light) | Active tab underline, tab badges, count badges |
| Status green (`--positive`) | positive | Builds/affordability, positive rates |
| Status red (`--negative`) | negative | Cannot afford / error, negative rates |
| Status yellow (`--warning`) | warning | Unread indicators, attention, warning icons |

**No gradients, no opacity.** Use flat colors. The only visual "glow"
effects are particle overlays (see `particles.md`), which are additive
animation, not CSS opacity.

Light mode (`body.light-mode`) inverts the backgrounds (`#f0f0f0`) and
darkens the text (`#333`); gold accents shift to `#b8860b`. Every
gold/interactive rule has a matching `body.light-mode` override.

**Colorblind palette.** The positive, negative and warning colors are the CSS
variables `--positive`, `--negative` and `--warning`, defined per theme on
`body`. `settings.colorPalette` sets a `data-palette` attribute on the body
(`App.tsx`); under `colorblind` the variables become blue (positive), orange
(negative) and violet (warning), for red/green color blindness. New UI that
means good/bad uses the variables, never a literal green or red. The resource
grid heatmap takes the palette as an argument (`resourceHeat.ts`), since its
colors are computed rather than styled.

**Font.** `settings.font` sets a `data-font` attribute on the body
(`App.tsx`), and `main.css` maps it to a stack. Four choices, so players keep
control of their reading font: `hyperlegible` (the default) is the bundled
Atkinson Hyperlegible Next (`src/assets/fonts/`, declared with `@font-face`
so Vite rewrites the URLs under `base`, scaled with `size-adjust` to match
the classic stack's width) ahead of the classic stack; `classic` is `'Segoe
UI', Tahoma, Geneva, Verdana, sans-serif`; `system` is `system-ui`, the
operating system's interface font; `browser` is the bare `sans-serif`
family, which follows the font chosen in the browser's preferences. Controls
inherit the body font.

## Tabs

The main section is tabbed (a resource tab once one exists, Buildings,
Jobs, Market, Settings, plus Resources on narrow screens). Implementation: `src/components/game/*`
panels behind a `.tabs` row.

```css
.tabs { display: flex; overflow-x: auto; border-bottom: 1px solid #555; }
.tab  { background: transparent; border: none; border-bottom: 3px solid transparent; }
.tab.active { color: #ffd700; border-bottom-color: #ffd700; }
```

Conventions:

- **Flat tabs, no fill, no rounded corners.** The active tab is marked
  by a gold underline + gold text, not a filled pill. This shares the
  gold accent language with the count badges.
- **Tabs scroll, the page doesn't.** `overflow-x: auto` on `.tabs` so a
  narrow viewport scrolls the tab row instead of pushing content.
- **A tab badge** (`.tab-badge`) is a gold-bordered pill showing a count
  (buildable buildings, unlimited jobs, researchable techs, friendly / discovered villages). A number
  means the same thing everywhere: "items here need your attention."
- **A tab warning** (`.tab-warning`) is the amber `WarningIcon` on a tab
  while it has an active warning (the Jobs tab, see
  `game_design/jobs.md` → Job warnings, and the Research tab, see
  `game_design/technology.md` → Research queue). The tab's tooltip gives the
  count after a `.tooltip-divider` ("N warning(s)").
- **Touch**: `button, .tab` carry `user-select: none`,
  `-webkit-tap-highlight-color: transparent`, and
  `touch-action: manipulation` so a tap fires without the 300ms delay
  and a long-press reveals a tooltip rather than a selection callout.

## Buttons

Three button flavors, each flat:

| Class | Look | Use |
|-------|------|-----|
| `.action-button` | Blue (`#007acc`) fill, white text, 5px radius | Primary actions: build, assign, trade |
| `.settings-button` | Panel-toned, full-width in Settings | Save/load/reset controls |
| `.tab` | Transparent, gold underline when active | Navigation |

Rules:

- `.action-button:hover` darkens to `#005fa3`. `.action-button:disabled`
  goes grey (`#555`) with `cursor: not-allowed` — never leave a button
  looking clickable when it isn't.
- Disabled state is driven by real conditions (not enough resources, busy
  save op), not a spinner. The button reflects what the engine allows.
- The story-history button (`.story-history-toggle`) is a small icon
  button in the header; it gains a particle glow when there are unread
  story entries (see `particles.md`).
- The avatar button (`.avatar-toggle`, a head icon) sits between the pause
  button and the story button, and appears once the avatar has a visible
  (not `hidden`) skill.
  Both buttons open one common dialog: the head opens its Avatar tab (the
  skills, as in the time travel view's Avatar column), the storybook opens its
  Story tab. The dialog is twice the default dialog width (capped at 95vw on
  small screens), and story text honors newlines (`white-space: pre-line`).
  An Equipment tab sits between the Dr Aether and Story tabs, visible only
  with the `faith_production_knowledge` skill; it lists the equipment the
  avatar holds (`EquipmentView`, one standard Faith buy row per item: name,
  description and effects) under a one-line note that all equipment takes
  compacted influence and lasts one loop. The time travel Confirm tab shows the
  same view with `allocatable` in an "Influence Equipment" sub-tab, next to a
  "Species" sub-tab holding the lives picker (the sub-tabs only appear with the
  same skill gate). Each option row carries `<` and `>` buttons like the species
  rows; Confirm Time Travel stays disabled, with a reason line, while any
  compacted influence is unallocated (only the first time travel with the skill compacts automatically, as a one-time story beat that deducts 1 Faith Power; with no compacted influence the options show `0`, `>` is disabled, and the in-game tab says there is no equipment yet). Sub-tabs use the Faith tab's
  `.faith-tabs` strip (with a margin below it); the species view's per-species
  tabs use it too, under a one-line note on how stats grow.
  A third Purchases tab lists the Faith Power purchases made to date (name
  with a `(n)` level count from the first buy of a repeatable or leveled buy,
  and the buy's description as a tooltip); it is read-only and hidden until
  the first purchase. A Controls tab, always present, lists every keyboard shortcut
  as key labels beside a short description (`ControlsView.tsx`, rendered from
  the `KEYBINDINGS` catalog in `src/data/keybindings.ts`, which also holds the
  key maps the global handler reads). It sits immediately before the final
  Tips tab, which holds free-form strategy
  notes: a heading and `<p>` paragraphs written directly in
  `TipsView.tsx`, filling the dialog's width and scrolling past
  `65vh`.

## Faith screen tabs

The Faith Power screen keeps its balance header and hint above a strip of tabs
(`.faith-tabs`, using the shared `.tab` / `.active` styling): Upgrades,
Monument Devotion, Smithing Perks, Lineage, City Vault and Trade. A tab that
offers nothing is not shown. Upgrades is the default and the screen never
switches tab on its own. A tab that holds an option the player has never seen
(in any loop) shows "(New!)" after its name; opening the tab clears it. The
Faith entry point itself carries no badge. See `game_design/rebirth.md` for
what counts as seen.

## City Center tabs

The City Center keeps a strip of tabs (`.faith-tabs`, the shared `.tab` /
`.active` styling) above its content: **All**, **Monuments**, **Projects** (only once a project is available, today the influence compaction tech) and, while an aether floor was bought for the loop, **Diffusing Aether** (the floor's starting and current value, the time to its first drop, the crystals spent and a table of the curve).
All shows everything: the City Center's own buttons (housing, storage,
library), every available monument and every available project. Monuments
shows only the monuments. Projects shows only incrementally built things that
are not monuments (today the influence compaction project; later crystals or
oil launch). A project reuses the monument group's look: a heading with an
info tooltip, a status line, its bill, and a toggle button that is also its
progress bar. Both carry a small `Target` combobox in the status line (`.build-target`: a text
box, empty reads "next", plus a ▾ button opening a dropdown of the counts on
offer, styled like the Temple Boost dropdown; disabled when none); see
`game_design/monuments.md`. The tab strip is always shown and All is the default. See
`game_design/compaction.md`.

## Infinite tech buttons

A tech with purchase levels (`infinite`) keeps its research button after the
first purchase: it shows its level in the circled yellow corner count badge a building button uses (`.building-count`) where a one-shot tech shows a check mark, never
takes the finished style, stays in the list without "Show completed", and its
tooltip lists the next level's price. It is queueable at level 1 only.

The research resource tab lists an `infinite` tech's button while it is visible
by the Research tab's rule, in its Research section until the first level and
under Technologies after.

## City Center warning

While the `idle_compactor` job warning is active (see `game_design/jobs.md`,
Job warnings), the City Center tab in the main tab bar shows the standard
`.tab-warning` icon with a line in its tooltip, the Projects tab of the City
Center carries the same icon, and the compaction project's heading shows the
`.job-warning-icon` with a tooltip.

The `unstaffed_project` job warning (a project switched on or with a target,
and no workers on the job that builds it) uses the same three places: the City
Center tab (its tooltip gains a line saying to assign workers), the Projects
tab and the project's heading, where its own tooltip tells the player to assign
compactors on the Jobs tab. Either warning lights those icons.

## Research queue marks

A queued tech button (`.research-btn-queued`) has an accent border, in light
mode too (a darker blue that reads on the light button), and shows its place
number (`.research-queue-badge`) in its upper right corner. In front-first
order, when storage cannot hold the front tech's cost, that button also shows
the amber `WarningIcon` (`.research-queue-warning`) left of the number, and
its tooltip adds a divider and the insufficient-cap line.

## Keyboard shortcuts

**Space toggles play/pause** from anywhere in the game, mirroring the
header's pause button. A single global `keydown` listener (registered for
the app's lifetime in `App.tsx`) calls the same `togglePaused` the button
uses, so the two never drift.

It deliberately does **not** fire when an interactive control has focus:
space on a focused button, checkbox, or number field does that control's
own thing (activates, toggles, types a space). It also yields to any
per-element handler that already called `preventDefault` (e.g. a story
entry's space-to-open), so it composes with local keyboard handling
instead of double-firing. The common case — nothing focused, or focus on a
non-interactive element — toggles pause, which is the "much anywhere"
intent.

Every shortcut is listed in the `KEYBINDINGS` catalog (`src/data/keybindings.ts`),
which the dialog's Controls tab renders. Add a new shortcut there as well as
to the handler.

## Pills

A **pill** is a small, rounded, padded label — `border-radius: 9999px`
(fully rounded), `padding: 2px 7px`, `font-size: 0.7rem`, `font-weight: 700`,
a flat fill color, no border, no gradient, no opacity. It is the reuse of
the `.tab-badge` shape, but filled instead of outline-only, and it carries
a short word rather than a count.

**Contrast: white text on a dark fill, in both themes.** Every pill uses
white text on a fill dark enough to clear WCAG AA (4.5:1) against both the
dark panel (`#1a1a1a`) and the light panel. The text color never changes
between themes — only the fill does, and the light-mode fill is a touch
*darker* than the dark-mode one so white text stays readable against the
lighter background. Never pair a light fill with dark text: black-on-green
fails contrast in light mode and reads poorly in dark mode too.

Pills label *what something is*, not *how many*. Use them to tag a row,
card, or item with a category or tier at a glance; use a count badge (the
gold outline `.tab-badge`) when the number itself is the information.

The worked example is the Jobs tab: each job row carries one pill per role
its output plays (`.job-row-pills` column). Four categories, each its own
color family:

| Pill | Label | Color | Meaning |
|------|-------|-------|---------|
| Raw | `Raw` | green (`#3a7d44`) | Produces raw materials |
| Mfg | `Mfg (n)` | amber/bronze, shaded by tier | Produces manufactured goods |
| Sci | `Sci` | purple (`#5b4fb0`) | Produces research or knowledge |
| Boost | `Boost` | orange (`#b06a1e`) | Boosts other jobs (no direct output) |

**Manufactured tiers shade within one family** and carry the tier in the
label as `Mfg (n)`. The amber/bronze fill goes lighter → darker as the
product is more advanced, all with white text:

| Tier | Fill | Examples |
|------|------|----------|
| 1 | `#8a6a2a` | clay, paper, bronze |
| 2 | `#7a5a1e` | iron, concrete, glass, plays |
| 3 | `#6a4a18` | discourse |
| 4 | `#5a3a12` | manuscript |

The tier comes from `ResourceEntry.tier` (only set on `manufactured`
resources). `getJobCategoryPills(jobId)` derives the pills from the job's
production keys and picks the highest tier when a job makes several
manufactured goods.

**Two special cases the production loop does not cover:**

- **Chief → `Sci`.** The chief has no `production` map — its research bonus
  is computed from population in the engine, not a per-tick rate — so the
  loop would miss it. It is short-circuited to a single `scientific` pill
  because it is a science job by role.
- **Boosters → `Boost`.** A job with a `boosts` field (the bronzesmith, the
  blacksmith, the dramaturge) lifts other jobs' rates instead of producing
  a pill-eligible resource. The smiths produce nothing; the dramaturge
  produces only influence `cultural_influence`, which is not a pill
  category. All three carry a single `boost` pill.

A job that produces nothing and boosts nothing (the merchant) renders an
empty pills column, keeping the grid aligned.

Every pill is keyboard-reachable via its `Tooltip` wrapper, which names the
category and (for manufactured) the tier.

**Capped resources.** In the resource panel, a capped resource that is at
its storage cap shows `CAP @ <cap>` in the amount column instead of `X / X`,
and its rate/s text is muted grey and struck through rather than green or red (the income
no longer adds to storage). `CAP` is a `pill pill-capped`: a soft purple tint with purple
text, a deliberate exception to the white-text-on-dark-fill pill rule. The rate tooltip's first line then reads "Capped; contributing to
influence instead." in place of "Changes by X per second." Below
the cap the amount reads `X / <cap>` with no pill and the rate keeps its usual
color.

**World Influence rows.** Below the influence resources the panel shows
`WI(N)` rows, one per loop back. A row shows the loop's snapshots summed in
the amount column, with a `-` rate. Its tooltip names the loop, lists the
monuments that read it (with the influence each reads), and breaks the sum
down by influence type. `WI(1)` shows whenever it is above 0. A deeper row
shows only while a monument that reads it is in use (a finished copy, a build
toggled on, or its techs researched) and the loop has something recorded. Rows
come from `getWiPanelRows` in `engineLogic.ts`.

## Resource focus

Hovering a resource row in the resource panel **focuses** that resource,
and every open tab highlights the rows or cards relevant to it. The
highlight is a hover affordance, not game state: it is not part of the
engine, not mirrored from the world, and never saved. It lives in a
module-scope signal (`src/hooks/useResourceFocus.ts`) shared across the
app, mirroring the `useSettings` pattern — the resource panel writes it on
mouse enter / leave, and the Buildings and Jobs tabs read it.

**One shared highlight color** (accent blue `#4d9de0`) for both tabs, so
"this is the focus ring" reads consistently. The shape differs by surface:
a table row gets an inset ring (no reflow), a button gets an outset ring
(composes with its border).

**Which resources are focusable.** Everything except the economy and
influence layer: raw materials, manufactured goods, `research`, and
`geo_knowledge` (maps). Skipped entirely: `gold` (the economy), the four
influence resources (cultural / production / scientific / world),
and population (not a resource). Hovering a skipped row is a no-op, not a
flicker — `focusResource` guards on `isResourceFocusable`.

**Producers only.** The highlight points at *producers* of the focused
resource, never consumers. The bronzesmith consumes bronze but does not
light up when you hover bronze. This keeps the highlight a clean "where
does this come from?" answer.

**Per-tab relevance** (derived from the catalogs, not the engine):

- **Jobs tab** — a row highlights when its job *produces* the focused
  resource (`job.production[key] > 0`). The static map
  `JOBS_BY_RESOURCE` (in `data/jobs.ts`) keys resource → producer job ids
  and is built once at module load. The chief is special-cased in: its
  research is engine-computed (from population), not a per-tick rate, but
  it is a producer of research by role.
- **Buildings tab** — a button highlights when the building is relevant by
  *either* clause:
  1. it *stores* the resource (`getEffectiveStorageBonus`, tech-aware — a
     shed only stores bronze/iron once its reinforcement tech is landed);
     or
  2. its mapped job *produces* the resource (`PRODUCER_BUILDINGS_BY_RESOURCE`,
     a static map derived from `JOBS_BY_RESOURCE`, so it inherits the chief
     special-case — the estate highlights under research).

  A building with no mapped job (hut, shed, market, caravanserai) can still
  highlight via the storage clause. The combined check is
  `buildingRelevantToResource(type, key, researchedTechs)`.

Only rendered rows/buttons highlight — a building locked behind tech is not
visible, so it cannot highlight; a job whose building is unbuilt has no
row. The highlight is hover-only: touch devices get no focus affordance,
matching the tooltip behavior.

## Resource tab

Clicking a focusable resource row opens a tab named after the resource and
jumps to it. The tab is the first in the row, before Buildings, and is
created on the first click; clicking another resource retargets the same
tab. The tab is never removed: once it exists it lasts the whole browser
session, through time travel, and clicking the resource it shows only brings
the player back to it. The target lives in a module-scope
signal (`src/hooks/useResourceTab.ts`), is UI state only, and is never
saved. Resources that cannot have a tab (the influences) do nothing
on click. The Population row opens the same tab. The row of the resource the
tab shows carries the filter-active ring. On a mobile viewport showing a
resource grid (`isResourceTabHidden`) the tab and its J B / J F buttons are
hidden, since a tap opens the dialog instead; if the tab was active it falls
back to Buildings, and the keys that would open it do not switch to it.

The tab remembers up to 50 resources it has shown, and where it is in that
list, for the browser session. Retargeting while back in the list drops the
later entries. Jump buttons are small `.action-button`s
(`.tab-history-button`) with tooltips naming the resource they would show:
compact "J B" and "J F" follow the tab in the tab row, and full-titled "Jump
Back" and "Jump Forward" sit beside the pane heading (`.resource-tab-heading`).
They are disabled at either end of the list. The `b` key jumps back and
`shift-b` forward; from another tab the first press only returns to the
resource tab. The `r`, `a` and `q` keys open the tab on Research, Aether (once the aether
counter is visible) and Population. `w` and `s` move the tab to the resource
above or below in the resource panel (`src/data/resourcePanel.ts` holds the
row order the panel and these keys share). They skip hidden rows and rows
without a tab, stop at the ends, and from the Aether tab (or before the tab
exists) go to the first row. All of these keys are ignored while a text field
has focus, and all but `b` ignore shift.

`d` moves to the visible tab on the left of the active one and `f` to the
one on the right (the resource tab, when it exists, is the leftmost). Hidden
tabs are skipped and the ends do not wrap. `src/hooks/useVillageTabs.ts`
holds the tab order and visibility the tab bar and these keys share.

The pane has two sections, each a flat `category-heading` followed by its
list:

- **Buildings** — a flex-wrapped `.building-list` of `BuildingButton`s (the
  same button as the Buildings tab, tooltip included) for every unlocked
  building that houses a job producing or consuming the resource. A building
  qualifies by the job it would add, so one that is not built yet still
  lists. Not grouped by district.
- **Producer Jobs** and **Consumer Jobs** — the `JobRow`s (the same row as
  the Jobs tab) for the visible jobs that produce or help produce the
  resource (production, a boost of its rate, or `affectsResources`), and for
  those that consume it, in the player's job order, without the drag handle
  and order arrows. A job that does both is in both sections. The aether tab
  lists every `aetherTech` job as a consumer and has no producer section; the gold tab lists the merchant as a
  producer. `getResourceTabEntries` in `data/jobs.ts` picks the lists: the
  jobs from the visible jobs, the buildings from the whole job catalog.

The Buildings section is left out when there is nothing to list, and so is
either jobs section when empty. With no jobs at all a plain `Jobs` header
carries a line of text underneath. The Jobs tab's own resource
`<select>` filter is separate state and is not affected by the resource tab.

**Population.** The Population tab has a Buildings section only, with no jobs
sections. It lists every unlocked building that provides housing, built or not:
the hut, and each building with a base `housingBonus` or a researched
`housingBonusUpgrades` entry, so a farm lists once farm houses is researched.
`buildingProvidesHousing` in `data/buildings.ts` decides, mirroring the
sources `getHousingBreakdownState` sums.

**Gold.** The Gold tab (opened from the gold row, which still has no hover
focus) lists the buildings that house merchants or boost them (the market
and the caravanserai), the Merchant job, and an Active Trades section.
`getGoldTabEntries` in `data/jobs.ts` picks the buildings and job; the
caravanserai comes from `MERCHANT_BOOST_BUILDINGS`. Opening the tab pins the
trades active at that moment (`pinTrades` in `useResourceTab.ts`). The pinned
trades stay listed, even once their order is cleared, until the tab is removed or
retargeted; trades started in the Market while the tab is open are added to
the list. Each trade is the Market tab's own row (`MarketRow`, inside a
`.market-table`), so it shows the same prices and sell/clear/buy controls. `getListedTrades` in `data/market.ts` builds the list.

On a mobile viewport the Market rows (and so these trade rows) drop the buy
price column, header and cells, and the step buttons are about 40px squares
for tapping (a media query on the same 768px bound as the breakpoint).

## Diplomacy tab

The tab carries a `.tab-badge` reading "friendly / discovered" (for example
"1 / 3"). Discovered counts every village past undiscovered, friendly ones
included, so the badge matches the villages the tab lists. The tab's tooltip
explains the counts after a `.tooltip-divider`.

A discovered (not yet friendly) village's trade line reads "Will open to
trade when friendly (at N cultural or scientific influence):" followed by
the resources. N is the village's `friendlyThreshold`; the larger of the
two influences is compared, never their sum. A village with
`friendlyRequiresResources` appends ", while holding" and those resources
(held, not spent). A village with no trade resources shows the same condition
as "Turns friendly at ...". `describeFriendlyCondition` words it.

## Tooltips

`src/components/ui/Tooltip.tsx` is the **only** tooltip implementation.
Wrap the trigger:

```tsx
<Tooltip content="Build a hut (costs 10 wood)" placement="top">
  <button class="action-button">Build</button>
</Tooltip>
```

- The trigger wrapper is `display: contents`, so it does **not** change
  the layout of its parent. Do not swap it back to `inline-flex` — it
  re-breaks the flex layout of every row it sits in.
- The bubble renders through `Portal` into `document.body`, positioned
  with `position: fixed`, flips to the opposite side when the preferred
  side would overflow the viewport, and clamps to stay on screen.
- The delay is app-wide and user-configurable (Settings → tooltip delay,
  default 250ms; 0 means show immediately). It lives in the world's
  `settings` bundle (`settings.tooltipDelay`), saved with the world; the
  Tooltip layer reads it synchronously through the engine.
- Tooltips open on hover **and** on keyboard focus, and close on blur,
  pointer down, and mouse leave. Keep new triggers keyboard reachable.
- The bubble's `z-index` (3000) sits above the dialog overlay (2000), so tooltips
  work inside dialogs. Keep any new overlay layer below the tooltip.

## Dialogs

`src/components/ui/Dialog.tsx` is the reusable modal. It renders into a
fixed overlay covering the viewport, with a centered panel using the
shared `.dialog-*` classes.

- Clicking the overlay (outside the panel) or pressing **Escape** closes
  it. The Escape listener is added only while open and removed on
  close/cleanup, so two dialogs don't both react.
- The dialog owns its open state via the `open` prop + `onClose` callback;
  the caller holds the signal.
- Story/Time Travel views and city-center breakdowns all use Dialog, so every
  modal looks the same.

## Job table

The Jobs tab and the resource tab's Jobs section list jobs as a table with a
header row (`JobTableHeader` in `JobRow.tsx`): **Job | Temple Boost | (spacer) |
Workers**. Header and rows share one grid (`.job-row`), so the labels sit over
their columns. The Jobs tab adds the drag handle and order arrows in front
(empty header cells); the resource tab and a filtered or sorted Jobs tab leave
them out (`.job-row-filtering`).

**Filter and sort bar.** Above the table, the Jobs tab has a bar
(`.job-filter-bar`, wrapping on narrow screens) with three selects:

- **Filter by resource** — every resource the player can see; the list keeps
  the jobs that produce, consume or affect it.
- **Filter by category** — the job-row pill categories: Raw, Manufacturing (any
  tier), Manufacturing T1, T2 and so on, Science, Boost, then Aether (jobs flagged
  `aetherTech`) and Steam (jobs flagged `steamtech`). It lists only
  categories among the jobs the player can currently see, so a tier the player
  has not reached is not named. A job matches a tier by its highest
  manufactured tier, and a job with several pills matches each of them.
- **Sort** — Priority order (the player's own order), or workers, value
  produced, or value consumed, each most-first or fewest-first. A value is the
  job's catalog rate times its workers, each resource weighted by its
  `baseFactor`; produced ignores consumption and consumed ignores production.
  Boosts and worker stats are left out. Ties keep priority order. Logic lives
  in `src/data/jobListing.ts`.

The two filters are exclusive: picking one clears the other. The sort is
independent of both. While either filter is on, or the sort is not Priority
order, the list is rearranged, so the drag handle and order arrows are hidden;
the order the player set is untouched and returns when the filters clear.
Leaving the Jobs tab for another tab clears the resource filter, the category
filter and the sort. The state is UI-only, module-scope and never saved (`useJobResourceFilter.ts`).

- **Job** — the name, warning icon and category pills.
- **Temple Boost** — its own fixed-width column, headed `Temple Boost (x available)` where x counts the usable slots not yet assigned to a job, present only once any
  monument's temple-boost Devotion is owned (`.job-row-no-temple` drops the column before that). The
  cell is a select-style button (`TempleBoostButton.tsx`) with a caret (gold
  border and text only while the job holds a boost in effect): `None ▾`, or the temple and factor it holds (`Grand Forge 1.24x ▾`).
  A job that cannot be boosted shows a dimmed `n/a`. The dropdown opens under
  the button, aligned to its left edge.
- **Mobile breakpoint** — the boost column and its header are gone (the header
  keeps Job and Workers). The select is a compact `B ▾` button
  (`.temple-boost-mobile`) between the `‹` and `›` step buttons, in the slot
  the default button holds on larger screens, one fixed-width cell per row so
  rows line up. It is gold while the job holds a boost in effect, dimmed for a
  job that cannot be boosted, and carries the Temple Boost tooltip and
  aria-label. The step buttons are larger touch targets, and the dropdown
  opens leftwards from the cell's right edge.
- **Spacer** — the flexible column; it collapses on screens under 700px.
- **Workers** — the count and the worker buttons (wrench, `«`, `‹`, `D`, `›`, `»`).

## Job configuration

A job whose catalog entry carries `targetConfig` (today the Steam Engineer) has
a **wrench button** in its Jobs-tab row, immediately left of the `«` button.
Other rows have none. The tooltip reads "Configure this job's output/configuration".

The button opens a `Dialog` (`JobConfigDialog.tsx`) with one checkbox per target
whose steam tech is researched, labelled with the jobs the target boosts, and
a note that powered jobs consume extra too, and the resulting upkeep multiplier (`×1.75` of the base consumption) below a
divider. Toggling a checkbox calls the engine through the hook
(`setBoostTarget`) and the multiplier updates at once. With no steam target
researched the dialog says so instead of listing any. The rules (the default
choice, the multiplier, which targets are boosted) live in the engine; the
dialog only reads and writes the choice. Checkboxes start ticked in the first
loop, and a tick or untick is remembered as a preference that carries into new
loops. A staffed job with nothing checked shows the job warning icon beside its
name (tooltip: the booster is doing nothing) and the Jobs tab shows its warning
icon; its upkeep is zero until a box is ticked.
On a mobile viewport the wrench is a 40px button, and the dialog's options are 44px-tall
rows with 24px checkboxes (the whole label taps), with taller Check all / Uncheck all buttons.

## Reactivity reminders (UI-specific)

These bit us once; they'll bite again if forgotten:

- **Solid stores track at the leaf, not the object.** Reading
  `state.resources` (the proxy) does NOT subscribe to
  `state.resources.wood`. A memo that delegates to the engine must read
  the reactive leaves by name (`void state.resources[key]` for each key)
  or it renders once and freezes. The tab-badge memos in `useGameState.ts`
  are the worked example.
- **`onSettled`, not `onMount`.** Solid 2.0 dropped `onMount`; use
  `onSettled` for a run-once-on-mount effect. And `onSettled` cannot call
  `onCleanup` — it must **return** a cleanup function. See `particles.md`.
- **Mirror, don't compute, in the store.** `useGameState` is a reactive
  mirror of the engine. If a component needs a derived value (rate,
  capacity, affordability), add it to the engine and delegate — do not
  recompute from mirrored state in the component.
- **Force-sync when only a flag flips.** The story-log mirror
  (`syncStoryLog`) short-circuits on head-id + length, which is right for
  a normal tick but skips an update when only a `read` flag changed.
  `markAllStoryRead` calls `forceStoryLogSync` to bypass that. Any future
  "flip a flag on existing entries" path needs the same treatment.

## Resource views

**Breakpoints** come from the viewport width alone, never the user agent.
`src/data/settings.ts` defines them once (`MOBILE_MAX_WIDTH`,
`TABLET_MAX_WIDTH`, `getBreakpoint`): mobile, tablet and desktop. The
reactive `getCurrentBreakpoint()` (`useBreakpoint.ts`) follows `matchMedia`,
so resizing a desktop window switches to the mobile choices. CSS cannot read
the constants, so the stacked-column media query repeats `MOBILE_MAX_WIDTH`;
a test keeps the two in step.

**Four modes** (`RESOURCE_VIEW_MODES`), each usable at any breakpoint:
`list-in-sidepanel` (the left column), `grid-in-sidepanel`,
`list-above-tabs` and `grid-above-tabs` (a full-width block above the tabs,
height-limited and scrolling on its own, with the tabs taking the rest of
the viewport). `settings.resourceViews` holds the mode per breakpoint (mobile
defaults to the grid above the tabs, tablet and desktop to the list in the
side panel), edited by selects in Settings. `App.tsx`'s `VillageView` picks
the mode for the current breakpoint and puts the `resources-above` class on
`.game-content` for the above-tabs modes.

**Opening a resource.** A click on a list row or a grid cell goes through
`activateResource`. Outside a mobile viewport it points the resource tab at
the resource and switches to that tab. On a mobile viewport the same content
(`ResourceTabPanel`) opens in a Dialog (`#resource-dialog`) over the page, so
the player's place in the tabs is kept.

**The grid** (`ResourceGrid.tsx`) shows every visible resource the list shows
as a three-column cell of a game-icons.net icon and the rate, the population
first and the Faith Power last. A cell tints by a heatmap (`resourceHeat.ts`)
and the header button cycles the scheme (`settings.resourceGridScheme`):
**rate** (red draining, green growing, stronger for larger magnitudes; the
colorblind palette swaps in orange and blue, see Color palette),
**fill** (red empty to green full, blue at the cap) and **time** (red for a
near-empty drain, blue for a near-full fill, from the same time-to-full and
time-to-empty helpers the list tooltips use). The cells sort by urgency
(`GameEngine.getResourceUrgencyOrder`, scoring in `resourceUrgency.ts`):
draining resources first (nearest empty leading), then resources serving a
goal (research that fits the research cap, the bill of every monument being
built, the next village's needs, influence flowing in), then the rest in
catalog order, with food last unless it is draining. The order is recomputed
on a slow timer and when the visible set changes, so cells do not jump under
a tap. The influence resources have no tab, so their cells are not tappable.

**Icons.** Each resource def carries an `icon` (`<author>/<name>`), the path
of an SVG in `src/assets/icons/`. `GameIcon` inlines the SVG with its fill
turned to `currentColor`, so it takes the text color on both themes. Only the
chosen SVGs are bundled, never the whole vendored set. The interface icons
(the header buttons: theme, speed, play/pause, avatar, story; the warning sign,
the job wrench, the drag handle and the aether globe) are `UI_ICONS` in
`src/data/icons.ts`, drawn the same way; the interface has no hand-drawn SVG.
The rules for adding and replacing icons are in `AGENTS.md`.

**One influence cell.** The grid shows the four influences and the World
Influence as a single cell (the World Influence's icon and rate). It opens the
`influence` resource view (`InfluenceView.tsx`), which has no buildings, jobs
or research: each influence with its rate, the World Influence with its rate,
then the `WI(n)` rows of past loops under the list's usual visibility rules.

**Tooltips.** Every grid cell carries the list row's tooltip
(`ResourceTooltips.tsx`: the amount with its storage, then the rate with its
producers, consumers, stall and time to full or empty), on hover and, on
touch, on a long press (the Tooltip component's 500 ms press). A tap still
opens the resource; the release of a long press does not.

**Mobile dialog.** At the mobile breakpoint the resource dialog fills the
screen, and its header, with an enlarged close button, is sticky so it stays
in view while the body scrolls.

## Tab drawer

At the mobile breakpoint the tabs and their content are a bottom drawer
(`.tabs-drawer`, fixed to the bottom). Collapsed it shows only a handle and
the tab row (`--drawer-peek`), so the resources above take the screen.
Choosing a tab, tapping the handle or swiping it up opens the drawer to 88% of
the screen height; tapping the handle or swiping it down collapses it. The
swipe uses pointer events on the handle; `getDrawerOpenAfterPress`
(`drawerSwipe.ts`) decides tap versus swipe.

## About & Credits

The header's fourth center button, `(C)`, opens the Info dialog on its About &
Credits tab (`CreditsView.tsx`): the open-source link and license, the games
that inspired this one, the game-icons.net link with the authors of the
icons actually drawn (derived from the icons' folders) plus the retired
authors, the icon
license, the bundled font with its license, and the major libraries with
their licenses. Everything it lists is
data in `src/data/credits.ts`. A faint, small copyright line (`COPYRIGHT_YEAR`,
`COPYRIGHT_HOLDER`) sits at the bottom right.

## Mobile responsiveness

- The resource view per breakpoint decides the layout; see "Resource views".
- Narrow screens (`max-width: 768px`): a side-panel view stacks above the
  tabs; tabs scroll horizontally on their own row.
- Touch targets keep `touch-action: manipulation` and no tap highlight.
