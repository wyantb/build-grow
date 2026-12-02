import { For, createMemo, createSignal } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { FAITH_BUYS, SIMPLE_FAITH_BUY_IDS, type SimpleFaithBuyId } from '../../data/faithBuys.js';
import { RESOURCES, type CappedResource } from '../../data/resources.js';
import { SPECIES, STAT_NAMES, STAT_LABELS, type StatName } from '../../data/species.js';
import Tooltip from '../ui/Tooltip.js';

/**
 * The Faith Power panel, shown as a tab in the rebirth view.
 *
 * Faith Power is the rebirth-type prestige currency: earned at rebirth
 * (the friendly-village count) and spent here on permanent upgrades that
 * apply to every future world. Per the plan, Faith is only spent in the
 * rebirth view, outside the world. See `rebirth-redesign-plan.md` Pillar C.
 */
const FaithPanel: Component = () => {
  const gameState = getGameState();

  const faith = createMemo(() => gameState.getFaithPower());
  const gained = createMemo(() => gameState.getFaithPowerGained());

  // Lineage targets every species the rebirth knows about; the pending
  // rebirth's `after` holds exactly those. Fall back to human.
  const lineageSpecies = createMemo(() => {
    const pending = gameState.getPendingRebirth();
    const ids = pending ? Object.keys(pending.after) : ['human'];

    return SPECIES.filter((s) => ids.includes(s.id));
  });

  const [lineageSpeciesId, setLineageSpeciesId] = createSignal<string>(
    lineageSpecies()[0]?.id ?? 'human',
  );

  const cityVaultResources = createMemo(() => gameState.getCityVaultEligibleResources());

  return (
    <div class="faith-panel" id="rebirth-faith-tab-content">
      <div class="faith-header">
        <h2>Faith Power</h2>
        <span class="faith-balance">
          {faith()} FP
          {gained() > 0 && (
            <span class="faith-gained"> (+{gained()} earned this rebirth)</span>
          )}
        </span>
      </div>

      <p class="rebirth-hint">
        Permanent upgrades that apply to every future world. Spent here, in the rebirth view.
      </p>

      {/* Simple one-time and repeatable % buys. */}
      <section class="faith-section">
        <h3>Upgrades</h3>
        <div class="faith-buy-list">
          <For each={SIMPLE_FAITH_BUY_IDS}>
            {(id) => {
              const entry = FAITH_BUYS[id];
              const owned = createMemo(() => gameState.getFaithBuyCount(id));
              const affordable = createMemo(() => gameState.canAffordFaithBuy(id));
              const maxed = createMemo(() => !entry.repeatable && owned() > 0);

              return (
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">{entry.name}</span>
                    <span class="faith-buy-desc">{entry.description}</span>
                    {entry.repeatable && <span class="faith-buy-owned">Owned: {owned()}</span>}
                    {maxed() && <span class="faith-buy-owned">Owned</span>}
                  </div>
                  <button
                    class="action-button"
                    type="button"
                    disabled={!affordable()}
                    onClick={() => gameState.purchaseFaithBuy(id as SimpleFaithBuyId)}
                  >
                    {entry.cost} FP
                  </button>
                </div>
              );
            }}
          </For>
        </div>
      </section>

      {/* Lineage: +N to one species stat, cost by band. */}
      <section class="faith-section">
        <h3>Lineage</h3>
        <p class="rebirth-hint">
          +2 to a species stat. Cost rises by 100-point band; Mana Efficiency is 5x.
        </p>
        <div class="lineage-species-tabs">
          <For each={lineageSpecies()}>
            {(s) => (
              <button
                class={`tab ${lineageSpeciesId() === s.id ? 'active' : ''}`}
                type="button"
                onClick={() => setLineageSpeciesId(s.id)}
              >
                {s.name}
              </button>
            )}
          </For>
        </div>
        <div class="faith-buy-list">
          <For each={STAT_NAMES}>
            {(stat) => {
              const cost = createMemo(() =>
                gameState.getLineageCost(lineageSpeciesId(), stat as StatName),
              );
              const owned = createMemo(() =>
                gameState.getLineageCount(lineageSpeciesId(), stat as StatName),
              );
              const affordable = createMemo(() =>
                gameState.canAffordLineage(lineageSpeciesId(), stat as StatName),
              );

              return (
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">{STAT_LABELS[stat]}</span>
                    {owned() > 0 && <span class="faith-buy-owned">Owned: {owned()}</span>}
                  </div>
                  <button
                    class="action-button"
                    type="button"
                    disabled={!affordable()}
                    onClick={() => gameState.purchaseLineage(lineageSpeciesId(), stat as StatName)}
                  >
                    {cost()} FP
                  </button>
                </div>
              );
            }}
          </For>
        </div>
      </section>

      {/* City Vault: +flat storage to one resource, exponential per resource. */}
      <section class="faith-section">
        <h3>City Vault</h3>
        <p class="rebirth-hint">
          +{200} flat storage to the city center for one resource. Each next buy of a resource
          doubles in cost.
        </p>
        <div class="faith-buy-list">
          <For each={cityVaultResources()}>
            {(resource) => {
              const cost = createMemo(() => gameState.getCityVaultCost(resource as CappedResource));
              const owned = createMemo(() =>
                gameState.getCityVaultCount(resource as CappedResource),
              );
              const affordable = createMemo(() =>
                gameState.canAffordCityVault(resource as CappedResource),
              );

              return (
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">{RESOURCES[resource].name}</span>
                    {owned() > 0 && <span class="faith-buy-owned">Owned: {owned()}</span>}
                  </div>
                  <Tooltip
                    content={`+${200} storage to ${RESOURCES[resource].name} city-center cap`}
                    placement="top"
                  >
                    <button
                      class="action-button"
                      type="button"
                      disabled={!affordable()}
                      onClick={() => gameState.purchaseCityVault(resource as CappedResource)}
                    >
                      {cost()} FP
                    </button>
                  </Tooltip>
                </div>
              );
            }}
          </For>
        </div>
      </section>
    </div>
  );
};

export default FaithPanel;
