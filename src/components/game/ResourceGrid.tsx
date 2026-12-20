import { createMemo, createSignal, For, onSettled, Show, untrack } from 'solid-js';
import type { Component } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { getGameState } from '../../hooks/useGameState.js';
import { useSettings } from '../../hooks/useSettings.js';
import { isResourceVisible } from '../../hooks/useResourceVisible.js';
import { activateResource } from '../../hooks/useResourceDialog.js';
import { getResourceTab, isResourceTabTarget } from '../../hooks/useResourceTab.js';
import type { ResourceTabTarget } from '../../hooks/useResourceTab.js';
import { RESOURCES } from '../../data/resources.js';
import type { CappedResource, ResourceEnum } from '../../data/resources.js';
import { RESOURCE_PANEL_GROUPS, INFLUENCE_PANEL_RESOURCES } from '../../data/resourcePanel.js';
import { FAITH_POWER_ICON, POPULATION_ICON } from '../../data/icons.js';
import { GRID_SCHEME_LABELS, nextGridScheme } from '../../data/settings.js';
import { formatNumber } from '../../utils/formatNumber.js';
import { FAITH_POWER_DESCRIPTION, POPULATION_DESCRIPTION, populationTooltip, resourceAmount, resourceAmountTooltip, resourceRateTooltip } from './ResourceTooltips.js';
import { getHeatColor } from '../../utils/resourceHeat.js';
import Tooltip from '../ui/Tooltip.js';
import GameIcon from '../ui/GameIcon.js';
import type { VillageTab } from '../../App.js';

/** How long a touch must be held to count as a long press; the same as the Tooltip's. */
const LONG_PRESS_MS = 500;

/** How often the grid re-sorts, in milliseconds. A steady order keeps cells where a tap expects them. */
const RESORT_INTERVAL_MS = 4000;

/**
 * One grid cell: an icon and a value on a heatmap background. A cell with a
 * `target` opens that resource's tab (or dialog on mobile) when tapped.
 */
const GridCell: Component<{
  icon: string;
  label: string;
  value: string;
  tooltip: JSX.Element;
  color: string | undefined;
  target?: ResourceTabTarget | undefined;
  openTab: (tab: VillageTab) => void;
}> = (props) => {
  const clickable = (): boolean => props.target !== undefined && isResourceTabTarget(props.target);

  // A touch held as long as a tooltip long press shows the tooltip, and its
  // release must not also open the resource.
  let touchStart = 0;
  const wasLongPress = (): boolean => touchStart > 0 && Date.now() - touchStart >= LONG_PRESS_MS;

  return (
    <Tooltip content={props.tooltip} placement="bottom">
      <button
        type="button"
        class={{
          'resource-cell': true,
          'resource-cell-active': props.target !== undefined && getResourceTab() === props.target,
        }}
        style={props.color ? { 'background-color': props.color } : undefined}
        aria-disabled={clickable() ? undefined : 'true'}
        aria-label={`${props.label}: ${props.value}`}
        onPointerDown={(event) => { touchStart = event.pointerType === 'touch' ? Date.now() : 0; }}
        onClick={() => {
          if (wasLongPress() || !clickable()) {return;}
          if (props.target !== undefined) {activateResource(props.target, props.openTab);}
        }}
      >
        <GameIcon icon={props.icon} size={22} />
        <span class="resource-cell-value">{props.value}</span>
      </button>
    </Tooltip>
  );
};

const rateText = (rate: number): string =>
  Math.abs(rate) < 1e-9 ? '-' : `${rate > 0 ? '+' : ''}${formatNumber(rate)}`;

/**
 * The resource grid: every visible resource as an icon and its rate, three
 * to a row, tinted by a heatmap the header button cycles (rate, fill, time).
 * The order is the urgency order the engine computes
 * (`GameEngine.getResourceUrgencyOrder`), refreshed on a timer and whenever
 * the set of visible resources changes. The population leads the grid and
 * the Faith Power closes it.
 */
