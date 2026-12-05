# Performance / multi-tick simulation plan

## How multi-tick simulation works today

- One tick = `stepTick()` in `gameEngine.ts`: generation, monuments, market, clamp, population growth.
  It never notifies subscribers.
- `runTicks(n)` loops `stepTick()` n times and calls `notify()` once. `update()` runs one tick and notifies.
- `start()` uses `window.setInterval` at 200 ms (5 ticks/s) and runs `tickMultiplier` ticks per interval
  (the debug speed picker: 5, 10, 25, 100, 1). The UI refreshes once per interval, not once per tick.
- There is no wall-clock catch-up. A backgrounded tab has its interval throttled by the browser, so
  game time is simply lost; reopening the tab does not replay the missing ticks. The `runTicks`
  doc comment describes this use case, but nothing calls it for catch-up yet.
- The pacing sim uses `runTicks(25)` between policy steps, so it is the same path.

## Measured cost (Node/vitest, pacing policy, seed 1, `ironAge` scope, notify has no listeners)

Cost of `runTicks` per 600 ticks (2 minutes of game at 1x):

| Game time | ms per 2 game-minutes | us/tick |
|-----------|----------------------|---------|
| 0-24 min  | 25-39                | 42-65   |
| 24-34 min | 39-61                | 65-100  |
| 34-40 min | 60-72                | 100-120 |

So ~2 min of gameplay costs about 30-70 ms of CPU, roughly 2-4k times faster than real time.
The cost rises with game progress (more jobs, buildings, techs). The full 40-minute run cost
0.8 s in `runTicks`. This excludes the UI mirror, which is paid once per notify.

## Conclusion

The engine is far from a bottleneck at 1x. At the debug 100x speed, 100 ticks per interval is ~10 ms
of engine work, still fine. A 2-hour offline catch-up (36,000 ticks) would cost roughly 2-4 s today
in one synchronous block, which would freeze the UI unless chunked.

## Possible follow-ups (not done, need Brian's call)

1. **Offline/background catch-up.** On `visibilitychange` (visible) or load, compute elapsed wall
   time and run `runTicks` in chunks (e.g. 500 ticks per `setTimeout`/`requestIdleCallback`),
   with a cap. Needs a design decision: should idle time count at all? Save would need a
   `lastSavedAt` timestamp (additive, no migration needed).
2. **Profile the per-tick hot spots** (`processResourceGeneration`, `getActiveGranters`, per-job
   tool boost lookups, `getMaxStorage`) with `node --cpu-prof` before optimizing anything; cost
   growth after minute 24 suggests per-job/per-tech scans that could be cached per tick.
3. **Run the sim in a Web Worker** if catch-up becomes large, so the main thread stays responsive.
4. **Measure the UI side.** The Solid mirror on notify at high multipliers is untested here and
   is the more likely cost at 100x.
