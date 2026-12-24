import { createSignal, For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { CHALLENGES, CHALLENGE_TABS, getChallenge } from '../../data/challenges.js';
import type { ChallengeDef, ChallengeTabId } from '../../data/challenges.js';
import { isResetChallenge } from '../../systems/challenges.js';
import SpeciesAllocation from './SpeciesAllocation.js';
import type { SpeciesAllocationState } from './SpeciesAllocation.js';
import type { ResourceCategory } from '../../data/resources.js';
import Dialog from '../ui/Dialog.js';

interface ChallengeStartProps {
  /** The people chosen for the next village, shared with the Loop tab. */
  allocation: SpeciesAllocationState;
  /** Called with the chosen challenge's id when its start is confirmed in the dialog. */
  onStartChallenge: (challengeId: string) => void;
}

/** What a challenge's production reward is called on screen. */
const REWARD_CATEGORY_LABELS: Record<ResourceCategory, string> = {
  rawMaterial: 'raw material',
  manufactured: 'manufactured goods',
  aetherManufactured: 'aether goods',
  metaphysical: 'metaphysical resource',
  influence: 'influence',
};

/**
 * A challenge's description, goal, completions and reward. The Challenge tab
 * shows it inline and the confirm dialog shows it again above the species
 * allocation.
 */
const ChallengeDetails: Component<{ challenge: ChallengeDef }> = (props) => {
  const gameState = getGameState();
  const goalText = (): string => {
    const { goal } = props.challenge;

    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    if (goal.type === 'launchRocket') {return 'Launch the rocket';}

    const target = gameState.getChallengeResearchTarget(props.challenge.id) ?? goal.amount;

    return `Acquire ${target.toLocaleString('en-US')} research in one loop`;
  };
  const limitText = (): string => (Number.isFinite(props.challenge.limit) ? `${props.challenge.limit}` : '\u221E');

  return (
    <div class="challenge-entry">
      <div class="tooltip-description">{props.challenge.description}</div>
      <div class="dialog-row">
        <span class="dialog-label">Goal</span>
        <span class="dialog-value">{goalText()}</span>
      </div>
      <div class="dialog-row">
        <span class="dialog-label">Completed</span>
        <span class="dialog-value">
          {gameState.getChallengeCompletions(props.challenge.id)} / {limitText()}
        </span>
      </div>
      <div class="dialog-row">
        <span class="dialog-label">Reward</span>
        <span class="dialog-value">
          {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
          +{Math.round(props.challenge.reward.perCompletion * 100)}% {REWARD_CATEGORY_LABELS[props.challenge.reward.category]} production
          per completion
          <Show when={Number.isFinite(props.challenge.limit)}>
            , times {props.challenge.reward.limitMultiplier} at {props.challenge.limit} completed
          </Show>
        </span>
      </div>
    </div>
  );
};

/** The challenge types that have at least one challenge. */
const LISTED_TABS = CHALLENGE_TABS.filter((tab) => CHALLENGES.some((entry) => entry.tab === tab.id));

/**
 * The Challenge tab: a tab per challenge type, then a tab per challenge of
 * that type, with the chosen challenge's details inline. Its Select Challenge
 * button opens a dialog with the details and the species allocation, so the
 * player can review their people before the loop starts. While a challenge is
 * active the tabs give way to the cancel control.
 */
export const ChallengeStartControl: Component<ChallengeStartProps> = (props) => {
  const gameState = getGameState();
  const [activeType, setActiveType] = createSignal<ChallengeTabId | undefined>(LISTED_TABS[0]?.id);
  const [pickedId, setPickedId] = createSignal<string | null>(null);
  const [open, setOpen] = createSignal(false);
  const typeChallenges = (): ChallengeDef[] => CHALLENGES.filter((entry) => entry.tab === activeType());
  const challenge = (): ChallengeDef | undefined =>
    typeChallenges().find((entry) => entry.id === pickedId()) ?? typeChallenges()[0];
  const selectType = (id: ChallengeTabId) => {
    setActiveType(id);
    setPickedId(null);
  };
  const canStart = (): boolean => {
    const chosen = challenge();

    return !!chosen
      && props.allocation.usedLives() === props.allocation.totalLives()
      && gameState.canStartChallenge(chosen.id)
      && (isResetChallenge(chosen) || gameState.getUnallocatedCompactedInfluence() <= 0);
  };
  const start = () => {
    const chosen = challenge();

    if (!chosen || !canStart()) {return;}

    setOpen(false);
    props.onStartChallenge(chosen.id);
  };

  return (
    <div class="challenge-stack" id="challenge-start">
      <Show when={!gameState.getActiveChallengeId()} fallback={<CancelChallengeControl variant="action" />}>
        <div class="faith-tabs">
          <For each={LISTED_TABS}>
            {(tab) => (
              <button
                class={`tab ${activeType() === tab.id ? 'active' : ''}`}
                id={`challenge-type-${tab.id}`}
                type="button"
                onClick={() => selectType(tab.id)}
              >
                {tab.label}
              </button>
            )}
          </For>
        </div>
        <div class="tooltip-description" id="challenge-type-description">
          {CHALLENGE_TABS.find((tab) => tab.id === activeType())?.description}
        </div>
        <div class="faith-tabs">
          <For each={typeChallenges()}>
            {(entry) => (
              <button
                class={`tab ${challenge()?.id === entry.id ? 'active' : ''}`}
                id={`challenge-choice-${entry.id}`}
                type="button"
                onClick={() => setPickedId(entry.id)}
              >
                {entry.name}
              </button>
            )}
          </For>
        </div>
        <Show when={challenge()}>
          {(entry) => (
            <>
              <ChallengeDetails challenge={entry()} />
              <div class="action-buttons">
                <button class="action-button" id="select-challenge-button" type="button" onClick={() => setOpen(true)}>
                  Select Challenge
                </button>
              </div>
            </>
          )}
        </Show>
      </Show>
      <Dialog open={open()} onClose={() => setOpen(false)} title="Challenge Loop" panelId="challenge-dialog">
        <Show when={challenge()}>
          {(entry) => (
            <div class="challenge-stack" id="challenge-details">
              <div class="dialog-resource-header">{entry().name}</div>
              <ChallengeDetails challenge={entry()} />
              <div class="dialog-divider" />
              <SpeciesAllocation allocation={props.allocation} />
              <Show when={!isResetChallenge(entry()) && gameState.getUnallocatedCompactedInfluence() > 0}>
                <p class="rebirth-hint">Allocate all your compacted influence to equipment on the Loop tab before you travel.</p>
              </Show>
              <div class="action-buttons">
                <button
                  class="action-button"
                  id="start-challenge-button"
                  type="button"
                  disabled={!canStart()}
                  onClick={start}
                >
                  Start Challenge Loop
                </button>
                <button class="action-button" type="button" onClick={() => setOpen(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </Show>
      </Dialog>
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
