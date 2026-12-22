# Rocket

The rocket is a multistage *project* in the City Center (Projects tab): the
avatar's way off the world. Its defs live in `src/data/rocket.ts` (`ROCKET`,
`ROCKET.stages`), the read-only rules in `src/systems/rocket.ts`, the writes in
`GameEngine.processRocket`, `setRocketBuilding` and `launchRocket`.

## Unlocking

- **The tech.** `rocketry` (Fusion Age) needs `drill_oil`,
  `secure_energy_storage` and `steel_infuser` researched, and shows the project
  once researched (`ROCKET.requiresTechs`).

## Building

- **One switch.** The project has a single toggle (`WorldState.rocket.building`).
  On, it carries the rocket through every stage in order with no further clicks:
  when a stage reaches 100% the next one starts on the following tick, and the
  switch turns itself off only when the last stage finishes. Launch stays a
  manual action. Pausing by hand turns it off and keeps progress; turning it on
  again resumes at the first unfinished stage.
- **Order.** `ROCKET.stages` is the build order. Only the active stage (the first
  unfinished one) works; every later stage reads Locked.
- **Bill.** Each stage has a `cost` record: resources only, no influence sink and
  no World Influence. A step is `1 / MONUMENT_STEPS` of the stage's bill, so a
  stage is built 1% at a time like a monument.
- **Stepping.** While on, each tick that the stock covers one step's full bill
  the active stage's step is bought and deducted, one step per tick. An
  unaffordable step just waits: the switch stays on. Only resources named in the
  bill are checked or spent, so a resource like food may legitimately run low.
- **Storage.** The switch can only be turned on if storage can hold one step of
  every capped resource in the active stage's bill. If auto-advance reaches a
  stage whose step does not fit, the switch stays on and the stage reads
  Storage too small until storage grows.
- **Status.** Per stage: Locked, Done, Paused, Storage too small, Waiting for
  resources, Building.
- **Per-world.** Progress lives on `WorldState.rocket` and resets at time travel,
  like monuments and compaction. No job is involved, so there is no job warning.

## Screen

The Rocket section reads like a single monument: a header with an All stages button, a `Stage: x / y` line where the launch counts as the last stage
(`getRocketStageNumberState`), the current stage's whole bill (the per-1% step
bill is in that list's tooltip), and one progress-bar switch showing the current
stage's progress and status. Once every stage is built the same slot becomes the
Launch button, locked until the launch bill is held, and the list above it shows
that bill. The All stages dialog is the only place every stage is shown together, each
with its whole bill, progress and status, plus the launch bill, under the rocket's
description.

## Launch

After every stage is finished, the Launch action needs `ROCKET.launchCost` held
in stock (infused oil; Oil Tanks hold it), spends it, sets
`WorldState.rocket.launched` and fires the launch story beat
(`ROCKET.launchStoryTriggerId`, once ever). The launch grants the
`quest_for_power` skill (`ROCKET.launchSkillId`), which opens the Challenge
Loop, and completes the active challenge whose goal is the launch (see
`challenges.md`). It does not touch time travel itself.
