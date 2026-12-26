import { For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { getBuildingType } from '../../data/buildings.js';
import { BUILDING_QUEUE_CAP } from '../../systems/engineLogic.js';
import BuildingButton from './BuildingButton.js';

/**
 * The building queue, front first: one button per entry (a building queued
 * twice has two), each showing its place. A click takes the entry off the
 * queue. With `only`, just the entries of those buildings show, each keeping
 * its place in the whole queue. A red border marks an entry whose cost a storage cap cannot hold.
 */
const BuildingQueueList: Component<{ only?: ReadonlySet<string> }> = (props) => {
  const gameState = getGameState();

  return (
    <div class="building-queue">
      <Show when={props.only === undefined}>
        <span class="building-queue-size">{gameState.getBuildingQueue().length} / {BUILDING_QUEUE_CAP}</span>
      </Show>
      <div class="building-list">
        <For each={gameState.getBuildingQueue()} keyed={false}>
          {(id, index) => (
            <Show when={(props.only === undefined || props.only.has(id())) ? getBuildingType(id()) : undefined}>
              {(type) => <BuildingButton type={type()} queueIndex={index} />}
            </Show>
          )}
        </For>
      </div>
    </div>
  );
};

export default BuildingQueueList;
