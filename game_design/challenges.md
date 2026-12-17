# Challenges

Status: ideas only, nothing here is decided or built. Challenges are the
game's main long-term lever: a repeatable loop with a rule changed, a goal,
and a reward that survives. Every number below is a placeholder.
// TODO BRIAN: every count, percentage and reward here is a placeholder.

Each challenge lists its **Type** (what the loop resets), **Restrictions**,
**Goal**, **Limit** (how many times it can be cleared) and **Reward**.
Rewards read as permanent bonuses, so the per-completion bonus is small and
the last completion of a sequence pays extra.

## Shared rules

- **A standard challenge reset** clears World Influence from prior loops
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

## Plain Rebirth Challenge (PBC)

Type: Standard challenge reset.
Restrictions: None.
Goal: reach space, once again!
Limit: 10 repeat count.
Reward: +1% manufactured resource production per challenge completed.
Doubled upon hitting the 10th completion.

## Restricted Pop Challenge

Type: Standard challenge reset.
Restrictions: a population cap of 100 lives, then 90, 80 and so on down to
10, then 5.
Goal: reach space under the cap.
Limit: one completion per cap step, in order.
Reward: big reward at the end of the sequence; bonus is increased housing.
// TODO BRIAN: per-step reward and the final housing bonus.

## Great Influence Challenge

Type: Standard challenge reset.
Restrictions: None beyond the reset.
Goal: reach the influence target.
Limit: unlimited runs. The World Influence required to clear it rises 10x
each time.
Reward: // TODO BRIAN: reward per clear, open.

## Sparse Aether Challenge

Type: Standard challenge reset.
Restrictions: only humans can be born. Only the rural district functions
without a shaman boosting it. The shaman boost can cause lowered
productivity, scaled by the low efficiency.
Goal: // TODO BRIAN: goal open (reach space, or an aether threshold).
Limit: a series.
Reward: each completion boosts human aether efficiency; a skill or unlock at
the end of the series.
