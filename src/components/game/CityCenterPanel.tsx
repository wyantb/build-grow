import { createMemo, For, createSignal, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { formatNumber } from '../../utils/formatNumber.js';
import Tooltip from '../ui/Tooltip.js';
import Dialog from '../ui/Dialog.js';
import { POPULATION_PER_HUT } from '../../systems/population.js';
import { CAPPED_RESOURCES, RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import { MONUMENTS, MONUMENT_STEPS, getMonumentType } from '../../data/monuments.js';

/** A shared dialog that is currently open. */
type ActiveDialog = 'housing' | 'storage' | 'research' | null;

/**
 * One monument: how many copies stand, progress on the next, its bill, and
 * the build toggle. The engine owns every rule; this only reads and toggles.
 */
const MonumentGroup: Component<{ id: string }> = (props) => {
  const gameState = getGameState();
  const type = () => getMonumentType(props.id)!;

  const completed = createMemo(() => gameState.getMonumentCompleted(props.id));
  const progress = createMemo(() => gameState.getMonumentProgress(props.id));
  const building = createMemo(() => gameState.isMonumentBuilding(props.id));
  const hasStorage = createMemo(() => gameState.hasStorageForMonumentStep(props.id));
  const cost = createMemo(() => Object.entries(gameState.getMonumentCopyCost(props.id)) as Array<[ResourceEnum, number]>);

  const toggle = () => {
    gameState.setMonumentBuilding(props.id, !building());
  };

  return (
    <Show when={gameState.isMonumentAvailable(props.id)}>
      <section class="city-section monument-group">
        <h3 class="city-section-heading">{type().name}</h3>
        <div class="monument-description">{type().description}</div>
        <div class="monument-status">
          <span>Built: {completed()}</span>
          <span>Next copy: {progress()}% / {MONUMENT_STEPS}%</span>
        </div>
        <div class="monument-progress" role="progressbar" aria-valuemin={0} aria-valuemax={MONUMENT_STEPS} aria-valuenow={progress()}>
          <div class="monument-progress-fill" style={{ width: `${progress()}%` }} />
        </div>
        <div class="monument-cost">
          <For each={cost()}>
            {([key, amount]) => (
              <span class={`monument-cost-item ${gameState.state.resources[key] >= amount / MONUMENT_STEPS ? '' : 'monument-cost-short'}`}>
                {RESOURCES[key].name}: {formatNumber(amount)}
              </span>
            )}
          </For>
        </div>
        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-description">
                {building()
                  ? 'Building: each time the stock covers a 1% step, it is bought. Click to pause.'
                  : hasStorage()
                    ? 'Click to start building. Each 1% step is bought as soon as the stock covers it.'
                    : 'Storage is too small to hold a 1% step of this bill. Build more storage first.'}
              </div>
            </div>
          }
          placement="top"
        >
          <button
            class={`city-source-btn monument-toggle ${building() ? 'active' : ''}`}
            disabled={!building() && !hasStorage()}
            onClick={toggle}
          >
            <span class="city-source-name">{building() ? 'Building' : 'Paused'}</span>
            <span class="city-source-value">{building() ? 'Click to pause' : 'Click to build'}</span>
          </button>
        </Tooltip>
      </section>
    </Show>
  );
};

const CityCenterPanel: Component = () => {
  const gameState = getGameState();
  const [activeDialog, setActiveDialog] = createSignal<ActiveDialog>(null);

  const popCapacity = createMemo(() => gameState.getPopulationCapacity());
  const hutCount = createMemo(() => gameState.getBuildingCounts()['hut'] ?? 0);
  const cityHousing = createMemo(() => gameState.state.cityCenter.housing);

  const openDialog = (dialog: ActiveDialog) => setActiveDialog(dialog);
  const closeDialog = () => setActiveDialog(null);

  return (
    <div class="city-center-panel">
      {/* The City Center's own buttons share one group. */}
      <section class="city-section">
        <h3 class="city-section-heading">City Center</h3>
        <div class="city-source-row">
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
        </div>
      </section>

      {/* One group per monument that is available. */}
      <For each={MONUMENTS}>
        {(monument) => <MonumentGroup id={monument.id} />}
      </For>

      {/* Population Breakdown Dialog */}
      <Dialog
        open={activeDialog() === 'housing'}
        onClose={closeDialog}
        title="Maximum Population"
      >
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
      </Dialog>

      {/* Storage Breakdown Dialog — all capped resources */}
      <Dialog
        open={activeDialog() === 'storage' || activeDialog() === 'research'}
        onClose={closeDialog}
        title="Storage Capacity"
      >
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
      </Dialog>
    </div>
  );
};

export default CityCenterPanel;
