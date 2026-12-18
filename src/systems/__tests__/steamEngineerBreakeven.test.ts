import { describe, expect, it } from 'vitest';
import { JOBS } from '../../data/jobs.js';
import { EMPTY_RESOURCE_BASE, RESOURCES, RESOURCE_DISPLAY_ORDER } from '../../data/resources.js';
import type { Resource } from '../../types/worldState.js';
import GameEngine from '../gameEngine.js';
import { buildDebugState } from '../../utils/debugState.js';

/**
 * A review aid, not a correctness test: for each job the steam engineer can
 * power, how many elf-staffed workers of that job it takes before one
 * engineer pays for itself.
 *
 * The world is the `brian3RbReady` debug state (its elf stats, researched
 * techs and tool boosts). Every job is emptied, then N elves work the target
 * job beside zero or one steam engineer powering only that target. The
 * engine's own `getTickRates` prices both worlds; the difference, summed as
 * rate * baseFactor, is the engineer's net value. That difference holds the
 * extra output, the extra consumption the boost brings (`consumptiveBoost`)
 * and the engineer's own coal and steam parts upkeep.
 *
 * Three worlds are priced. `isolated` empties every other job, so only the
 * target job and the engineer work. `saved` keeps every other job staffed as
 * the save has it (the smiths, the supply administrator and any other
 * booster), so the engineer's boost stacks on the boosts the job already has.
 * `saved shaman` is `saved` with the shamans boosting the Metalworks.
 *
 * Two upkeeps are priced. The first target costs the engineer's full upkeep.
 * A marginal case starts from an engineer already powering another target
 * (its job running) and adds this one, which costs the engine's per-extra-
 * target share of the base upkeep (`consumptionPerExtraTarget`). Both are kept
 * in the snapshot for each world. The boosters' own upkeep is the same with
 * and without the engineer, so it cancels in the difference. Stocks are set
 * huge, so every job stays funded.
 *
 * When a rate or a baseFactor changes on purpose, update the snapshot
 * (`npx vitest run -u steamEngineerBreakeven`) and review the diff.
 */

const ENGINEER = 'steam_engineer';
const WORLDS = ['isolated', 'saved', 'saved shaman'] as const;
// The district the save's shamans boost is pinned per world, so the numbers do
// not depend on which district the debug state happened to hold. `saved` has
// the casters and the steelworker outside the boosted district; `saved shaman`
// boosts the Metalworks, where they sit. `isolated` staffs no shaman.
const SHAMAN_DISTRICT = { isolated: 'Research District', saved: 'Research District', 'saved shaman': 'Metalworks' } as const;
// The engineer's consumption is scaled by `1 + extra * (targets - 1)`, so a
// target added to one already powered costs `extra` of the base upkeep
// (`targetConfig.consumptionPerExtraTarget`), which is the marginal cost.
const UPKEEPS = [
  { label: '1x engineer consumption (first target)', marginal: false },
  { label: `${JOBS[ENGINEER]?.targetConfig?.consumptionPerExtraTarget ?? 0}x marginal engineer consumption (added as a further target)`, marginal: true },
] as const;
// A marginal case starts from an engineer already powering a baseline target
// (the first other target in catalog order) whose job is running. The
// baseline job is the same in both priced worlds, so its gain cancels.
const BASELINE_ELVES = 10;
interface Mode {
  world: (typeof WORLDS)[number];
  marginal: boolean;
}

const engineerByTech = JOBS[ENGINEER]?.boosts?.byTech ?? {};
const jobsOf = (techId: string): string[] => {
  const targets = engineerByTech[techId] ?? [];

  return Array.isArray(targets) ? targets : Object.keys(targets);
};
// A target with a rate of 0 only lets a job work (the oil driller); it is not a boost to price.
const TARGETS = Object.keys(engineerByTech).flatMap((techId) =>
  jobsOf(techId).map((jobId) => ({ techId, jobId })),
).filter(({ techId, jobId }) => ((engineerByTech[techId] as Record<string, number>)[jobId] ?? 0) > 0);

/**
 * The engine's per-tick rates with `elves` elves on the target job. The
 * engineer powers the target (`withTarget`) and, in a marginal case, the
 * baseline target as well.
 */
