/**
 * Job warnings: per-job conditions that flag a likely player mistake. Each
 * kind is one entry in the catalog; the check lives in
 * `systems/jobWarnings.ts`. See `game_design/jobs.md`.
 */

/** The stat minimum a job's `requires` rule asks of its workers. */
export const REQUIRED_STAT_MINIMUM = 50;

/** A species with aether efficiency (`manaSensitivity`) below this is a poor fit for an aether job. */
export const LOW_MANA_SENSITIVITY_THRESHOLD = REQUIRED_STAT_MINIMUM;

export const JOB_WARNING_KINDS = {
  low_mana_sensitivity: {
    id: 'low_mana_sensitivity',
    aetherShortage: true,
    label: 'Low aether efficiency',
  },
  idle_booster: {
    id: 'idle_booster',
    label: 'Booster doing nothing',
  },
  starved_diviner: {
    id: 'starved_diviner',
    aetherShortage: true,
    label: 'Diviner starved of aether',
  },
  starved_infuser: {
    id: 'starved_infuser',
    aetherShortage: true,
    label: 'Infuser starved of aether',
  },
  no_food: {
    id: 'no_food',
    label: 'No food',
  },
  unpowered_driller: {
    id: 'unpowered_driller',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    label: 'Driller needs a steam engineer and a diviner',
  },
  unstaffed_project: {
    id: 'unstaffed_project',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    label: 'Project has no workers',
  },
  idle_compactor: {
    id: 'idle_compactor',
    label: 'Compactor not compacting',
  },
} as const;

export type JobWarningKind = keyof typeof JOB_WARNING_KINDS;

/** True when the kind only says the world or a worker is short on aether (the Jobs tab icon turns blue). */
export const isAetherShortageKind = (kind: JobWarningKind): boolean =>
  'aetherShortage' in JOB_WARNING_KINDS[kind];
