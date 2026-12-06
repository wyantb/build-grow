# Monuments

A monument is a huge structure built **1% at a time** from the City Center
tab. Each monument type has copies; every finished copy grants bonuses and
sinks a slice of one World Influence component. Building the first monument
is what opens the rebirth (see `rebirth.md`).

## Unlocking

- **The skill.** *Discovering* village 2 (not befriending it) grants the
  avatar the `inspiring_faith` skill. Lore: your people refuse to work on
  advanced things unless they have faith in you. Skills are permanent (see
  "Skills" below).
- **The tech.** `monuments` needs the skill **and** `astronomy`. Village 2 no
  longer needs the Observatory building: astronomy grants the geo-knowledge
  that reveals it. Techs that used to sit "after the Observatory" now sit after
  `monuments` (today: `coal_mining`, no longer a village grant).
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

The prior-birth production boost (see `rebirth.md`) is **locked behind
monuments**. A monument with `wiBoostSlot: 1` unlocks the WI(1) term; `2`
unlocks WI(2). Each finished copy adds the slot's bonus, like the smiths add:

```
slotTerm = 1 + copies × (clamp≥1(1 + log10(WI) / 100) − 1)
productionBoost = slotTerm(WI(1)) × slotTerm(WI(2))
```

With no copy the term is 1. No monument unlocks WI(2) yet, so only WI(1)
applies today. The accrual multiplier is not gated.

## Skills

`src/data/skills.ts` is the catalog (`id`, `name`, `description`). The save
holds `prestige.skills: string[]`, which survives rebirth. The rebirth view's
Avatar tab lists the known skills. Village 2's discovery is the first
grant; a village names its skill with `grantsSkill`.

## Catalog

### Temple of the Grand Forge

Production influence sink. Per finished copy:

- Unlocks one more WI(1) production boost step.
- +1250 research cap.
- +1250 storage for wood, stone, food, copper, tin and iron ore.
- +2 `bronze_caster` and +2 `iron_caster` job slots, on top of the kilns and
  smelters.

Base bill (the first copy): 4100 concrete, 4800 iron, 4800 bronze, 1600 glass,
75000 production influence (sized from about 25 minutes of net income in a played-out
save). A 1% chunk of glass stays at or under 35 (16 for copy 0).

More monuments are planned, at minimum one themed per influence.
