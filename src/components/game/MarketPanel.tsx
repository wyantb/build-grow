import { For, createMemo } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { formatNumber } from '../../utils/formatNumber.js';
import Tooltip from '../ui/Tooltip.js';
import MarketRow from './MarketRow.js';
import {
  getBuyPrice,
  getSellPrice,
} from '../../data/market.js';
import type { MarketResource } from '../../data/market.js';

const MarketPanel: Component = () => {
  const gameState = getGameState();

  const orders = createMemo(() => gameState.getMarketOrders());
  const merchants = createMemo(() => gameState.getMerchantCount());
  const capacity = createMemo(() => gameState.getMarketTradeCapacity());
  const caravanserai = createMemo(() => gameState.getCaravanseraiCount());

  /**
   * The resources the market lists: catalog-tradable AND with a trade partner.
   * A resource without a partner (no friendly village, no Faith buy) is not
   * listed, so it cannot be allocated and its row does not take screen space.
   */
  const tradable = createMemo(() =>
    gameState.getTradableResources() as readonly MarketResource[],
  );

  /**
   * Gold spent or earned per second by the market orders.
   *
   * The engine plans the tick's trades from the current state, so this is
   * what actually settles: a buy that cannot be paid for is not counted.
   * This is the market's own rate, so a job that makes gold is not in it.
   */
  const goldPerSecond = createMemo(() => gameState.getMarketRates().gold);

  /**
   * The units bought and sold per second.
   *
   * The engine plans the tick's trades from the current state, so this is
   * what actually settles.
   */
  const flow = createMemo(() => gameState.getMarketFlow());

  return (
    <div class="market-panel">
      <div class="market-summary">
        <Tooltip
          content={
            <div>
              Trade Capacity: {capacity()} (from {merchants()} merchant{merchants() !== 1 ? 's' : ''}
              {caravanserai() > 0 && `, ${caravanserai()} caravanserai${caravanserai() !== 1 ? 's' : ''}`})
              <hr />
              {Object.values(orders().buys).some(count => count > 0) && (
                <>
                  Buying:
                  <For each={Object.entries(orders().buys)}>{([resource, count]) =>
                    count > 0 ? <div>{count} {resource} (costs {formatNumber(getBuyPrice(resource as MarketResource) * (flow().bought[resource as MarketResource] ?? 0))}/s)</div> : null}</For>
                </>
              )}
              {Object.values(orders().buys).some(count => count > 0) && Object.values(orders().sells).some(count => count > 0) && <br />}
              {Object.values(orders().sells).some(count => count > 0) && (
                <>
                  Selling:
                  <For each={Object.entries(orders().sells)}>{([resource, count]) =>
                    count > 0 ? <div>{count} {resource} (gains {formatNumber(getSellPrice(resource as MarketResource) * (flow().sold[resource as MarketResource] ?? 0))}/s)</div> : null}</For>
                </>
              )}
            </div>
          }
          placement="top"
        >
          <span>
            Trades Maintained: <strong>{Object.values(orders().buys).reduce((sum, count) => sum + count, 0) + Object.values(orders().sells).reduce((sum, count) => sum + count, 0)}/{capacity()}</strong>
          </span>
        </Tooltip>
        <span>
          Gold/s: <strong class={goldPerSecond() >= 0 ? 'positive' : 'negative'}>
            {goldPerSecond() >= 0 ? '+' : ''}{formatNumber(goldPerSecond())}
          </strong>
        </span>
      </div>

      <div class="market-table">
        <div class="market-header">
          <span class="header-name">Name</span>
          <span class="header-price">Current Buy Price</span>
          <span class="header-actions">Sell / Buy Count</span>
        </div>

        <For each={[...tradable()]}>
          {(resource) => (
            <MarketRow resource={resource} />
          )}
        </For>
      </div>

      <p class="market-note">
        Merchants buy and/or sell every tick. A trade position carries half a unit
        of a common good per tick, and less of a rarer one. A resource is bought or sold, never both, so a buy cancels
        the matching sale.
      </p>
    </div>
  );
};

export default MarketPanel;
