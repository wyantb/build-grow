import { createMemo, For, createSignal, Show, createEffect } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { formatNumber } from '../../utils/formatNumber.js';
import Tooltip from '../ui/Tooltip.js';
import { POPULATION_PER_HUT } from '../../systems/population.js';
import { CAPPED_RESOURCES, RESOURCES } from '../../data/resources.js';

/** A shared dialog that is currently open. */
type ActiveDialog = 'housing' | 'storage' | 'research' | null;

const CityCenterPanel: Component = () => {
  const gameState = getGameState();
  const [activeDialog, setActiveDialog] = createSignal<ActiveDialog>(null);

  const popCapacity = createMemo(() => gameState.getPopulationCapacity());
  const hutCount = createMemo(() => gameState.getBuildingCounts()['hut'] ?? 0);
  const cityHousing = createMemo(() => gameState.state.cityCenter.housing);

  const openDialog = (dialog: ActiveDialog) => setActiveDialog(dialog);
  const closeDialog = () => setActiveDialog(null);

  // Close any open dialog when Escape is pressed
  createEffect(
    () => activeDialog(),
    (dialog) => {
      const handler = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          closeDialog();
        }
      };

      if (dialog) {
        document.addEventListener('keydown', handler);
      }

      return () => {
        document.removeEventListener('keydown', handler);
      };
    },
  );

  return (
    <div class="city-center-panel">
      {/* Housing Section */}
      <section class="city-section">
        <h3 class="city-section-heading">Housing</h3>
        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-city-title">City Housing</div>
              <div class="tooltip-divider" />
              <div class="tooltip-description">The core of your community center, this housing supports your initial population.</div>
              <div class="tooltip-divider" />
              <div class="tooltip-city-stat">Provides {cityHousing()} housing</div>
            </div>
          }
          placement="top"
        >
          <button
            class="city-source-btn"
            onClick={() => openDialog('housing')}
          >
            <span class="city-source-name">City Housing</span>
            <span class="city-source-value">{cityHousing()} housing</span>
          </button>
        </Tooltip>
      </section>

      {/* Storage Section */}
      <section class="city-section">
        <h3 class="city-section-heading">Storage</h3>
        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-city-title">City Storage</div>
              <div class="tooltip-divider" />
              <div class="tooltip-description">The city center provides a small amount of base storage for all resources.</div>
            </div>
          }
          placement="top"
        >
          <button
            class="city-source-btn"
            onClick={() => openDialog('storage')}
          >
            <span class="city-source-name">City Storage</span>
            <span class="city-source-value">View all resources</span>
          </button>
        </Tooltip>
      </section>

      {/* Research Section */}
      <section class="city-section">
        <h3 class="city-section-heading">Research</h3>
        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-city-title">City Library</div>
              <div class="tooltip-divider" />
              <div class="tooltip-description">The city library provides a place to store the research your people discover.</div>
              <div class="tooltip-divider" />
              <div class="tooltip-city-stat">Capacity: {formatNumber(gameState.state.cityCenter.storage.research)} research</div>
            </div>
          }
          placement="top"
        >
          <button
            class="city-source-btn"
            onClick={() => openDialog('research')}
          >
            <span class="city-source-name">City Library</span>
            <span class="city-source-value">{formatNumber(gameState.getMaxStorage('research'))} research</span>
          </button>
        </Tooltip>
      </section>

      {/* Population Breakdown Dialog */}
      <Show when={activeDialog() === 'housing'}>
        <div class="dialog-overlay">
          <div class="dialog-panel" onClick={(e) => e.stopPropagation()}>
            <div class="dialog-header">
              <h3>Maximum Population</h3>
              <button class="dialog-close" onClick={closeDialog} aria-label="Close">✕</button>
            </div>
            <div class="dialog-body">
              <div class="dialog-total">Total: {popCapacity()} population</div>
              <div class="dialog-divider" />
              <div class="dialog-row">
                <span class="dialog-label">City Housing</span>
                <span class="dialog-value">{cityHousing()}</span>
              </div>
              <Show when={hutCount() > 0}>
                <div class="dialog-row">
                  <span class="dialog-label">Huts ({hutCount()})</span>
                  <span class="dialog-value">{hutCount() * POPULATION_PER_HUT}</span>
                </div>
              </Show>
            </div>
          </div>
        </div>
      </Show>

      {/* Storage Breakdown Dialog — all capped resources */}
      <Show when={(activeDialog() === 'storage' || activeDialog() === 'research')}>
        <div class="dialog-overlay">
          <div class="dialog-panel" onClick={(e) => e.stopPropagation()}>
            <div class="dialog-header">
              <h3>Storage Capacity</h3>
              <button class="dialog-close" onClick={closeDialog} aria-label="Close">✕</button>
            </div>
            <div class="dialog-body">
              <For each={CAPPED_RESOURCES}>
                {(resource) => {
                  if (resource === 'research' && activeDialog() !== 'research') {
                    return;
                  }
                  if (resource !== 'research' && activeDialog() === 'research') {
                    return;
                  }

                  const breakdown = () => gameState.getStorageBreakdown(resource);
                  const maxStorage = () => gameState.getMaxStorage(resource);
                  const entries = () => breakdown();
                  const hasEntries = () => entries().length > 0;

                  return (
                    <Show when={hasEntries()}>
                      <>
                        <div class="dialog-resource-header">{RESOURCES[resource].name}</div>
                        <For each={entries()}>
                          {(entry) => (
                            <div class="dialog-row">
                              <span class="dialog-label">{entry.label}</span>
                              <span class="dialog-value">{formatNumber(entry.value)}</span>
                            </div>
                          )}
                        </For>
                        <div class="dialog-row dialog-total-row">
                          <span class="dialog-label">Total {RESOURCES[resource].name}</span>
                          <span class="dialog-value">{formatNumber(maxStorage())}</span>
                        </div>
                        <div class="dialog-divider" />
                      </>
                    </Show>
                  );
                }}
              </For>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
};

export default CityCenterPanel;
