import type { InfluenceKey } from './monuments.js';

/**
 * Influence compaction: a project built in the City Center by the staffed
 * compactors. A finished compaction is a charge the avatar carries into the
 * next loop. See `game_design/compaction.md`.
 */

/**
 * The compaction project's def: the job whose workers build it. A project that
 * is switched on (or has a target) while this job has no workers makes no
 * progress, which raises the `unstaffed_project` job warning.
 */
export const COMPACTION_PROJECT = {
  id: 'compaction',
  jobId: 'compactor',
} as const;

/**
 * The fraction of one copy a compactor of neutral faith efficiency (100)
 * completes each second. A worker scales it by `faithEfficiency / 100`.
 */
export const COMPACTION_PROGRESS_PER_SECOND = 0.0005;

/** The influence bill of the first copy. */
export const COMPACTION_BASE_INFLUENCE_COST = 1_500_000_000;

/** Each further copy's bill is this many times the last one's: copy N (0-based) costs `base × 10^N`. */
export const COMPACTION_COPY_COST_MULTIPLIER = 10;

/**
 * The influences a compaction can draw from: the non-world influences (cultural, production, scientific, aetheric). Each
 * tick's bill comes from whichever holds the most at that moment.
 */
export const COMPACTION_SOURCE_INFLUENCES: readonly InfluenceKey[] = [
  'cultural_influence',
  'production_influence',
  'scientific_influence',
  'aetheric_influence',
];

/** Progress within this of a whole copy counts as finished, so float drift never strands a copy. */
export const COMPACTION_COMPLETE_EPSILON = 1e-9;
