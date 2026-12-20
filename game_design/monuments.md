# Monuments

A monument is a huge structure built **1% at a time** from the City Center
tab. Each monument type has copies; every finished copy grants bonuses and
sinks a slice of one World Influence component. Building the first monument
is what opens the time travel (see `rebirth.md`).

## Unlocking

- **The skill.** *Discovering* village 2 (not befriending it) grants the
  avatar the `faith_instinct` skill. Lore: meeting this people makes you
  wonder whether faith is real in this universe, and whether it is good to be
  king. Skills are permanent (see "Skills" below).
- **The tech.** `monuments` needs the skill **and** `astronomy`. Village 2 does
  not need the Observatory building: astronomy grants the geo-knowledge that
  reveals it. Techs that come after the classical era sit after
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
- **Target.** Each monument has a target: the finished-copy count its build
  runs up to (`MonumentProgress.target`, per world). Turning the build on with
  no target, or one at or below the finished copies, sets it to `completed + 1`.
  A target set in advance makes the build carry on from copy to copy, with the
  toggle staying on, until the count is reached; then the target clears and the
  toggle goes off. A copy that finishes short of the target also turns the
  toggle off (keeping the target) when storage cannot hold the next copy's
  step. Pausing keeps the target; an unaffordable step just waits. A target at
  or below the finished copies clears. The settable maximum is the largest
  count whose every remaining copy still fits in storage: each copy's 1% step
  of every capped resource must fit in the current cap plus the `storageBonus`
  the lower copies of that type would add (influence sinks are not capped and
  are ignored). When even the next copy's step does not fit it equals `completed`, so
  no target is on offer. The City Center shows a text box with a dropdown
  beside the Built count (empty reads "next"); the dropdown lists every count
  from `completed + 1` to the maximum, typing any whole number also works, and
  the field is disabled when nothing is on offer.
  The target is per world and resets on time travel.
- Progress on an unfinished copy grants **nothing**. Bonuses apply only to
  finished copies.
- Every finished copy of every monument also houses 5 people
  (`MONUMENT_HOUSING`), counted in the population cap and the housing
  breakdown.
- Monument progress is per-world: it resets with the world on time travel.

## Cost

The Nth copy (0-based) of a monument type costs `base × multiplier(N)` in
resources, where the multiplier is `fib × 2` with a cheaper first copy:
`1, 4, 6, 10, 16, 26, 42, 68, 110, ...`. The influence sink scales much
harder: `base × 100^N` (the Forge sinks 75k, then 7.5M, then 750M production
influence; `MONUMENT_INFLUENCE_COPY_MULTIPLIER`). Later copies are paid for
with the accrual multipliers, so a loop without history (a first loop, or one
that wiped it) can build first copies but not much past them. The base bill is
a monument-type constant sized to roughly 25 minutes of net income in a strong,
dedicated save (see the `brianNearMonu1` debug state). One step is `1/100` of
the copy's bill.

The bill includes the influence sink: a World Influence component named by the
monument, deducted at the same time as the other resources. (The Forge sinks
`production_influence`.) Sinking influence lowers the world's live World
Influence, and so the snapshot taken at time travel.

## Faith Power

A monument type grants **1 Faith Power** at its 1st, 2nd, 5th, 10th, 15th,
... (every 5th after the 2nd) completed copy, counted **per type**. The
Faith Power is banked on `prestige.faithPower` at completion.

## Stories

A monument type may name `firstBuildStoryTriggerId` (fired the first time any
step is bought, **first ever**) and `firstCompleteStoryTriggerId` (first time a
copy completes, first ever). Both dedupe against the surviving story log. Only
only the first monument sets them, and both still use their story id as text. All story text
lives in `src/data/story.ts`.

## World Influence boosts

