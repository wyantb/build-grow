import { createMemo, For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { getGameState } from '../../hooks/useGameState.js';
import { formatAmount, formatNumber } from '../../utils/formatNumber.js';
import Tooltip from '../ui/Tooltip.js';
import { WarningIcon } from '../ui/icons.js';
import { FAITH_POWER_DESCRIPTION, POPULATION_DESCRIPTION, populationTooltip, getStall, isResourceAtCap, resourceAmount, resourceAmountTooltip, resourceRateTooltip } from './ResourceTooltips.js';
import { RESOURCES } from '../../data/resources.js';
import {
  STANDARD_PANEL_RESOURCES, RAW_PANEL_RESOURCES, MANUFACTURED_PANEL_RESOURCES,
  METAPHYSICAL_PANEL_RESOURCES, INFLUENCE_PANEL_RESOURCES,
} from '../../data/resourcePanel.js';
import { isResourceVisible } from '../../hooks/useResourceVisible.js';
import type { ResourceEnum, CappedResource } from '../../data/resources.js';
import { focusResource, clearResourceFocus } from '../../hooks/useResourceFocus.js';
import { getResourceTab } from '../../hooks/useResourceTab.js';
import { activateResource } from '../../hooks/useResourceDialog.js';
import type { VillageTab } from '../../App.js';

type ResourceRowDef = {
  key: ResourceEnum;
  cappedKey?: CappedResource | undefined;
};

/** A key's row; a capped resource shows its cap and fill. */
const cappedRow = (key: ResourceEnum): ResourceRowDef => ({ key, cappedKey: key as CappedResource });

// Gold is uncapped; research and food are capped.
const STANDARD_ROWS: ResourceRowDef[] = STANDARD_PANEL_RESOURCES.map(
  (key) => (key === 'gold' ? { key } : cappedRow(key)),
);
const RAW_MATERIAL_ROWS: ResourceRowDef[] = RAW_PANEL_RESOURCES.map(cappedRow);
const MANUFACTURED_ROWS: ResourceRowDef[] = MANUFACTURED_PANEL_RESOURCES.map(cappedRow);
const METAPHYSICAL_ROWS: ResourceRowDef[] = METAPHYSICAL_PANEL_RESOURCES.map(
  (key) => ({ key, cappedKey: RESOURCES[key].capped ? key as CappedResource : undefined }),
);
const INFLUENCE_ROWS: ResourceRowDef[] = INFLUENCE_PANEL_RESOURCES.map((key) => ({ key }));

const ResourceRow = (props: {
  row: ResourceRowDef;
  rates: () => { [K in ResourceEnum]: number };
  openTab: (tab: VillageTab) => void;
}) => {
  const gameState = getGameState();

  const stall = () => getStall(props.row.key);
  const isStalled = () => stall() !== undefined;
  const amount = (): number => resourceAmount(props.row.key);

  const amountDisplay = (): JSX.Element => {
    if (!props.row.cappedKey) {
      return formatAmount(amount());
    }

    const resourceAmount = amount();
    const cap = gameState.getMaxStorage(props.row.cappedKey);
    const isFull = resourceAmount >= cap;

    if (isFull) {
      return (
        <>
          <span class="pill pill-capped">CAP</span> @ {formatAmount(cap)}
        </>
      );
    }

    return <>{formatAmount(resourceAmount)} / {formatAmount(cap)}</>;
  };

  // A resource sitting at its storage cap shows its rate muted: the income
  // is going to waste.
  const isAtCap = (): boolean => isResourceAtCap(props.row.key);

  const amountTooltip = (): JSX.Element => resourceAmountTooltip(props.row.key);
  const rateTooltip = (): JSX.Element => resourceRateTooltip(props.row.key, props.rates()[props.row.key]);

  // Clicking a resource row opens the resource tab on that resource and
  // jumps to it; clicking the shown resource again just returns to the tab. Ignored for resources with no jobs to list (the
  // influences), so a click on those is a no-op rather than a silent failure.
  // Opening the gold tab pins the trades active at that moment.
  const onRowClick = (): void => activateResource(props.row.key, props.openTab);

  const rowClass = (): string => {
    const classes = ['resource-row'];
    if (getResourceTab() === props.row.key) {
      classes.push('resource-row-filter-active');
    }

    return classes.join(' ');
  };

  return (
    <div
      class={rowClass()}
      onMouseEnter={() => focusResource(props.row.key)}
      onMouseLeave={() => clearResourceFocus()}
      onClick={onRowClick}
    >
      <Tooltip content={RESOURCES[props.row.key].description} placement="right">
        <span class="resource-name">{RESOURCES[props.row.key].name}</span>
      </Tooltip>
      <Tooltip content={amountTooltip()} placement="right">
        <span class="resource-amount" tabindex="0">
          {amountDisplay()}
        </span>
      </Tooltip>
      <Tooltip content={rateTooltip()} placement="right">
        <span
          class={{
            'resource-rate': true,
            'positive': props.rates()[props.row.key] > 0,
            'negative': props.rates()[props.row.key] < 0,
            'resource-rate-capped': isAtCap(),
          }}
        >
          {props.rates()[props.row.key] === 0
            ? '-'
            : <>{props.rates()[props.row.key] >= 0 ? '+' : ''}{formatAmount(props.rates()[props.row.key])}/s</>
          }
          <Show when={props.row.key === 'food' && gameState.getResources().food <= 0}>
            <span class="resource-stall-icon">
              <WarningIcon title="No food: population growth is stalled and time travel is locked" />
            </span>
          </Show>
          <Show when={isStalled()}>
            <span class="resource-stall-icon">
              <WarningIcon
                title={
                  stall()?.kind === 'input' ? 'In short supply'
                    : stall()?.kind === 'gate' ? 'Needs a tool forge'
                      : 'Production stalled'
                }
              />
            </span>
          </Show>
        </span>
      </Tooltip>
    </div>
  );
};

const useResourceVisible = (key: ResourceEnum): (() => boolean) => () => isResourceVisible(key);

const ResourcePanel: Component<{ openTab: (tab: VillageTab) => void }> = (props) => {
  const gameState = getGameState();

  const rates = createMemo(() => gameState.getResourceRates());

  return (
    <div class="resources-display">
      <div class="resource-header">
        <span class="header-name">Resource</span>
        <span class="header-amount">Amount</span>
        <span class="header-rate">Rate/s</span>
      </div>
      <div class="resources-scroll">
      <div
        class={getResourceTab() === 'population' ? 'resource-row population-row resource-row-filter-active' : 'resource-row population-row'}
        onClick={() => activateResource('population', props.openTab)}
      >
        <Tooltip
          content={POPULATION_DESCRIPTION}
          placement="right"
        >
          <span class="resource-name">Population</span>
        </Tooltip>
        <Tooltip
          content={populationTooltip()}
          placement="right"
        >
          <span class="resource-amount" tabindex="0">
            {gameState.getPopulation()} / {gameState.getPopulationCapacity()}
          </span>
        </Tooltip>
        <span class="resource-rate">-</span>
      </div>
      <For each={STANDARD_ROWS}>
        {(row) => {
          const isVisible = useResourceVisible(row.key);

          return <Show when={isVisible()}><ResourceRow row={row} rates={rates} openTab={props.openTab} /></Show>;
        }}
      </For>
      <div class="solid-resource-divider" />
      <For each={RAW_MATERIAL_ROWS}>
        {(row) => {
          const isVisible = useResourceVisible(row.key);

          return <Show when={isVisible()}><ResourceRow row={row} rates={rates} openTab={props.openTab} /></Show>;
        }}
      </For>
      <Show when={MANUFACTURED_ROWS.length > 0}>
        <div class="solid-resource-divider" />
        <For each={MANUFACTURED_ROWS}>
          {(row) => {
            const isVisible = useResourceVisible(row.key);

            return <Show when={isVisible()}><ResourceRow row={row} rates={rates} openTab={props.openTab} /></Show>;
          }}
        </For>
      </Show>
      <Show when={METAPHYSICAL_ROWS.length > 0}>
        <div class="solid-resource-divider" />
        <For each={METAPHYSICAL_ROWS}>
          {(row) => {
            const isVisible = useResourceVisible(row.key);

            return <Show when={isVisible()}><ResourceRow row={row} rates={rates} openTab={props.openTab} /></Show>;
          }}
        </For>
      </Show>
      <Show when={INFLUENCE_ROWS.length > 0 && gameState.hasSkill('faith_instinct')}>
        <div class="solid-resource-divider" />
        <For each={INFLUENCE_ROWS}>
          {(row) => {
            const isVisible = useResourceVisible(row.key);

            return <Show when={isVisible()}><ResourceRow row={row} rates={rates} openTab={props.openTab} /></Show>;
          }}
        </For>
      </Show>
      <For each={gameState.getWiPanelRows()}>
        {(row) => (
          <div class="resource-row">
            <Tooltip
              content={
                <div class="tooltip-city-item">
                  <div class="tooltip-description">
                    World Influence at the end of {row.lookback === 1 ? 'your last loop' : `the loop ${row.lookback} loops back`}.
                  </div>
                  <Show when={row.readBy.length > 0}>
                    <div class="tooltip-description">
                      Read by: {row.readBy.map((reader) => `${reader.name} (${RESOURCES[reader.influenceType].name})`).join(', ')}
                    </div>
                  </Show>
                  <div class="tooltip-divider" />
                  <For each={row.entries}>
                    {(entry) => (
                      <div>{RESOURCES[entry.key].name}: {formatNumber(entry.amount)}</div>
                    )}
                  </For>
                </div>
              }
              placement="right"
            >
              <span class="resource-name">WI({row.lookback})</span>
            </Tooltip>
            <span class="resource-amount">{formatAmount(row.total)}</span>
            <span class="resource-rate">-</span>
          </div>
        )}
      </For>
      <Show when={gameState.getFaithPower() > 0}>
        <div class="solid-resource-divider" />
        <div class="resource-row faith-row">
          <Tooltip
            content={FAITH_POWER_DESCRIPTION}
            placement="right"
          >
            <span class="resource-name">Faith Power</span>
          </Tooltip>
          <span class="resource-amount">{gameState.getFaithPower()}</span>
          <span class="resource-rate">-</span>
        </div>
      </Show>
      </div>
    </div>
  );
};

export default ResourcePanel;
