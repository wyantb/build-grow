# Monuments

A monument is a huge structure built **1% at a time** from the City Center
tab. Each monument type has copies; every finished copy grants bonuses and
sinks a slice of one World Influence component. Building the first monument
is what opens the rebirth (see `rebirth.md`).

## Unlocking

- **The skill.** *Discovering* village 2 (not befriending it) grants the
  avatar the `faith_instinct` skill. Lore: meeting this people makes you
  wonder whether faith is real in this universe, and whether it is good to be
  king. Skills are permanent (see "Skills" below).
- **The tech.** `monuments` needs the skill **and** `astronomy`. Village 2 no
  longer needs the Observatory building: astronomy grants the geo-knowledge
  that reveals it. Techs that used to sit "after the Observatory" now sit after
  `monuments` (today: `coal_mining`, which also needs the `inspiring_faith`
  skill; see "Skills").
- **The monument.** Each monument lists `requiresTechs` (the Temple of the
  Grand Forge needs `monuments`). Available monuments show in the City Center.

## Building

- A copy is `MONUMENT_STEPS` (100) steps. With the build **toggled on**, each
  tick that the stock covers one step's bill (every resource **and** the
  monument's influence sink), the step is bought and the bill is deducted.
  At most one step per monument per tick.
- The toggle can only be turned **on** if storage can hold one step of every
  capped resource in the bill. It turns itself **off** when a copy completes,
  and can be paused by hand at any time; progress is kept.
- Progress on an unfinished copy grants **nothing**. Bonuses apply only to
  finished copies.
- Monument progress is per-world: it resets with the world on rebirth.

## Cost

The Nth copy (0-based) of a monument type costs `base × multiplier(N)`, where
the multiplier is `fib × 2` with a cheaper first copy:
`1, 4, 6, 10, 16, 26, 42, 68, 110, ...`. The base bill is a monument-type
constant sized to roughly 25 minutes of net income in a stronger, more
dedicated save than the old `brianNearRebirth1` debug save. One step is `1/100` of the copy's bill.

The bill includes the influence sink: a World Influence component named by the
monument, deducted at the same time as the other resources. (The Forge sinks
`production_influence`.) Sinking influence lowers the world's live World
Influence, and so the snapshot taken at rebirth.

## Faith Power

A monument type grants **1 Faith Power** at its 1st, 5th, 10th, 15th, ...
(every 5th after the 1st) completed copy, counted **per type**. Two production
and two culture monuments earn 1 each; three of each earn nothing more. The
Faith Power is banked on `prestige.faithPower` at completion.

## Stories

A monument type may name `firstBuildStoryTriggerId` (fired the first time any
step is bought, **first ever**) and `firstCompleteStoryTriggerId` (first time a
copy completes, first ever). Both dedupe against the surviving story log. Only
the first monument sets them for now, and both are PLACEHOLDER. All story text
lives in `src/data/story.ts`.

## World Influence boosts

Each monument type themes one influence (the Forge: production). It reads the
**latest rebirth's snapshot** of that influence, `WI`, and unlocks two effects
as copies finish:

- **1st finished copy: the accrual multiplier.** Overflow that becomes new
  influence, **of every type**, is multiplied by `clamp≥1(log10(WI))`. It is
  flat: more copies add nothing. A monument reads its own influence but its
  effect is universal.
- **2nd finished copy: the production boost.** Each monument type adds
  `1 + (copies − 1) × (clamp≥1(1 + log10(WI) / 100) − 1)`. Copy 2 gives one
  step, copy 3 two, and so on. The types multiply into the one boost on raw
  and manufactured rates.

With no copy, no history, or `WI ≤ 10` a term is 1. Both effects are 1 in the
first life: they read prior rebirths. The City Center shows the live values in
the info (i) icon beside the temple's name, along with its flavor text. The
resources panel shows one `WI(1)` row (the latest snapshots summed) once a
rebirth has happened, with the per-type breakdown in its tooltip.

Open: later monuments will read the latest snapshot of their own influence too
(a deeper look-back is not designed yet); only the Forge exists today.

## Skills

`src/data/skills.ts` is the catalog (`id`, `name`, `description`). The save
holds `prestige.skills: string[]`, which survives rebirth. The rebirth view's
Avatar tab lists the known skills. Village 2's discovery grants
`faith_instinct`; a village names its skill with `grantsSkill`. The **first
finished copy** of a monument grants the skill it names with `grantsSkill`
(the Forge: `inspiring_faith`, which gates `coal_mining`). A save that earned
`inspiring_faith` from village 2 in the old scheme keeps it, and is granted
`faith_instinct` on its next tick if village 2 was discovered.

## Catalog

### Temple of the Grand Forge

Production influence sink. Per finished copy:

- 1st copy: production influence accrual multiplier; 2nd and later: one more production boost step (see above).
- +1250 research cap.
- +1250 storage for wood, stone, food, copper, tin and iron ore.
- +2 `bronze_caster` and +2 `iron_caster` job slots, on top of the kilns and
  smelters.

Base bill (the first copy): 4100 concrete, 4800 iron, 4800 bronze, 1600 glass,
75000 production influence (sized from about 25 minutes of net income in a played-out
save). A 1% chunk of glass stays at or under 35 (16 for copy 0).

More monuments are planned, at minimum one themed per influence.
