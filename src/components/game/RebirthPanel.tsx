import { createSignal } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { formatNumber } from '../../utils/formatNumber.js';
import { REBIRTH_SPRING_DAY_TIME } from '../../systems/gameEngine.js';
import Tooltip from '../ui/Tooltip.js';

/**
 * The rebirth tab of the village.
 *
 * The tab only appears once the world meets the rebirth criteria. The
 * button has two steps, so a rebirth is never a single stray click: the
 * first click asks for a confirmation, and the second one carries it out.
 */
const RebirthPanel: Component = () => {
  const gameState = getGameState();

  // Whether the second button is showing. It is local to the panel, so
  // leaving the tab and coming back starts over.
  const [confirming, setConfirming] = createSignal(false);

  const ready = () => gameState.canRebirth();
  const hasObservatory = () =>
    (gameState.getBuildingCounts()['observatory'] ?? 0) > 0;
  const reachedSpringDay14 = () =>
    gameState.getGameTime() >= REBIRTH_SPRING_DAY_TIME;
  const friendlyCount = () => gameState.getFriendlyVillageCount();

  /**
   * Start the rebirth.
   *
   * The world is not thrown away yet: the player is taken to the rebirth
   * view, where they see what changes and confirm it.
   */
  const startRebirth = () => {
    if (!gameState.beginRebirth()) {
      return;
    }

    setConfirming(false);
  };

  return (
    <div class="rebirth-panel">
      <h2>Rebirth</h2>

      <p class="rebirth-intro">
        A rebirth throws the village away and starts a new one, but the people
        carry better genes into it. Build the Observatory, reach Spring day 14,
        and befriend a village to earn a rebirth.
      </p>

      <div class="action-buttons">
        <button
          class="action-button"
          id="rebirth-button"
          type="button"
          hidden={confirming()}
          disabled={!ready()}
          onClick={() => setConfirming(true)}
        >
          Rebirth
        </button>

        <Tooltip
          content="The village is thrown away. This cannot be undone."
          placement="top"
        >
          <button
            class="action-button action-button-danger"
            id="really-rebirth-button"
            type="button"
            hidden={!confirming()}
            onClick={startRebirth}
          >
            Really Rebirth?
          </button>
        </Tooltip>
      </div>

      {!ready() && (
        <ul class="rebirth-progress">
          <li class={hasObservatory() ? 'met' : 'unmet'}>
            Observatory built: {hasObservatory() ? 'yes' : 'no'}
          </li>
          <li class={reachedSpringDay14() ? 'met' : 'unmet'}>
            Reached Spring day 14: {reachedSpringDay14() ? 'yes' : 'no'}
          </li>
          <li class={friendlyCount() > 0 ? 'met' : 'unmet'}>
            Friendly village: {formatNumber(friendlyCount())} / 1
          </li>
        </ul>
      )}
    </div>
  );
};

export default RebirthPanel;
