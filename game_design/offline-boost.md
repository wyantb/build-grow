# Offline Time Boost

Real time the game did not run is banked and spent to run faster or to jump
ahead. The bank is `settings.offlineBank` (milliseconds); the catalog is
`src/data/offlineBoost.ts`, the engine owns the rules.

## The bank

- **Capped.** It holds at most `MAX_OFFLINE_BANK_MS`.
- **Real time, not progress.** It lives in the settings bundle, so time travel
  and a hard reset carry it over and a save keeps it. A save without it loads
  empty.
- **Accrual is 1:1** with real time, from three sources:
  - **Paused.** Every moment the clock is stopped, including the Time Travel
    view, accrues. The engine settles stopped time when it restarts, is read,
    saved or copied. A load restarts the stopped clock, so time paused before
    the load is not counted into the loaded world.
  - **Loading.** Any load (the autosave on page open, Load, an imported file)
    grants the time since the save was written. A missing, unreadable or future
    timestamp grants nothing. A paused game skips autosaves, so the pause that
    ended in a closed tab is granted by the next load and never counted twice.
  - **A late loop.** The loop runs at normal speed by counting how late each
    interval fired. A late interval runs the ticks it missed, so a backgrounded
    tab keeps real-time pace. A gap beyond `CATCHUP_MAX_MS` runs that much and
    banks the rest. Debug speeds and boosts skip the catch-up.

## Spending

Every tick processed while spending is paid from the bank: game time gained is
the bank spent times the conversion rate, and every rate is below 1.

- **Speeds** (`BOOST_SPEEDS`) run several ticks per interval, like the debug
  speeds, and override them while active. The boost ends itself when the bank
  cannot pay a full interval, and pausing ends it.
- **Jumps** (`BOOST_JUMPS`) process a fixed span of ticks at once. A jump is
  offered only when the bank covers all of it, and is refused while the Time
  Travel view holds the world.

## UI

A stopwatch beside the About & Credits button in the header opens a menu: the
banked time, the speeds, then the jumps. Unaffordable options are disabled.
