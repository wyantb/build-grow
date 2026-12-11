import { For, createMemo, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { BUILDING_CATEGORY_ORDER } from '../../data/buildings.js';
import type { BuildingType, BuildingCategory } from '../../data/buildings.js';
import AetherParticles from './AetherParticles.js';
import BuildingButton from './BuildingButton.js';
import Tooltip from '../ui/Tooltip.js';

const BuildingGrid: Component = () => {
  const gameState = getGameState();

  // The district the shamans are boosting, or undefined while no shaman is working.
  const boostedDistrict = () => {
    const { district, boost } = gameState.getShamanBoost();

    return boost > 1 ? district : undefined;
  };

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
                <h3 class="category-heading">
                  {category}
                  <Show when={boostedDistrict() === category}>
                    <span class="aether-dot">
                      <AetherParticles direction="in" />
                      <Tooltip
                        content={`Shamanic boost: ×${gameState.getShamanBoost().boost.toFixed(2)} to jobs in this district`}
                        placement="top"
                      >
                        <span class="aether-hover" tabindex="0" />
                      </Tooltip>
                    </span>
                  </Show>
                </h3>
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
