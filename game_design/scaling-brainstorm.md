# Scaling brainstorm: influence gates, oil

Status: ideas only, nothing here is decided or built. The scaling ideas that
were built (village influence multiplier, monument N reading WI(N), the
influence sink per copy, Faith Power per copy, Temple Boost) are described in
`monuments.md` and `rebirth.md`.

## The open problem

**A WI wipe (a challenge that clears the history ring) doesn't slow the tech
climb.** A wiped loop can't afford later monument copies, but nothing on the
tech tree reads villages, monuments or influence. Villages gate FP, species,
trade partners and skills, and skills survive a wipe. A wiped player still
researches at full speed.

## Ideas

### Village-count / monument-count gates on techs
- A tech that needs N friendly villages or N monument types standing **this
  loop** (not a skill, since skills survive a wipe).
- Free in normal loops if each gate is at or below what a normal loop has by
  the time it reaches that tech. Keep every gate after first-rebirth content,
  so the ~1.5h loop 1 is untouched.
- Techs only, not buildings (Brian).

### Techs gated by an influence threshold
- "Hold X influence", not "spend X", so it doesn't compete with monument
  sinks. A finer-grained version of the village gates; probably covered by
  them.

## Oil and infused oil (Brian, space-age gate)

Space doesn't need straight oil.

- **Oil (raw):** produces nothing without at least one steam engineer manning
  the pumps. Building and storage silos cost lots of concrete and steel.
  - Riff: make "man the pumps" a steam engineer wrench target (reuses
    `boostPreferences`), so pumps take an engineer off his smith boost.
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
