import { For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { getBuildingType } from '../../data/buildings.js';
import { BUILDING_QUEUE_CAP } from '../../systems/engineLogic.js';
import BuildingButton from './BuildingButton.js';

/**
 * The building queue, front first: one button per entry (a building queued
 * twice has two), each showing its place. A click takes the entry off the
 * queue. A red border marks an entry whose cost a storage cap cannot hold.
 */
const BuildingQueueList: Component = () => {
  const gameState = getGameState();

  return (
    <div class="building-queue">
      <div class="building-queue-toolbar">
        <span class="building-queue-size">{gameState.getBuildingQueue().length} / {BUILDING_QUEUE_CAP}</span>
        <button
          class="action-button"
          type="button"
          onClick={() => gameState.clearBuildingQueue()}
        >
          Clear queue
        </button>
      </div>
      <div class="building-list">
        <For each={gameState.getBuildingQueue()} keyed={false}>
          {(id, index) => (
            <Show when={getBuildingType(id())}>
              {(type) => <BuildingButton type={type()} queueIndex={index} />}
            </Show>
          )}
        </For>
      </div>
    </div>
  );
};

export default BuildingQueueList;
