# Scaling brainstorm: influence, monuments, oil

Status: ideas only, nothing decided or built. Numbers are rough estimates from
debug-state deltas, not pacing-sim runs.

## The problems

1. **A WI wipe (a challenge that clears WI(1-5)) barely hurts.**
   - log10 has almost no range. `brian2RbReady` history (production 59.5k,
     science 167.7k) gives an accrual multiplier of 4.78 × 5.23 ≈ 25.
     `brian3Monu2`, with a 3M/4.4M loop on top, gives only ≈ 43. Any snapshot
     buys most of the multiplier, so a wipe costs about one loop of re-seeding.
   - The production boost (`log10(WI)/100`) is about +5% per step: not felt.
   - Nothing on the tech climb is gated by influence. Villages have no
     `unlocks`; they gate FP, species, trade partners and skills, and skills
     survive a wipe. A wiped player researches at full speed and only earns
     less FP.
2. **Monument copy 1 → 2 has no matching payoff.** Copy 2 is 4× materials and
   a 300k production-influence sink; it pays about +5% production, 5 housing
   and some slots (and needs Devotion 1). A new monument type's copy 1 is 1×
   and adds a whole ≈×5 accrual multiplier, so copy 2 is a dead branch.

## Baselines (from debug states)

| State | Time | Loop | Notes |
|---|---|---|---|
| brianNearMonu1 | 60 min | 1 | prod infl 11.7k |
| brianMonuDone1 | 98 min | 1 | sci 144k, cult 68k; v1 friendly, v2 discovered |
| brianRebirth1 | 105 min | 1 | sci 170k, cult 80k |
| brianRb2Monu2 | 58 min | 2 | Forge done at 58 min |
| brian2RbReady | 110 min | 2 | cult 9.52M (v3 at 9.5M), Unknown done at 104 min |
| brian3Monu2 | 99 min | 3 | cult 6.1M, v3 not yet friendly |

- End of loop 1: science ≈ 61/s, culture ≈ 28/s.
- From monuDone1, v2 (400k) is ≈ 70 min away (≈ 2h50 into the loop). Hard,
  but an overnight idle gets it: keep it that way.
- Loop 1 finish is gated by the Forge's 75k production-influence sink.
- v3 lands right at the end of loops 2 and 3; v4 (80M) is out of reach.

## Ideas

### Village-count / monument-count gates (recommended)
- Use the unused village `unlocks` hook (and a monument-count gate) on mid/late
  buildings and techs.
- Ties the wipe to the climb: a wiped loop reaches v2 ≈ 70 min after the
  loop-1 rebirth point instead of ≈ 60 min into a normal loop 2, and v3
  becomes unreachable.
- Free in normal loops: gates at ≤ v3 / ≤ 2 monuments are already open in
  `brian2RbReady`. Keep gates after first-rebirth content so the ~1.5h loop 1
  is untouched. Gates at v4 / monument 3 define loop 3 pacing.

### Techs gated by an influence threshold
- "Hold X influence", not "spend X", so it doesn't compete with monument
  sinks. A finer-grained version of the village gates.

### Monument N reads WI(N)
- The Forge reads WI(1), the Unknown WI(2), the Muse WI(3), ...
- After a wipe the Forge recovers in 1 loop, the Unknown in 2, the Muse in 3:
  a staged climb back.
- `brian2RbReady`: no change (the Unknown only runs 6 minutes there).
- `brian3Monu2`: the Unknown reads loop 1's 168k instead of 4.4M (log 5.2 vs
  6.6); multiplier ≈ 43 → ≈ 34, influence ≈ 20% slower in loop 3; v3 may slip
  a little past the loop-3 end.

### Ring-depth term (alternative to WI(N))
- ×1.25 accrual per filled ring slot: ×1.25 loop 2, ×1.56 loop 3, ≈ ×3 at 5
  deep. A wipe then costs 5 loops of ramp.

### Bigger production boost
- `log10(WI)/10` instead of `/100`: ≈ ×1.5 per step. Reads prior loops, so
  loop 1 stays ×1. Mostly speeds loop 3+, since copy 2 lands late in loop 2.
  Also gives copy 2 a real payoff.

### ×2.5 new influence per friendly village (Brian)
- World-based, so a wipe doesn't touch it: it softens the wall rather than
  making the wipe bite, but makes v3/v4 reachable.
- If v1 counts: hits at about minute 5 (v1 needs 50). Loop 1 influence ≈ 2.5×
  faster; first rebirth could slip from ≈ 98 to ≈ 75 min, and monuDone1's v2
  from ≈ 70 to ≈ 28 min. Breaks both pacing goals.
- If it starts at v2: loop 1 untouched. Loop 2 v3 ≈ 85-90 min instead of 110;
  v4 at the loop-2 end or early loop 3 (roughly the gnome plan). v3/v4
  thresholds likely need ×3-4. Milder ×1.6-2 per village is safer.

### Monument costs
- Flatter material ladder (1, 2, 3, 5, 8): copy 2 ≈ 50 min of income instead
  of ≈ 100, sink 150k.
- Materials scale as today, influence steeper (Brian): loop influence grows
  ≈ 50× per loop (production ≈ 65k → 3.1M), so ≈ ×10 per copy (75k, 750k,
  7.5M) lands each copy at about one loop's growth. Pairs well with FP per
  copy: FP per loop ≈ copies per loop. Doesn't fix the 4× material gap alone.
- Give copy 2 an FP (≈ a third of a normal loop's take): a payoff, not just a
  price cut.

## Oil and infused oil (Brian, space-age gate)

Space doesn't need straight oil.

- **Oil (raw):** produces nothing without at least one steam engineer manning
  the pumps. Building and storage silos cost lots of concrete and steel.
  - Riff: make "man the pumps" a steam engineer wrench target (reuses
    `boostPreferences`), so pumps take an engineer off his ≈ 2× smith boost.
- **Infused oil (manufactured):** oil only burns when infused with aether +
  influence (to stabilize).
  - Decay based on influence. Riff: key it to history, e.g.
    `decay = base / log10(WI(1))` clamped, not to the live stock, so spending
    influence on infusion doesn't raise decay, and a wiped player's oil leaks.
  - Soft-exponential infusion cost. Riff: scale with how full infused-oil
    storage is (cheap to top up, expensive to stockpile). With decay, that
    sets a natural sustainable level and avoids a worsening idle plateau.
  - Aether comes from the shared world pool, so infusion competes with the
    shamans' district boost.
- More riffs:
  - Stabilize with magical influence (aether decay → magical influence, not
    built yet). The Monument of the Arcane's WI then makes oil leak less.
  - Infuse only on aether pulses; buffer tanks become worth building.
  - Launch as a 1%-step monument-style project eating infused oil per step;
    decay means building toward a launch window, not stockpiling.
  - Lore: raw oil is inert here like the failed electricity demos; the avatar
    learns aether "wakes" it. Another failure beat before success.

## Current ranking (Claude)

1. Monument N reads WI(N) (almost free).
2. Oil / infused oil as the main space-age gate, keyed to WI history.
3. Village-count / monument-count / influence-threshold gates.
4. Steeper influence costs with FP per copy, plus a flatter material ladder.
5. ×2.5 per village only from v2, milder, after threshold rebalance.
