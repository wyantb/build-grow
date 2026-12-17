/**
 * Job warnings: per-job conditions that flag a likely player mistake. Each
 * kind is one entry in the catalog; the check lives in
 * `systems/jobWarnings.ts`. See `game_design/jobs.md`.
 */

/** A species with aether efficiency (`manaSensitivity`) below this is a poor fit for an aether job. */
export const LOW_MANA_SENSITIVITY_THRESHOLD = 50;

export const JOB_WARNING_KINDS = {
  low_mana_sensitivity: {
    id: 'low_mana_sensitivity',
    label: 'Low aether efficiency',
  },
  idle_booster: {
    id: 'idle_booster',
    label: 'Booster doing nothing',
  },
  idle_compactor: {
    id: 'idle_compactor',
    label: 'Compactor not compacting',
  },
} as const;

export type JobWarningKind = keyof typeof JOB_WARNING_KINDS;