const ResourceGrid: Component<{ openTab: (tab: VillageTab) => void }> = (props) => {
  const gameState = getGameState();
  const { resourceGridScheme, setResourceGridScheme, colorPalette } = useSettings();

  const rates = createMemo(() => gameState.getResourceRates());

  // The visible resources, grouped as the list groups them (influence only
  // once the Faith instinct is known). The engine sorts them.
  const visibleKeys = createMemo((): ResourceEnum[] => {
    const showInfluence = gameState.hasSkill('faith_instinct');

    // The influences are one cell, which the World Influence stands for.
    return RESOURCE_PANEL_GROUPS
      .filter((group) => group !== INFLUENCE_PANEL_RESOURCES || showInfluence)
      .flat()
      .filter((key) => isResourceVisible(key) && (key === 'world_influence' || !INFLUENCE_PANEL_RESOURCES.includes(key)));
  });

  const [sortStamp, setSortStamp] = createSignal(0);
  onSettled(() => {
    const timer = setInterval(() => setSortStamp((stamp) => stamp + 1), RESORT_INTERVAL_MS);

    return () => clearInterval(timer);
  });

  const orderedKeys = createMemo((): ResourceEnum[] => {
    const keys = visibleKeys();
    void sortStamp();

    return untrack(() => gameState.gameEngine.getResourceUrgencyOrder(keys));
  });

  const capOf = (key: ResourceEnum): number | undefined =>
    RESOURCES[key].capped ? gameState.getMaxStorage(key as CappedResource) : undefined;

  // The cell's tooltip is the list row's: the amount with its storage, then
  // the rate with its producers and consumers. A long press shows it on touch.
  const tooltipOf = (key: ResourceEnum): JSX.Element => (
    <div>
      <div class="tooltip-storage-header">{key === 'world_influence' ? 'Influence' : RESOURCES[key].name}</div>
      {resourceAmountTooltip(key)}
      <div class="tooltip-divider" />
      {resourceRateTooltip(key, rates()[key])}
    </div>
  );

  return (
    <div class="resource-grid-panel">
      <div class="resource-grid-header">
        <span>Resources, rate/s</span>
        <Tooltip content="Change how the cells are colored: by rate, by how full the storage is, or by the time until it is full or empty." placement="bottom">
          <button
            type="button"
            class="action-button resource-grid-scheme"
            onClick={() => setResourceGridScheme(nextGridScheme(resourceGridScheme()))}
          >
            Color: {GRID_SCHEME_LABELS[resourceGridScheme()]}
          </button>
        </Tooltip>
      </div>
      <div class="resource-grid">
        <GridCell
          icon={POPULATION_ICON}
          label="Population"
          value={`${gameState.getPopulation()}/${gameState.getPopulationCapacity()}`}
          tooltip={<div><div class="tooltip-storage-header">Population</div><div>{POPULATION_DESCRIPTION}</div><div class="tooltip-divider" />{populationTooltip()}</div>}
          color={undefined}
          target="population"
          openTab={props.openTab}
        />
        <For each={orderedKeys()}>
          {(key) => (
            <GridCell
              icon={RESOURCES[key].icon}
              label={key === 'world_influence' ? 'Influence' : RESOURCES[key].name}
              value={rateText(rates()[key])}
              tooltip={tooltipOf(key)}
              color={getHeatColor(resourceGridScheme(), { rate: rates()[key], amount: resourceAmount(key), cap: capOf(key) }, colorPalette())}
              target={key === 'world_influence' ? 'influence' : key}
              openTab={props.openTab}
            />
          )}
        </For>
        <Show when={gameState.getFaithPower() > 0}>
          <GridCell
            icon={FAITH_POWER_ICON}
            label="Faith Power"
            value={String(gameState.getFaithPower())}
            tooltip={<div><div class="tooltip-storage-header">Faith Power: {gameState.getFaithPower()}</div><div>{FAITH_POWER_DESCRIPTION}</div></div>}
            color={undefined}
            openTab={props.openTab}
          />
        </Show>
      </div>
    </div>
  );
};

export default ResourceGrid;
