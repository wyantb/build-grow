import { For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { JOBS } from '../../data/jobs.js';
import Dialog from '../ui/Dialog.js';

/**
 * The configuration dialog of a configurable booster job (the steam
 * engineer): one checkbox per researched target, and the consumption
 * multiplier the current choice costs. The engine owns the rules; this only
 * reads the choice and writes it back.
 */
const JobConfigDialog: Component<{
  jobId: string;
  open: boolean;
  onClose: () => void;
}> = (props) => {
  const gameState = getGameState();
  const config = () => gameState.getBoostTargets(props.jobId);
  const setAll = (enabled: boolean) => {
    for (const target of config()?.targets ?? []) {
      if (target.enabled !== enabled) gameState.setBoostTarget(props.jobId, target.techId, enabled);
    }
  };

  return (
    <Dialog
      open={props.open}
      onClose={props.onClose}
      title={`${JOBS[props.jobId]?.name ?? props.jobId} configuration`}
      >
      <Show
        when={(config()?.targets.length ?? 0) > 0}
        fallback={<div class="dialog-row">Research a technology that gives this job something to boost.</div>}
      >
        <div class="dialog-row job-config-actions">
          <button class="settings-button" onClick={() => setAll(true)}>Check all</button>
          <button class="settings-button" onClick={() => setAll(false)}>Uncheck all</button>
        </div>
        <For each={config()?.targets ?? []} keyed={(t) => t.techId}>
          {(target) => (
            <label class="research-toggle dialog-row job-config-target">
              <input
                type="checkbox"
                checked={target().enabled}
                onChange={(e) => gameState.setBoostTarget(props.jobId, target().techId, e.currentTarget.checked)}
              />
              &nbsp;
              <span class="job-config-text">
                <span class="job-config-jobs">{target().jobNames.join(', ')}</span>
              </span>
            </label>
          )}
        </For>
        <Show when={props.jobId === 'steam_engineer'}>
          <div class="dialog-divider" />
          <div class="dialog-row">
            <span class="dialog-label">Engineer Upkeep</span>
            <span class="dialog-value">{`×${(config()?.consumptionMultiplier ?? 1).toFixed(2)} steam parts`}</span>
          </div>
          <div class="dialog-row">
            Notes: powered jobs both consume (typically 2x) and produce (typically 2.1-2.25x) more.
          </div>
        </Show>
        <Show when={props.jobId === 'diviner'}>
          <div class="dialog-divider" />
          <div class="dialog-row">
            <span class="dialog-label">Aether pull rate</span>
            <span class="dialog-value">{`${parseFloat((config()?.aetherPullMultiplier ?? 1).toFixed(2))}x`}</span>
          </div>
        </Show>
      </Show>
    </Dialog>
  );
};

export default JobConfigDialog;
