import { Show, createSignal } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import BuildingGrid from './BuildingGrid.js';
import BuildingQueueList from './BuildingQueueList.js';

/**
 * The Buildings tab's body. While the building queue holds entries it splits
 * into two sub-tabs, the district grid and the queue.
 */
const BuildingsTab: Component = () => {
  const gameState = getGameState();
  const [view, setView] = createSignal<'buildings' | 'queue'>('buildings');

  const queued = () => gameState.getBuildingQueue().length > 0;
  // An emptied queue falls back to the grid.
  const showQueue = () => queued() && view() === 'queue';

  return (
    <div class="buildings-tab-body">
      <Show when={queued()}>
        <div class="building-subtabs">
          <button
            class={`tab ${showQueue() ? '' : 'active'}`}
            type="button"
            onClick={() => setView('buildings')}
          >
            Buildings
          </button>
          <button
            class={`tab ${showQueue() ? 'active' : ''}`}
            type="button"
            onClick={() => setView('queue')}
          >
            Queue ({gameState.getBuildingQueue().length})
          </button>
        </div>
      </Show>
      <Show when={showQueue()} fallback={<BuildingGrid />}>
        <BuildingQueueList />
      </Show>
    </div>
  );
};

export default BuildingsTab;
