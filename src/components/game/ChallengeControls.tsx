import { createSignal, For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { CHALLENGES, getChallenge } from '../../data/challenges.js';
import type { ChallengeGoal } from '../../data/challenges.js';
import type { ResourceCategory } from '../../data/resources.js';
import Dialog from '../ui/Dialog.js';

interface ChallengeStartProps {
  /** Whether the chosen people are all placed, which a challenge loop needs. */
  peopleReady: boolean;
  /** Called with the chosen challenge's id once its start is confirmed. */
  onStartChallenge: (challengeId: string) => void;
}

/** How a challenge's goal reads on screen. */
const CHALLENGE_GOAL_LABELS: Record<ChallengeGoal, string> = {
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  launchRocket: 'Launch the rocket',
};

/** What a challenge's production reward is called on screen. */
const REWARD_CATEGORY_LABELS: Record<ResourceCategory, string> = {
  rawMaterial: 'raw material',
  manufactured: 'manufactured goods',
  aetherManufactured: 'aether goods',
  metaphysical: 'metaphysical resource',
  influence: 'influence',
};

/**
 * The Challenge tab: every challenge is listed as a choice, each showing its
 * details when picked. Starting the chosen challenge takes two clicks, the
 * first arms it and the second confirms. While a challenge is active the list
 * gives way to the cancel control.
 */
export const ChallengeStartControl: Component<ChallengeStartProps> = (props) => {
  const gameState = getGameState();
  const [selected, setSelected] = createSignal<string>(CHALLENGES[0]?.id ?? '');
  const [armed, setArmed] = createSignal(false);
  const challenge = () => getChallenge(selected());
  const canStart = (): boolean => props.peopleReady && gameState.canStartChallenge(selected());
  const select = (id: string) => {
    setSelected(id);
    setArmed(false);
  };
  const start = () => {
    if (!armed()) {
      setArmed(true);

      return;
    }

    setArmed(false);
    props.onStartChallenge(selected());
  };

  return (
    <div id="challenge-start">
      <Show when={!gameState.getActiveChallengeId()} fallback={<CancelChallengeControl variant="action" />}>
        <div class="faith-tabs">
          <For each={CHALLENGES}>
            {(entry) => (
              <button
                class={`tab ${selected() === entry.id ? 'active' : ''}`}
                id={`challenge-choice-${entry.id}`}
                type="button"
                onClick={() => select(entry.id)}
              >
                {entry.name}
              </button>
            )}
          </For>
        </div>
        <Show when={challenge()}>
          {(entry) => (
            <div class="challenge-entry" id="challenge-details">
              <div class="dialog-resource-header">{entry().name}</div>
              <div class="tooltip-description">{entry().description}</div>
              <div class="dialog-row">
                <span class="dialog-label">Goal</span>
                <span class="dialog-value">{CHALLENGE_GOAL_LABELS[entry().goal]}</span>
              </div>
              <div class="dialog-row">
                <span class="dialog-label">Completed</span>
                <span class="dialog-value">
                  {gameState.getChallengeCompletions(entry().id)} / {entry().limit}
                </span>
              </div>
              <div class="dialog-row">
                <span class="dialog-label">Reward</span>
                <span class="dialog-value">
                  {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
                  +{Math.round(entry().reward.perCompletion * 100)}% {REWARD_CATEGORY_LABELS[entry().reward.category]} production
                  per completion, times {entry().reward.limitMultiplier} at {entry().limit}
                </span>
              </div>
            </div>
          )}
        </Show>
        <div class="action-buttons">
          <button
            class="action-button"
            id="start-challenge-button"
            type="button"
            disabled={!canStart()}
            onClick={start}
          >
            {armed() ? 'Click again to confirm' : 'Start Challenge Loop'}
          </button>
          <Show when={armed()}>
            <button class="action-button" type="button" onClick={() => setArmed(false)}>
              Cancel
            </button>
          </Show>
        </div>
      </Show>
    </div>
  );
};

/**
 * A button that gives up the active challenge, behind a confirm dialog.
 * Renders nothing while no challenge is active.
 */
export const CancelChallengeControl: Component<{ variant: 'city' | 'action' }> = (props) => {
  const gameState = getGameState();
  const [open, setOpen] = createSignal(false);
  const active = () => {
    const id = gameState.getActiveChallengeId();

    return id ? getChallenge(id) : undefined;
  };

  return (
    <Show when={active()}>
      {(challenge) => (
        <>
          <Show
            when={props.variant === 'city'}
            fallback={(
              <button class="action-button" id="cancel-challenge-button" type="button" onClick={() => setOpen(true)}>
                Cancel challenge: {challenge().name}
              </button>
            )}
          >
            <button class="city-source-btn" id="cancel-challenge-button" type="button" onClick={() => setOpen(true)}>
              <span class="city-source-name">{challenge().name}</span>
              <span class="city-source-value">click to cancel</span>
            </button>
          </Show>
          <Dialog open={open()} onClose={() => setOpen(false)} title="Cancel challenge?">
            {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
            <div class="tooltip-description">
              Some challenges are risky to leave: the world you are in was shaped by its rules. Cancelling returns you
              to regular loop rules, and the challenge's rewards will not be granted at its benchmark.
            </div>
            <div class="dialog-divider" />
            <div class="action-buttons">
              <button
                class="action-button action-button-danger"
                id="confirm-cancel-challenge-button"
                type="button"
                onClick={() => {
                  gameState.cancelChallenge();
                  setOpen(false);
                }}
              >
                Cancel {challenge().name}
              </button>
              <button class="action-button" type="button" onClick={() => setOpen(false)}>
                Keep going
              </button>
            </div>
          </Dialog>
        </>
      )}
    </Show>
  );
};
