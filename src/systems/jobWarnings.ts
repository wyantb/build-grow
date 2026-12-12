import { JOBS } from '../data/jobs.js';
import { LOW_MANA_SENSITIVITY_THRESHOLD } from '../data/jobWarnings.js';
import type { JobWarningKind } from '../data/jobWarnings.js';
import type { WorldState } from '../types/worldState.js';

/** One active warning: a kind, the job it concerns, and the details it needs. */
export interface JobWarning {
  kind: JobWarningKind;
  jobId: string;
  speciesId: string;
  /** The species' value of the stat that triggered the warning. */
  value: number;
}

/**
 * Every active job warning, derived from the world on each call.
 *
 * An aether job (`aetherTech`) warns once per species that has at least one worker
 * staffed on it and a `manaSensitivity` below the threshold.
 */
export function getJobWarnings(state: WorldState): JobWarning[] {
  const warnings: JobWarning[] = [];

  for (const job of Object.values(state.jobs)) {
    if (!JOBS[job.id]?.aetherTech) {continue;}

    for (const [speciesId, count] of Object.entries(job.species)) {
      if (count <= 0) {continue;}

      const value = state.species[speciesId]?.stats.manaSensitivity;

      if (value !== undefined && value < LOW_MANA_SENSITIVITY_THRESHOLD) {
        warnings.push({ kind: 'low_mana_sensitivity', jobId: job.id, speciesId, value });
      }
    }
  }

  return warnings;
}