Each monument type themes one influence (the Forge: production) and reads one
loop of its history, set by its `historyLookback`: the Forge reads `WI(1)`, the
latest loop's snapshot; the Unknown `WI(2)`, the loop before that; the Muse
`WI(3)`. A monument with no snapshot that far back reads 0. So after a loop
with no history (a first loop, or one that wiped it), the Forge's effects come
back one loop later, the Unknown's two, the Muse's three. Below, `WI` is that
snapshot. The effects unlock as copies finish. Two of them also need levels of
the **Monument Devotion** Faith buy (each monument has its own; the Forge's is
Forge Devotion; see `rebirth.md`):

- **1st finished copy: the accrual multiplier.** Overflow that becomes new
  influence, **of every type**, is multiplied by `clamp≥1(log10(WI))`. It is
  flat: more copies add nothing. A monument reads its own influence but its
  effect is universal. No Faith buy needed. Friendly villages multiply it
  further (see `rebirth.md`, "Influence accrual multiplier").
- **Every finished copy + Devotion level 1: a Temple Boost slot.** Each
  finished copy of a monument whose Devotion level 1 is owned is one slot.
  The player assigns a slot to one job on the Jobs tab, and that job's
  production (every resource it produces, not its consumption) is multiplied
  by `clamp≥1(1 + log10(WI) / 25)`: x1.19 at a WI of 60k, x1.26 at 3M. A job
  holds at most one slot; giving it another moves the old one back to
  unassigned. Pure boosters (the smiths, the steam engineer, the librarian,
  anything with no production of its own) cannot be boosted, and neither can
  the shaman, the oil and steel infusers or the crystallizer (`noTempleBoost` on the job): their output is
  set by the aether they capture. Such a job is refused at assignment, and a
  saved slot pointing at one is ignored: it boosts nothing and counts as
  unassigned. Assignments
  outlive the world (`prestige.templeBoostTargets`, by monument and slot), so
  when a copy is rebuilt in a later loop its slot goes straight back to the
  job it had.
- **3rd finished copy + Devotion level 2: the cap bonus.** Each
  resource whose overflow feeds the monument's influence type and is
  **capped** (overflowing its cap this tick) adds `copies × log10(cap)`
  influence **per second**, before the accrual multiplier. It is a flat add,
  needs no time travel history, and counts only copies of monuments that read the
  influence the resource feeds (the Forge counts for raw and manufactured
  resources; research feeds scientific influence, which a future monument
  would theme). A source that co-produces its influence and sits at its cap
  at the start of the tick adds it to that co-produced influence instead:
  plays, discourse and manuscript always, and raw and manufactured resources
  once the Production Influence Faith buy is owned. A resource that is not
  capped adds nothing. A higher storage
  cap raises the bonus, logarithmically.

TODO: the 4th Forge copy gets its own production effect, locked behind the
3rd copy / Forge Devotion level 2.

With no copy, no history that far back, or `WI ≤ 10` a Temple Boost slot is
x1. It reads prior loops, so it is x1 in the first life; the cap bonus works from
the first life once unlocked. The City Center shows each slot's live values and
which `WI(n)` it reads and, when locked, whether a finished copy or a Devotion
level is missing, in the info (i) icon beside the temple's name, along with its
flavor text. The resources panel shows one `WI(N)` row per loop that a monument in use reads
(built, being built, or with its techs researched), plus `WI(1)` whenever it is
above 0. Each row sums that loop's snapshots, and its tooltip lists the
per-type amounts and the monuments that read it. A loop with nothing recorded
shows no row.

**The Temple Boost column.** Once any monument has a finished copy, the
job table (Jobs tab and resource tabs, header `Job | Temple Boost (x available) | Workers`, x being the unassigned slots)
has a Temple Boost column. Each row's cell is a select-style button: `None`
with no slot on the job, or the temple and multiplier (`Forge 1.24x`); a job
that cannot be boosted shows `n/a`. See `ux_design/general-ui.md`, "Job table". Clicking it
opens a list of every slot, as `Forge - 1.24x - Unassigned` or `Forge - 1.24x
- Paper Maker`; picking a slot moves it to this job, and picking the slot the
job already holds unassigns it. A job that cannot be boosted lists one disabled
"Cannot be boosted" item. While any slot is unassigned, the Jobs tab shows the
warning icon, and its tooltip adds a divider and a line counting the unassigned
slots.

