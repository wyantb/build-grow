import { For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import { INFLUENCE_PANEL_RESOURCES } from '../../data/resourcePanel.js';
import { formatExact, formatNumber } from '../../utils/formatNumber.js';
import Tooltip from '../ui/Tooltip.js';
import { resourceAmount, resourceRateTooltip } from './ResourceTooltips.js';

/**
 * The influence resource view: the grid's one influence cell opens it. No
 * jobs, buildings or research; just each influence with its rate, the World
 * Influence with its rate, then the World Influence of past loops (the
 * `WI(n)` rows, under the same visibility rules as the resource list).
 */
const InfluenceRow: Component<{ resource: ResourceEnum; rate: number }> = (props) => (
  <div class="resource-row">
    <Tooltip content={RESOURCES[props.resource].description} placement="bottom">
      <span class="resource-name">{RESOURCES[props.resource].name}</span>
    </Tooltip>
    <Tooltip content={formatExact(resourceAmount(props.resource))} placement="bottom">
      <span class="resource-amount" tabindex="0">{formatNumber(resourceAmount(props.resource))}</span>
    </Tooltip>
    <Tooltip content={resourceRateTooltip(props.resource, props.rate)} placement="bottom">
      <span class={{ 'resource-rate': true, 'positive': props.rate > 0, 'negative': props.rate < 0 }}>
        {props.rate === 0 ? '-' : `${props.rate > 0 ? '+' : ''}${formatNumber(props.rate)}/s`}
      </span>
    </Tooltip>
  </div>
);

const InfluenceView: Component = () => {
  const gameState = getGameState();
  const components = INFLUENCE_PANEL_RESOURCES.filter((key) => key !== 'world_influence');

  return (
    <div class="resource-tab-panel influence-view">
      <h3 class="category-heading">Influences</h3>
      <For each={components}>
        {(key) => <InfluenceRow resource={key} rate={gameState.getResourceRates()[key]} />}
      </For>
      <h3 class="category-heading">World Influence</h3>
      <InfluenceRow resource="world_influence" rate={gameState.getResourceRates()['world_influence']} />
      <Show when={gameState.getWiPanelRows().length > 0}>
        <h3 class="category-heading">Past loops</h3>
        <For each={gameState.getWiPanelRows()}>
          {(row) => (
            <div class="resource-row">
              <Tooltip
                content={(
                  <div class="tooltip-city-item">
                    <For each={row.entries}>
                      {(entry) => <div>{RESOURCES[entry.key].name}: {formatNumber(entry.amount)}</div>}
                    </For>
                  </div>
                )}
                placement="bottom"
              >
                <span class="resource-name">WI({row.lookback})</span>
              </Tooltip>
              <span class="resource-amount">{formatNumber(row.total)}</span>
              <span class="resource-rate">-</span>
            </div>
          )}
        </For>
      </Show>
    </div>
  );
};

export default InfluenceView;
