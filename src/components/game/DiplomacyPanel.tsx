import { For, createMemo, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { formatNumber } from '../../utils/formatNumber.js';
import { RESOURCES } from '../../data/resources.js';
import { describeFriendlyCondition, getVillageTradeResources } from '../../data/villages.js';
import { getVillageInfluenceMultiplier, VILLAGE_INFLUENCE_MULTIPLIER } from '../../data/monuments.js';
import type { Village } from '../../types/worldState.js';

/**
 * The Diplomacy tab.
 *
 * Revealed by the `exploration` technology. Lists the outsider villages the
 * player has discovered (geo-knowledge crossed the threshold) and, for each,
 * the resources it opens to trade once friendly. Villages are grouped under
 * "Near Portal" the way buildings are grouped by category.
 *
 * The engine is the single source of village status; this component only
 * reads the reactive mirror.
 */
const DiplomacyPanel: Component = () => {
  const gameState = getGameState();

  /** Every discovered-or-friendlier village, in discovery order. */
  const visibleVillages = createMemo(() => {
    void gameState.getFriendlyVillageCount();

    return gameState.getVillages().filter((v) => v.status !== 'undiscovered');
  });

  /** The faint hint at what finds the next village, when one is still hidden and has a hint. */
  const nextVillageHint = createMemo(() => {
    const next = gameState.getVillages().find((v) => v.status === 'undiscovered');

    return next?.discoveryHint;
  });

  /**
   * Friendly-village count, read from the reactive village store so the
   * multiplier text updates when a village turns friendly or a save loads.
   */
  const friendlyCount = createMemo(
    () => gameState.getVillages().filter((v) => v.status === 'friendly').length,
  );

  const statusLabel = (status: Village['status']): string => {
    switch (status) {
      case 'discovered': return 'Discovered';
      case 'friendly': return 'Friendly';
      default: return 'Undiscovered';
    }
  };

  return (
    <div class="diplomacy-panel">
      <p class="diplomacy-hint">
        Outsider villages you have found through exploration. A friendly village opens its
        resources to trade at the Market and raises the cap on Markets and Caravanserais.
      </p>
      <p class="diplomacy-hint">
        Every friendly village after the first multiplies all new influence gained this loop by
        x{formatNumber(VILLAGE_INFLUENCE_MULTIPLIER)}. Now: x{formatNumber(getVillageInfluenceMultiplier(friendlyCount()))}.
      </p>

      <Show
        when={visibleVillages().length > 0}
        fallback={<p class="diplomacy-empty">No villages discovered yet. Send explorers to find them.</p>}
      >
        <div class="village-group">
          <h3 class="category-heading">Near Portal</h3>
          <div class="village-list">
            <For each={visibleVillages()}>
              {(village) => {
                const tradeResources = getVillageTradeResources(village.id);
                const friendly = village.status === 'friendly';

                return (
                  <div class={`village-card village-${village.status}`}>
                    <div class="village-card-header">
                      <span class="village-name">{village.name}</span>
                      <span class={`village-status village-status-${village.status}`}>
                        {statusLabel(village.status)}
                      </span>
                    </div>

                    <Show when={tradeResources.length > 0}>
                      <div class="village-trades">
                        <span class="village-trades-label">
                          {friendly
                            ? 'Opens to trade:'
                            : `Will open to trade when friendly (at ${describeFriendlyCondition(village)}):`}
                        </span>
                        <span class="village-trades-list">
                          {tradeResources.map((r) => RESOURCES[r]?.name ?? r).join(', ')}
                        </span>
                      </div>
                    </Show>

                    <Show when={!friendly && tradeResources.length === 0}>
                      <div class="village-trades">
                        <span class="village-trades-label">
                          {`Turns friendly at ${describeFriendlyCondition(village)}.`}
                        </span>
                      </div>
                    </Show>

                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      <Show when={nextVillageHint()}>
        <p class="village-discovery-hint">{nextVillageHint()}</p>
      </Show>
    </div>
  );
};

export default DiplomacyPanel;
