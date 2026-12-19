# Influence compaction

Compaction turns influence into **compacted influence** the avatar spends at time travel on equipment for the next
loop. It is a *project*: a build in the City Center, worked by staffed
compactors, with continuous progress. Constants live in
`src/data/compaction.ts`; the read-only rules in `src/systems/compaction.ts`;
the writes in `GameEngine.processCompaction`.

The option menu for spending charges (the Diviner's Staff screen and its
options) is **not built**. See `aether-brainstorm.md` for the design thinking.
The one-time story compaction at time travel is separate (see "Equipment" in
`rebirth.md`).

## Unlocking

- **The tech.** `influence_compaction` (Belle Époque) costs
  25,000 research, needs only the
  `faith_production_knowledge` skill (no tech prerequisite), and unlocks the Compactor Hut and the
  project.
- **Levels.** The tech is `infinite`: it can be bought again, and each level
  allows one more Compactor Hut. Level N costs
  25,000 × 2.5^(N-1) (25k,
  62.5k, 156.25k, ...), so more compactors need more research cap, which gives
  the research cap Faith buys a use. See "Tech levels" in `technology.md`.

## The compactor

- **Compactor Hut.** Cheap (10 wood), +1 housing, one compactor slot. A Mystic Circle building. The
  limit is the tech's level (`maxBuildingsFromTechLevel`, never below
  `maxBuildings` of 1).
- **Compactor job.** No production or consumption. Its stats are regular ones
  (intelligence primary, dexterity secondary), which rank species for the job
  slot (the job order decides who gets the better species first, as for
  shamans and diviners) and scale the build rate. **Faith Efficiency**
  (`faithEfficiency`, see "Species" below) scales the build rate as a secondary
  mechanic, the way aether sensitivity does for a shaman.

## The project

- **Rate.** Each second the project advances, as a fraction of one copy, by the
  sum over staffed compactors of `COMPACTION_PROGRESS_PER_SECOND` (0.0005)
  scaled by the job's stat factor and by the worker's faith efficiency ÷ 100.
  At neutral stats one gnome-like worker (100) takes about 2000 s per copy.
- **Bill.** Influence only. A copy costs `COMPACTION_BASE_INFLUENCE_COST`
  (1.5B) times `COMPACTION_COPY_COST_MULTIPLIER` (10) per copy completed this
  loop: 1.5B, 15B, 150B...
- **Drawing.** Progress is not stepped: every tick bills that tick's progress
  (its share of the copy's cost) from the **single largest** of cultural,
  production, scientific and aetheric influence (live stocks; the first listed wins a
  tie). If that stock cannot cover the tick's bill the tick makes no progress;
  the stocks are never pooled. World Influence is never drawn.
- **Toggle.** Like a monument's: on to build, off to pause. Progress is kept
  while paused. It turns itself off when the target is reached. It can only be
  turned on once the tech is researched. The status is Paused, No compactor at
  work, Waiting for influence, or Compacting.
- **Target.** The project has a target, the copy count this loop it runs up to
  (`CompactionProgress.target`). Turning the toggle on with no target, or one
  at or below the copies finished, sets it to `completed + 1`. A target set in
  advance keeps the toggle on from copy to copy until the count is reached,
  then the target clears and the toggle goes off. A target at or below the
  copies finished clears. There is no maximum (influence is not capped); an
  unaffordable tick just waits. Pausing keeps the target. It is per world and
  resets at time travel. The City Center shows a text box with a dropdown
  beside the compacted count (empty reads "next"); the dropdown lists the next
  10 counts and typing any whole number also works.
- **Idle warning.** With at least one staffed compactor and the project toggled
  off (including after a copy finishes and turns it off), the `idle_compactor`
  job warning is active (see "Job warnings" in `jobs.md`). It shows on the
  compactor's job row and the Jobs tab like any job warning, and also as a
  warning icon on the City Center tab, on its Projects tab and on the
  project's heading. An unstaffed hut never warns; a project that is on but
  waiting for influence does not warn.
- **Unstaffed warning.** With the toggle on or a target set and no one working
  the compactor job (`COMPACTION_PROJECT.jobId`), the `unstaffed_project` job
  warning is active (see "Job warnings" in `jobs.md`). It shows on the
  compactor job's row and in the same City Center places as the idle warning.
- **Per-world.** Copies completed and progress live on `WorldState.compaction`
  and reset at time travel.
- **Rates.** The draw is a purchase, like a monument step: it does not appear in
  the resource rates.

## Compacted influence at time travel

Each copy the loop completed is one **compacted influence** at time travel,
added to pending time travel's `compactedInfluence` beside the one-time story
compaction (see "Equipment" in `rebirth.md`). The player spends it on the
Confirm tab's Influence Equipment sub-tab, and time travel stays locked while
any compacted influence is unspent. This is the only place finished copies are
spent; nothing carries into the next loop. The Diviner's Staff costs 1 and can
be worn at most once (`maxCount`). The Aether Siphon costs 1 and has no limit,
so every copy past the first has somewhere to go once the avatar knows
`mana_knowledge`. Other compacted influence options are planned.

## Species

`faithEfficiency` is a species stat beside `manaSensitivity`, shown the same
way (Faith Efficiency in the stat tables and Lineage). A time travel never
rolls it. Lineage offers it once the avatar knows
`faith_production_knowledge`, at the same 5x price as Aether Efficiency.

| Species | Aether | Faith |
|---------|--------|-------|
| Human | 5 | 50 |
| Elf | 100 | 75 |
| Gnome | 75 | 100 |

A save written before the stat existed loads the catalog value.

## Known interactions

- The draw competes with the village 5 threshold (the live maximum of
  cultural and scientific influence) and with the Unknown and Muse monuments'
  influence sinks.
- The compactor competes with the shaman for the better species through the
  job priority order.
