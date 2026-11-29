# Potential Research Chains

Ideas recorded here are not committed for implementation. They are sketches
to revisit when a tier needs filling out. Each chain mirrors the physical
production grammar (raw → manufactured → boost job) so it can reuse the
existing engine without new systems.

## Chain A: Drama — paper → plays → culture

A charisma-weighted production chain that gives the rebirth gene-roll
something to do with charisma and intelligence (currently near-dead stats:
only the chief and settler use them).

| Layer | Thing | Notes |
|-------|-------|-------|
| Input | paper | Already produced by paper makers |
| Manufactured | **plays** | Capped resource. Written by a Playwright job from paper |
| Building | **Theatre** | Grants Playwright slots; +plays storage |
| Job | **Playwright** | Consumes paper, produces plays. Stats: charisma / intelligence |
| Tech | **Drama** (~800 research) | Prereq: writing. Unlocks Theatre |
| Consumed | **culture** | Performers eat plays to make culture |
| Building | **Amphitheatre** | Grants Performer slots; +culture storage |
| Job | **Performer** | Consumes plays, produces culture. Stats: charisma / constitution |
| Tech | **Performance** (~1,000) | Prereq: Drama. Unlocks Amphitheatre |

Sinks (pick one or more):
- Rebirth heritage: culture banked at rebirth carries into the new world.
- Rites-style boost: culture consumed to lift all job rates a small %.

## Chain B: Faith — the temple chain

A wisdom-weighted chain. Shorter than drama: one building, one job, an
immediate sink.

| Layer | Thing | Notes |
|-------|-------|-------|
| Manufactured | **faith** | Capped resource. Produced by Priests from nothing (a fiat resource) |
| Building | **Temple** | Grants Priest slots; +faith storage |
| Job | **Priest** | Produces faith. Stats: wisdom / charisma |
| Tech | **Pantheon** (~700) | Prereq: hierarchy + writing. Unlocks Temple |

Sinks (pick one or more):
- Rites: a Priest consuming faith boosts all jobs a small % (the brazier
  `boosts` system with `resource: 'all'` — small engine extension).
- Blessings: faith consumed to improve the birth roll (touches
  `population.md`'s existing mechanic).

## What these are not

- Not a morale bar. There is no morale mechanic; the sinks are boosts and
  rebirth, not a happiness meter.
- Not plasmid farming. The rebirth-heritage sink reuses the existing
  rebirth flow in `rebirth.md`; it does not add a prestige-currency layer.
- Not religion-as-government. No civics tab, no theocracy. The temple is a
  production building, full stop.

## Open

- Gate or parallel? Should any of these be required for iron, or do they
  sit alongside it?
- Which sink first? Rites (cheapest, reuses boosts) vs birth blessings vs
  rebirth heritage (most interesting, touches rebirth state).
- Is an `abstract` resource category needed, or do these stay
  `metaphysical`? (See `bronze-to-iron-path.md` — Cultural Influence
  raises the same question there.)
