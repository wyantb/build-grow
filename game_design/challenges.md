# Challenges

Status: the Plain Rebirth Challenge (the Basic Restart Challenge) and the
Research Surge Challenge are built (`CHALLENGES` in `src/data/challenges.ts`);
every other challenge below is ideas only. Challenges are the game's main long-term lever: a repeatable loop
with a rule changed, a goal, and a reward that survives. Every number below is
a placeholder.
// TODO BRIAN: every count, percentage and reward here is a placeholder.

Each challenge lists its **Type** (what the loop resets), **Restrictions**,
**Goal**, **Limit** (how many times it can be cleared) and **Reward**.
Rewards read as permanent bonuses, so the per-completion bonus is small and
the last completion of a sequence pays extra.

Misc reward ideas:
allow temple boost to affect aetheric jobs (series; acts as increase on each job's COEF)
unlock a new species (species will start getting FP buys to multiply against their stat base)

## Shared rules

- **A standard challenge reset** (the `reset` type) clears World Influence from prior loops
  (the history ring), aether crystals and compacted influence. Skills, Faith
  Power and species survive, as in any time travel. A wiped player has no
  accrual multiplier and no staff, so the climb is slower by itself.
- **Village and monument tech gates** (on by default in a challenge, a
  challenge may bypass them; never part of the core climb). A tech can need N
  friendly villages or N monument types standing *this loop*, not a skill,
  since skills survive a wipe. Techs only, not buildings. In the story: these
  techs need *people*, not knowledge. Villages lend hands and expertise
  (guides, tinkerers, craftsmen); monuments lend nerve (the people only
  attempt audacious work while standing temples say the gods back it).
  - Professional Explorers needs village 3 friendly.
  - Steam Engine needs 2 monument types standing.
  - Optimized Coal (or Steam Steel) needs the Gnomes friendly.
  - Engine sketch: `requiresFriendlyVillages` / `requiresMonumentTypes` on
    techs next to `requiresSkills`, checked only while a challenge enables
    the rule, plus a lock reason on the research tab.
- A tech gated on "hold X influence" (not "spend X", so it does not compete
  with monument sinks) is a finer version of the village gates; probably
  covered by them.
- Monument chains tied to challenge series (planned monuments in
  `monuments.md`): the Arcane (aether), the Trader (commerce), the Mystic
  (faith). A military monument is only a maybe.

## How challenges work (built)

- **Defs.** A `ChallengeDef` names its `tab` (its type, `CHALLENGE_TABS`:
  `reset` or `infinite`), its `goal`, its `limit` and its `reward`. A goal is
  `launchRocket` or `acquireResearch`. An `infinite` challenge has an
  unbounded limit.
- **Types.** A `reset` challenge starts under the standard challenge reset. An
  `infinite` challenge does not clear anything: World Influence history,
  aether crystals, the aether floor, equipment and compacted influence carry
  as in a normal loop, so unallocated compacted influence blocks its start
  like a normal Loop.
- **Starting.** With the `quest_for_power` skill (granted by the rocket
  launch, see `rocket.md`), or while a challenge is active, the Time Travel
  view shows a top-level Challenge tab beside Loop. With no challenge active
  it shows a tab per challenge type that has challenges (Reset, Infinite),
  and under the chosen type a tab per challenge, the first selected. The
  chosen challenge's description, goal, completions out of limit and reward
  show inline above a Select Challenge button; switching type reselects the
  type's first challenge. The button opens a dialog with the same details and
  the species allocation (the one the Loop tab uses), so the people can be
  reviewed
  before going. The dialog's Start button is enabled once every life is placed.
  A challenge start is `confirmRebirth(challengeId)`: the ordinary time travel
  (same composition), under the standard challenge reset for a `reset`
  challenge. Equipment and the aether floor are not bought under a reset, so
  unallocated compacted influence does not block it.
- **Active challenge.** `prestige.activeChallenge` outlives the world. A
  normal Loop keeps it; the Challenge tab hides its choices while one is
  active.
- **Completion.** When the goal is met (the rocket launches, or the loop's
  research acquired reaches the target) the challenge's completion count in `prestige.challengeCompletions` goes up, the challenge
  ends and no story beat fires. A challenge at its limit cannot be started.
- **Cancelling.** From the Time Travel view or the City Center, after a
  confirm dialog, `cancelChallenge()` ends the active challenge with no
  completion and no reward, and leaves the world as it is. Regular loop rules
  apply again.
- **Production reward.** `getChallengeMultiplierState` reads each completion
  as `reward.perCompletion` on the reward's resource category, and the
  completion that reaches the limit multiplies the whole bonus by
  `reward.limitMultiplier`. It is a multiplier on production only, applied
  with the engine's per-resource production multipliers, so it multiplies with
  Faith buys and every other boost. Job tooltips show it as its own
  "challenges" line. It applies to `manufactured` resources only: the
  `aetherManufactured` infuser outputs get no challenge bonus.

## Plain Rebirth Challenge (PBC)

Built as the Basic Restart Challenge (`basic_restart`, type `reset`).

Type: Standard challenge reset.
Restrictions: None.
Goal: reach space, once again!
Limit: 10 repeat count.
Reward: +2% manufactured resource production per challenge completed.
Doubled upon hitting the 10th completion.

AI Ideas: Let each completion also lower the research cost of one era a little, so ten clears feel like mastery of the whole tree rather than only a production bump. Pace the clears with a par time (reach space in under X hours) and give a small bonus for beating it, so repeat runs have a reason to be tighter.

## Research Surge Challenge

Built as `research_surge`, type `infinite`.

Type: Infinite; nothing is cleared (World Influence history, aether
crystals, equipment and compacted influence carry).
Restrictions: None.
Goal: acquire a target amount of research within one loop. Research counts
as it is produced, overflow past the storage cap included
(`WorldState.researchAcquired`, zeroed by every new world). The target is the
goal's `amount`, times `scalePerCompletion` for each completion so far.
Limit: unlimited.
Reward: a production bonus per completion on one resource category.
// TODO BRIAN: the scaling per completion and the reward are placeholders.

## Restricted Pop Challenge

Type: Standard challenge reset.
Restrictions: a population cap of 100 lives, then 90, 80 and so on down to
10, then 5.
Goal: reach space under the cap.
Limit: one completion per cap step, in order.
Reward: big reward at the end of the sequence; bonus is increased housing.
// TODO BRIAN: per-step reward and the final housing bonus.

AI Ideas: Pay a small housing bonus (+1 per Hut, say) at every third step, with the full multiplier on the final 5-person run. Cap the species roster at the cap size, so the 5-person run forces the player to pick their five best species and jobs. A completed run could also unlock a skill that keeps one worker per job productive while housing is short.

## Great Influence Challenge

Type: Standard challenge reset.
Restrictions: None beyond the reset.
Goal: reach the influence target.
Limit: unlimited runs. The World Influence required to clear it rises 10x
each time.
Reward: // TODO BRIAN: reward per clear, open.

AI Ideas: Make the target read total World Influence at the end of a loop, starting at one monument copy and rising 10x per clear. The reward could be a permanent bump to the influence accrual multiplier (+2% per clear), which feeds the next attempt and so rewards the player who keeps going. Keep a soft ceiling by letting the reward shrink in log terms, so the tenth clear is not worth ten times the first.

## Sparse Aether Challenge

Type: Standard challenge reset.
Restrictions: only humans can be born. Only the rural district functions
without a shaman boosting it. The shaman boost can cause lowered
productivity, scaled by the low efficiency.
Goal: // TODO BRIAN: goal open (reach space, or an aether threshold).
Limit: a series.
Reward: each completion boosts human aether efficiency; a skill or unlock at
the end of the series.

AI Ideas: The goal could be to hold a target aether captured per second for a full day, with the target rising each clear. It teaches the aether pool without a species crutch. The final reward could be the skill that unlocks the next step of the aether chain (the one Village 5 hints at), so this series is the in-world proof the avatar can work aether with plain humans.

----------

# (AI)
# Capstone challenges

These are meant to be very hard: each assumes most or all of the challenges
above are already done, because the rules strip away the boosts those
challenges award. Each one unlocks one of the planned monuments from
`monuments.md`.
// TODO BRIAN: numbers, limits and rewards below are all guesses.

## The Arcane Ascent (unlocks the Monument of the Arcane)

Type: Standard challenge reset.
Restrictions: Sparse Aether rules, plus no shamans at all; only diviners and
syphons draw aether. Every permanent aether boost earned elsewhere is off.
Goal: sustain a target aether captured per second while building a Mana
Syphon (see the aether brainstorm) without finishing it.
Limit: 3 clears, with the target tripling each time.
Reward: unlocks the Monument of the Arcane, whose Pulse scaling reads
aetheric influence.

AI Ideas: Needs the Sparse Aether series for the humans-only aether skill and
the Great Influence series for the accrual multiplier, or the target is out
of reach. The twist is holding the syphon at one step short of the breach for
the whole run, so every extra aether is a temptation.

## The Merchant Prince's Gauntlet (unlocks the Monument of the Trader)

Type: Standard challenge reset.
Restrictions: no gold income from jobs, only the market; merchant trade
positions are capped at the number of friendly villages; prices swing wider
each in-game year.
Goal: finish the market tech chain and accumulate a large gold hoard
without letting any resource sit at zero for a whole season.
Limit: 5 clears, with the hoard target rising 10x per clear.
Reward: unlocks the Monument of the Trader, a commerce monument that
reads production influence.

AI Ideas: Pair it with the Restricted Pop series, since a small population
forces fewer, better trades. The hard part is a market that punishes the
canonical sell-everything policy, so a player has to plan trade holds.

## The Mystic's Vigil (unlocks the Monument of the Mystic)

Type: Standard challenge reset.
Restrictions: Faith Power is frozen at zero, every monument copy costs the
next copy's resources up front, and no village will reach friendly status.
Goal: complete every monument type at least once in a single loop.
Limit: 3 clears.
Reward: unlocks the Monument of the Mystic, a faith monument that reads
cultural influence.

AI Ideas: This is the one that asks for everything: the accrual multipliers
from Great Influence, the housing from Restricted Pop, and the aether pulse
from the Arcane Ascent. Treat a clear as the proof of mastery rather than a
repeatable grind.

## The Warlord's Reckoning (maybe; unlocks the Monument of the Warrior)

Type: Standard challenge reset.
Restrictions: a military upkeep resource that grows each season and eats
food and gold; no friendly villages.
Goal: survive a fixed number of years against the upkeep while still
reaching space.
Limit: 1 clear.
Reward: unlocks the Monument of the Warrior, if the game ever adds one.

AI Ideas: Only worth building if combat arrives for some other reason, since
the game has no military system. If it never does, drop this entry and let
the Mystic's Vigil be the last capstone.
