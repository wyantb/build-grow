import { createSignal, For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { CHALLENGES, CHALLENGE_TABS, getChallenge } from '../../data/challenges.js';
import type { ChallengeTabId } from '../../data/challenges.js';
import Dialog from '../ui/Dialog.js';

interface ChallengePickerProps {
  open: boolean;
  onClose: () => void;
  /** Called with the chosen challenge's id when its Start button is pressed. */
  onStart: (challengeId: string) => void;
}

/**
 * The challenge picker: a tab per challenge group, each listing its
 * challenges with their description, completions and a Start button.
 */
export const ChallengePickerDialog: Component<ChallengePickerProps> = (props) => {
  const gameState = getGameState();
  const [activeTab, setActiveTab] = createSignal<ChallengeTabId>(CHALLENGE_TABS[0].id);

  return (
    <Dialog open={props.open} onClose={props.onClose} title="Challenge Loop" panelId="challenge-picker">
      <div class="faith-tabs">
        <For each={CHALLENGE_TABS}>
          {(tab) => (
            <button
              class={`tab ${activeTab() === tab.id ? 'active' : ''}`}
              type="button"
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          )}
        </For>
      </div>
      <For each={CHALLENGES.filter((challenge) => challenge.tab === activeTab())}>
        {(challenge) => (
          <div class="challenge-entry">
            <div class="dialog-resource-header">{challenge.name}</div>
            <div class="tooltip-description">{challenge.description}</div>
            <div class="dialog-row">
              <span class="dialog-label">Completed</span>
              <span class="dialog-value">
                {gameState.getChallengeCompletions(challenge.id)} / {challenge.limit}
              </span>
            </div>
            <button
              class="action-button"
              type="button"
              disabled={!gameState.canStartChallenge(challenge.id)}
              onClick={() => props.onStart(challenge.id)}
            >
              Start
            </button>
          </div>
        )}
      </For>
    </Dialog>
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
