import { For, createMemo, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { BUILDING_CATEGORY_ORDER } from '../../data/buildings.js';
import type { BuildingType, BuildingCategory } from '../../data/buildings.js';
import BuildingButton from './BuildingButton.js';

const BuildingGrid: Component = () => {
  const gameState = getGameState();

  // Group buildings by category
  const buildingsByCategory = createMemo(() => {
    const catalog = gameState.getBuildingCatalog();
    const groups: Map<BuildingCategory, BuildingType[]> = new Map();

    for (const category of BUILDING_CATEGORY_ORDER) {
      const buildings = catalog.filter((b) => b.category === category);
      if (buildings.length > 0) {
        groups.set(category, buildings);
      }
    }

    return groups;
  });

  return (
    <div class="building-grid">
      <For each={BUILDING_CATEGORY_ORDER}>
        {(category) => (
          <Show when={buildingsByCategory().get(category)}>
            {(group) => (
              <div class="building-category">
                <h3 class="category-heading">{category}</h3>
                <div class="building-list">
                  <For each={group()} keyed={(type) => type.id}>
                    {(type) => <BuildingButton type={type()} />}
                  </For>
                </div>
              </div>
            )}
          </Show>
        )}
      </For>
    </div>
  );
};

export default BuildingGrid;