## Skills

`src/data/skills.ts` is the catalog (`id`, `name`, `description`, optional
`hidden`). The save holds `prestige.skills: string[]`, which survives time
travel. The time travel view's Avatar tab lists the known skills, except
the hidden ones.

**Hidden skills.** A skill marked `hidden: true` gates techs and Faith buys
like any other skill; its only difference is that no player-facing skill list
shows it (the Avatar tabs, and the header's avatar button, which appears only
once the avatar has a visible skill).

**Starting skills.** `STARTING_SKILL_IDS` names the skills the avatar knows
from the very first world: a new game starts with them, every debug state
lists them, and loading a save that lacks one adds it. Today the only one is
`research_skill` (hidden), which gates Paper Making.

Village 2's discovery grants
`faith_instinct`; a village names the skill it grants on discovery with
`grantsSkill`. Village 3 grants `mana_instinct` when it turns *friendly*,
named with `friendlyGrantsSkill`; village 4 (Per-Thoth) grants
`faith_production_knowledge` the same way; village 5 (Srivijaya) grants
`mana_knowledge` the same way. The **first
finished copy** of a monument grants the skill it names with `grantsSkill`
(the Forge: `inspiring_faith`, which gates `coal_mining`). A save that
discovered village 2 is granted `faith_instinct` on its next tick, and one
with a friendly village 3 is granted `mana_instinct` the same way.

A tech can grant a skill too: researching Electricity grants the hidden
`electric_useless`. A hidden skill is granted without a story log entry, so
it stays out of sight entirely.

## Catalog

### Temple of the Grand Forge

Production influence sink. Per finished copy:

- 1st copy: production influence accrual multiplier; with Devotion 1, every copy is a Temple Boost slot; 3rd (with Devotion 2): the cap bonus.
- +2500 research cap.
- +1250 storage for wood, stone, food, copper, tin, iron ore and coal.
- +2 `bronze_caster` and +2 `iron_caster` job slots, on top of the kilns and
  smelters.

Base bill (the first copy): 4100 concrete, 4800 iron, 4800 bronze, 1600 glass,
75000 production influence (sized from about 25 minutes of net income in a played-out
save). A 1% chunk of glass stays at or under 35 (16 for copy 0).

### Temple of the Unknown

Scientific influence sink. Per finished copy: the same World Influence slots
as the Forge (its Devotion is Unknown Devotion), reading scientific
influence; +2500 research cap.

Base bill (the first copy): 54000 clay, 10700 concrete, 2900 glass, 400000
research, 5000 manuscript, 85000 scientific influence. Sized from about 20
minutes of net income in the `brian2VictorianDone` debug state, with manuscript
at an assumed 4.52/s. It is meant to compete with research spending and the
other sinks. Placeholder: the research_lab tech gate, the storage bonus and the
Devotion costs.

### Temple of the Muse

Cultural influence sink, revealed by the `artisans` tech. Per finished copy: the
same World Influence slots as the other temples (its Devotion is Muse
Devotion), reading cultural influence; +1 artist, sculptor and artisan slot;
+500 plays and +150 painting, sculpture and curios storage.

Base bill (the first copy): 23500 plays, 4000 painting, 4000 sculpture, 11500
concrete, 2500 glass, 2500 curios, 10000000 cultural influence. The
non-influence lines are sized from about 20 minutes of net income (concrete
9.78/s, glass 2.19/s, plays 19.9/s, painting 3.48/s, sculpture 3.47/s, curios
2.23/s). Placeholder: the influence sink, the storage bonus, the job slots and
the Devotion costs (13 and 20 Faith Power).

More monuments are planned, at minimum one themed per influence.

### Later/planned

of the Arcane, for aether (challenge chain)
of the Trader, for commerce (challenge chain)
?of the Warrior, for military? (evil uni challenge chain, or leviathon battle)
?of the Mystic, for faith? (chellenge chain)
