import { For } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';

/**
 * The Faith Power purchases made to date, one read-only row per buy, with a
 * count when a buy has been made more than once.
 */
const FaithPurchases: Component = () => {
  const gameState = getGameState();

  return (
    <div class="faith-purchases">
      <For each={gameState.getFaithPurchases()}>
        {(purchase) => (
          <div class="faith-purchase-row">
            {purchase.name}{purchase.count > 1 ? ` ×${purchase.count}` : ''}
          </div>
        )}
      </For>
    </div>
  );
};

export default FaithPurchases;
