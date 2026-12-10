import { For } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import Tooltip from '../ui/Tooltip.js';

/**
 * The Faith Power purchases made to date, one read-only row per buy, with a
 * level count from the first buy of a repeatable one, and the buy's
 * description as a tooltip.
 */
const FaithPurchases: Component = () => {
  const gameState = getGameState();

  return (
    <div class="faith-purchases">
      <For each={gameState.getFaithPurchases()}>
        {(purchase) => (
          <Tooltip content={purchase.description} placement="top">
            <div class="faith-purchase-row" tabindex={0}>
              {purchase.name}{purchase.repeatable || purchase.count > 1 ? ` (${purchase.count})` : ''}
            </div>
          </Tooltip>
        )}
      </For>
    </div>
  );
};

export default FaithPurchases;