const rates = (mode: Mode, techId: string, jobId: string, elves: number, engineers: number, withTarget: boolean): Resource => {
  // A scalar set on `getState()`'s copy would not reach the engine, so the
  // district goes on the world before the engine takes it.
  const world = buildDebugState('brian3RbReady');
  world.shamanDistrict = SHAMAN_DISTRICT[mode.world];
  const engine = new GameEngine(world);
  const state = engine.getState();
  const baselineTech = mode.marginal ? Object.keys(engineerByTech).find((t) => t !== techId) : undefined;
  const baselineJobs = baselineTech ? jobsOf(baselineTech) : [];
  for (const job of Object.values(state.jobs)) {
    if (mode.world !== 'isolated' && job.id !== jobId && job.id !== ENGINEER) {continue;}
    job.workers = 0;
    job.species = {};
  }
  if (mode.world === 'isolated') {
    for (const baseline of baselineJobs) {
      state.jobs[baseline]!.workers = BASELINE_ELVES;
      state.jobs[baseline]!.species = { elf: BASELINE_ELVES };
    }
  }
  for (const key of RESOURCE_DISPLAY_ORDER) {
    state.resources[key] = 1e9;
  }
  const target = state.jobs[jobId]!;
  target.workers = elves;
  target.species = { elf: elves };
  const engineer = state.jobs[ENGINEER]!;
  engineer.workers = engineers;
  engineer.species = engineers > 0 ? { human: engineers } : {};
  for (const other of Object.keys(engineerByTech)) {
    engine.setBoostTarget(ENGINEER, other, (other === techId && withTarget) || other === baselineTech);
  }

  return engine.getTickRates();
};

/**
 * What the engineer changes, per resource, with `elves` on the target job.
 * A first-target case compares no engineer with one engineer. A marginal case
 * compares an engineer powering only the baseline target with one powering
 * the baseline and this target.
 */
const engineerDelta = (mode: Mode, techId: string, jobId: string, elves: number): Resource => {
  const on = rates(mode, techId, jobId, elves, 1, true);
  const off = rates(mode, techId, jobId, elves, mode.marginal ? 1 : 0, !mode.marginal);
  const delta = { ...EMPTY_RESOURCE_BASE };
  for (const key of RESOURCE_DISPLAY_ORDER) {
    delta[key] = on[key] - off[key];
  }

  return delta;
};

const value = (delta: Resource, sign: 1 | -1 | 0 = 0): number =>
  RESOURCE_DISPLAY_ORDER.reduce((sum, key) => {
    const part = delta[key] * RESOURCES[key].baseFactor;

    return sign === 0 || Math.sign(part) === sign ? sum + part : sum;
  }, 0);

const round = (n: number): number => Number(n.toFixed(3));

describe('steam engineer breakeven snapshot', () => {
  describe.each(WORLDS.flatMap((world) => UPKEEPS.map((u) => ({ world, ...u }))))('$world world, $label', ({ world, marginal }) => {
    const mode: Mode = { world, marginal };
    it.each(TARGETS)('$jobId: elves needed for one engineer to pay off', ({ techId, jobId }) => {
      expect.assertions(5);
      // The engineer's net value is linear in the elves on the job: a fixed
      // upkeep U (its coal and steam parts) plus a constant gain g per elf.
      // Both come from the engine's rates, at 0 and 1 elf; the breakeven is
      // the first whole N with N * g > U, and the engine confirms it below.
      const upkeep = -value(engineerDelta(mode, techId, jobId, 0));
      const gain = value(engineerDelta(mode, techId, jobId, 1)) + upkeep;
      expect(gain).toBeGreaterThan(0);
      const breakeven = Math.floor(upkeep / gain) + 1;
      expect(value(engineerDelta(mode, techId, jobId, breakeven))).toBeGreaterThan(0);
      expect(value(engineerDelta(mode, techId, jobId, breakeven - 1))).toBeLessThanOrEqual(0);
      // A far larger crew still sits on the same line.
      expect(value(engineerDelta(mode, techId, jobId, breakeven * 3))).toBeCloseTo(gain * breakeven * 3 - upkeep, 6);

      // The upkeep is the engineer's effect with nobody on the job; each
      // elf then adds the output it gains and the input it burns.
      const none = engineerDelta(mode, techId, jobId, 0);
      const one = engineerDelta(mode, techId, jobId, 1);
      const perElf = { ...EMPTY_RESOURCE_BASE };
      for (const key of RESOURCE_DISPLAY_ORDER) {
        perElf[key] = one[key] - none[key];
      }
      expect({
        job: jobId,
        tech: techId,
        breakevenElves: breakeven,
        upkeepValue: round(value(none)),
        perElfExtraOutputValue: round(value(perElf, 1)),
        perElfExtraInputValue: round(value(perElf, -1)),
        perElfNetValue: round(value(perElf)),
      }).toMatchSnapshot();
    });
  });
});
