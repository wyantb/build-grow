import { For, createMemo, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import Tooltip from '../ui/Tooltip.js';
import {
  BUILDING_CATEGORY_ORDER,
  getBuildingScaledCost,
  getBuildingType,
  getBuildingDisplayName,
  getEffectiveStorageBonus,
  buildingRelevantToResource,
} from '../../data/buildings.js';
import type { BuildingType, BuildingCategory } from '../../data/buildings.js';
import type { Resource } from '../../types/worldState.js';
import { getFocusedResource } from '../../hooks/useResourceFocus.js';
import { timeToIncome, timeToAvailable, formatTime } from '../../utils/formatTimeToAfford.js';
import { RESOURCE_DISPLAY_ORDER, RESOURCES, type ResourceEnum, CAPPED_RESOURCES } from '../../data/resources.js';

const BuildingGrid: Component = () => {
  const gameState = getGameState();

  const resources = createMemo(() => gameState.getResources());
  const rates = createMemo(() => gameState.getResourceRates());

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

  const canAfford = (cost: Partial<Resource>): boolean => {
    const res = resources();

    return Object.entries(cost).every(
      ([key, value]) => (value ?? 0) <= (res[key as keyof Resource] ?? 0),
    );
  };

  // Build a building
  const buildBuilding = (buildingId: string) => {
    gameState.buildBuilding(buildingId);
  };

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
                    {(type) => {
                      const count = () => gameState.getBuildingCounts()[type().id] ?? 0;
                      const scaledCost = () => getBuildingScaledCost(
                        type(),
                        count(),
                        new Set(gameState.state.researchedTechnologies),
                      );
                      const affordable = () => canAfford(scaledCost());
                      // Market and Caravanserai require friendly outsider
                      // villages: each friendly village allows one more.
                      const villageGated = () => gameState.isVillageGatedBuilding(type().id);
                      const buildRemaining = () => gameState.getVillageGatedBuildRemaining(type().id);
                      const villageBlocked = () => villageGated() && buildRemaining() <= 0;
                      const friendlyCount = () => gameState.getFriendlyVillageCount();
                      // Some buildings have a hard cap on copies, raised by
                      // tech (the shed: 10/15/20 by reinforcement tier).
                      const capRemaining = () => gameState.getBuildingBuildRemaining(type().id);
                      const capBlocked = () => capRemaining() <= 0;
                      const canBuild = () => affordable() && !villageBlocked() && !capBlocked();

                      // A building whose cost for some capped resource exceeds
                      // that resource's current storage cap can never be paid
                      // for: the stock can never reach the cost. Separate from
                      // affordability (which only checks what's on hand) and
                      // from the copy cap, so it gets its own tooltip line.
                      const storageBlocked = () => {
                        const cost = scaledCost();
                        for (const key of CAPPED_RESOURCES) {
                          const need = cost[key] ?? 0;
                          if (need > 0 && need > gameState.getMaxStorage(key)) {
                            return true;
                          }
                        }

                        return false;
                      };

                      // The resource-focus highlight: when the player hovers
                      // a resource row, a building button is highlighted if
                      // it stores that resource or its mapped job produces
                      // it. Reads the shared focus signal so it updates the
                      // instant the hover changes.
                      const researchedTechs = () => new Set(gameState.state.researchedTechnologies);
                      const focused = () => getFocusedResource();
                      const isFocused = () => {
                        const key = focused();
                        if (key === null) { return false; }

                        return buildingRelevantToResource(type(), key, researchedTechs());
                      };
                      const btnClass = () => {
                        const classes = ['building-btn'];
                        if (!canBuild()) { classes.push('building-btn-unaffordable'); }
                        if (isFocused()) { classes.push('building-btn-focused'); }

                        return classes.join(' ');
                      };

                      return (
                        <Tooltip
                          content={
                            <div class="tooltip-building">
                              <div class="tooltip-description">{type().description}</div>
                              <div class="tooltip-divider" />
                              <div class="tooltip-costs">
                                <For each={RESOURCE_DISPLAY_ORDER.filter((key) => (scaledCost()[key] ?? 0) > 0)}>
                                  {(key) => {
                                    const value = scaledCost()[key] ?? 0;
                                    const res = resources();
                                    const affordableKey = res[key] !== undefined ? (res[key as keyof Resource] as number) >= value : true;
                                    const unaffordable = !affordable() && !affordableKey;
                                    const label = RESOURCES[key].name;

                                    return (
                                      <span class={`cost ${unaffordable ? 'cost-unaffordable' : ''}`}>
                                        {value} {label}
                                      </span>
                                    );
                                  }}
                                </For>
                              </div>
                              <Show when={getEffectiveStorageBonus(type(), new Set(gameState.state.researchedTechnologies))}>
                                {(bonus) => {
                                  const entries = Object.entries(bonus())
                                    .filter(([, v]) => v && (v as number) > 0) as [ResourceEnum, number][];
                                  if (entries.length === 0) {
                                    return null;
                                  }

                                  return (
                                    <>
                                      <div class="tooltip-divider" />
                                      <For each={entries}>
                                        {([key, amount]) => (
                                          <div class="tooltip-storage">+{amount} {RESOURCES[key].name} per building</div>
                                        )}
                                      </For>
                                    </>
                                  );
                                }}
                              </Show>
                              <Show when={villageGated()}>
                                <div class="tooltip-divider" />
                                <div class="tooltip-requirement">
                                  {villageBlocked()
                                    ? `Requires a friendly outsider village to build (${friendlyCount()} friendly).`
                                    : `Friendly villages: ${friendlyCount()} — ${buildRemaining()} more can be built.`}
                                </div>
                              </Show>
                              <Show when={capRemaining() !== Number.POSITIVE_INFINITY}>
                                <div class="tooltip-divider" />
                                <div class="tooltip-requirement">
                                  {capBlocked()
                                    ? (type().maxBuildingsFromBuilding
                                      ? `Building limit reached. Build another ${getBuildingType(type().maxBuildingsFromBuilding!)?.name} to raise it.`
                                      : `Building limit reached. Research a reinforcement tech to raise it.`)
                                    : `Building limit: ${count()} / ${gameState.getBuildingCap(type().id)} (${capRemaining()} more can be built).`}
                                </div>
                              </Show>
                              <div class="tooltip-divider" />
                              <div class="tooltip-time">To buy at current income: {formatTime(timeToIncome(scaledCost(), rates()) ?? 0)}</div>
                              <div class="tooltip-available">Available in: {canBuild() ? 'now' : (villageBlocked() ? 'needs a friendly village' : (capBlocked() ? 'at the building limit' : (formatTime(timeToAvailable(scaledCost(), rates(), resources()) ?? 0))))}</div>
                              <Show when={storageBlocked()}>
                                <div class="tooltip-requirement">Insufficient storage to build</div>
                              </Show>
                            </div>
                          }
                          placement="top"
                        >

                          <button
                            class={btnClass()}
                            disabled={!canBuild()}
                            onClick={() => buildBuilding(type().id)}
                          >
                            <span class="building-name">{getBuildingDisplayName(type(), new Set(gameState.state.researchedTechnologies))}</span>
                            <Show when={count() > 0}>
                              <span class="building-count">{count()}</span>
                            </Show>
                          </button>
                        </Tooltip>
                      );
                    }}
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
