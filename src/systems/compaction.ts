/**
 * The influence compaction rules that read the world and change nothing: the
 * rate the staffed compactors build at, the bill of a copy, and the influence
 * a tick's bill is drawn from. The engine owns the writes. See
 * `game_design/compaction.md`.
 */
import {
  COMPACTION_BASE_INFLUENCE_COST,
  COMPACTION_PROGRESS_PER_SECOND,
  COMPACTION_SOURCE_INFLUENCES,
  COMPACTION_TECH_ID,
  COMPACTION_COPY_COST_MULTIPLIER,
  COMPACTOR_JOB_ID,
} from '../data/compaction.js';
import type { InfluenceKey } from '../data/monuments.js';
import { NEUTRAL_STATS } from '../data/species.js';
import type { WorldState } from '../types/worldState.js';
import { isTechnologyResearchedState } from './engineLogic.js';
import { getAverageStats, getJobFactor, getStatFactor } from './stats.js';
import { JOB_STATS } from '../data/jobs.js';

/** Whether the compaction tech is researched, so the project shows in the City Center. */
export function isCompactionAvailableState(state: WorldState): boolean {
  return isTechnologyResearchedState(state, COMPACTION_TECH_ID);
}

/**
 * The fraction of one copy the staffed compactors build each second: every
 * worker adds `COMPACTION_PROGRESS_PER_SECOND` scaled by the job's stat factor
 * and, as a secondary mechanic, by their faith efficiency.
 */
export function getCompactionRatePerSecond(state: WorldState): number {
  const job = state.jobs[COMPACTOR_JOB_ID];

  if (!job || job.workers <= 0) {return 0;}

  const stats = getAverageStats(job.species, (speciesId) =>
    state.species[speciesId]?.stats ?? NEUTRAL_STATS);

  return job.workers * (JOB_STATS[COMPACTOR_JOB_ID] ? getJobFactor(JOB_STATS[COMPACTOR_JOB_ID], stats) : 1)
    * getStatFactor(stats.faithEfficiency) * COMPACTION_PROGRESS_PER_SECOND;
}

/** The influence bill of the next copy: the base bill times `COMPACTION_COPY_COST_MULTIPLIER` per copy already made. */
export function getCompactionCopyCostState(state: WorldState): number {
  return COMPACTION_BASE_INFLUENCE_COST * COMPACTION_COPY_COST_MULTIPLIER ** state.compaction.completed;
}

/**
 * The influence a tick's bill is drawn from: the non-world influence with the
 * largest live stock (the first listed wins a tie).
 */
export function getCompactionSourceState(state: WorldState): InfluenceKey {
  let best = COMPACTION_SOURCE_INFLUENCES[0]!;

  for (const key of COMPACTION_SOURCE_INFLUENCES) {
    if ((state.resources[key] ?? 0) > (state.resources[best] ?? 0)) {best = key;}
  }

  return best;
}

/** What the compaction project is doing right now. */
export type CompactionStatus = 'paused' | 'unstaffed' | 'waiting' | 'building';

/**
 * The influence one tick's progress costs at the current rate, never more than
 * the copy has left. Zero with no staffed compactor.
 */
export function getCompactionTickDraw(state: WorldState, tickSeconds: number): { delta: number; draw: number } {
  const remaining = 1 - state.compaction.progress;
  const delta = Math.max(0, Math.min(remaining, getCompactionRatePerSecond(state) * tickSeconds));

  return { delta, draw: getCompactionCopyCostState(state) * delta };
}

/** Whether the project is paused, has no compactor, is waiting on influence, or is building. */
export function getCompactionStatusState(state: WorldState, tickSeconds: number): CompactionStatus {
  if (!state.compaction.building) {return 'paused';}

  const { delta, draw } = getCompactionTickDraw(state, tickSeconds);

  if (delta <= 0) {return 'unstaffed';}

  return state.resources[getCompactionSourceState(state)] < draw ? 'waiting' : 'building';
}
