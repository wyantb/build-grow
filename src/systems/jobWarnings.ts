import { JOBS } from '../data/jobs.js';
import { COMPACTION_PROJECT } from '../data/compaction.js';
import { isAetherJobWorkingState, isDivinerWorkingState } from './manaSystem.js';
import { getEnabledBoostTechsState, isFoodStarvedState, isJobPoweredByState } from './engineLogic.js';
import { LOW_MANA_SENSITIVITY_THRESHOLD } from '../data/jobWarnings.js';
import type { JobWarningKind } from '../data/jobWarnings.js';
import type { WorldState } from '../types/worldState.js';

/** One active warning: a kind, the job it concerns, and the details it needs. */
export interface JobWarning {
  kind: JobWarningKind;
  jobId: string;
  /** The species concerned (low aether efficiency only). */
  speciesId?: string;
  /** The species' value of the stat that triggered the warning (low aether efficiency only). */
  value?: number;
}

/**
 * Every active job warning, derived from the world on each call.
 *
 * An aether job (`aetherTech`) warns once per species that has at least one worker
 * staffed on it and a `manaSensitivity` below the threshold.
 *
 * A staffed compactor warns while the compaction project is toggled off, since
 * the compactor then makes no progress.
 *
 * A project that is switched on (the compaction project) while the job that
 * builds it has no workers warns on that job, since it makes no progress. A
 * paused project does not warn, even with a target set.
 *
 * A staffed diviner warns while the aether reaching them is below what they
 * need to work, since they then boost nothing.
 *
 * The farmer warns while the people have no food, since births stall and
 * time travel is locked until they eat again.
 *
 * A staffed job that needs its boosters (`poweredBy`, the oil driller) warns
 * while any of them is not staffed and powering it.
 *
 * A staffed configurable booster (`targetConfig`) that powers no target
 * warns once: it consumes nothing and boosts nothing.
 */
export function getJobWarnings(state: WorldState): JobWarning[] {
  const warnings: JobWarning[] = [];

  for (const job of Object.values(state.jobs)) {
    if (JOBS[job.id]?.targetConfig && job.workers > 0 && getEnabledBoostTechsState(state, job.id).size === 0) {
      warnings.push({ kind: 'idle_booster', jobId: job.id });
    }
    if (job.id === 'farmer' && isFoodStarvedState(state)) {
      warnings.push({ kind: 'no_food', jobId: job.id });
    }
    if (job.id === COMPACTION_PROJECT.jobId && job.workers > 0 && !state.compaction.building) {
      warnings.push({ kind: 'idle_compactor', jobId: job.id });
    }
    if (job.id === 'diviner' && job.workers > 0 && !isDivinerWorkingState(state)) {
      warnings.push({ kind: 'starved_diviner', jobId: job.id });
    }
    if (JOBS[job.id]?.aetherScaled && job.workers > 0 && !isAetherJobWorkingState(state, job.id)) {
      warnings.push({ kind: 'starved_infuser', jobId: job.id });
    }
    const poweredBy = JOBS[job.id]?.poweredBy;
    if (poweredBy && job.workers > 0
      && !poweredBy.every((boosterId) => isJobPoweredByState(state, boosterId, job.id) && (boosterId !== 'diviner' || isDivinerWorkingState(state)))) {
      warnings.push({ kind: 'unpowered_driller', jobId: job.id });
    }
    if (!JOBS[job.id]?.aetherTech) {continue;}

    for (const [speciesId, count] of Object.entries(job.species)) {
      if (count <= 0) {continue;}

      const value = state.species[speciesId]?.stats.manaSensitivity;

      if (value !== undefined && value < LOW_MANA_SENSITIVITY_THRESHOLD) {
        warnings.push({ kind: 'low_mana_sensitivity', jobId: job.id, speciesId, value });
      }
    }
  }

  const compaction = state.compaction;

  if (compaction.building && !((state.jobs[COMPACTION_PROJECT.jobId]?.workers ?? 0) > 0)) {
    warnings.push({ kind: 'unstaffed_project', jobId: COMPACTION_PROJECT.jobId });
  }

  return warnings;
}
