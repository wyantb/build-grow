/**
 * Market configuration derived from the resource catalog.
 *
 * Gold is deliberately absent: it is the medium of exchange, not a commodity.
 * Every tradable resource has a base factor, so a resource added later only
 * needs to set tradeable: true in RESOURCES to become tradable.
 */
import { RESOURCES, MARKET_RESOURCES as TRADABLE } from './resources.js';

export const MARKET_RESOURCES = TRADABLE;

export type MarketResource = (typeof MARKET_RESOURCES)[number];

/**
 * Base value of one unit, in gold.
 *
 * The market pays `BUY_PRICE_MULTIPLIER` times this to sell to the player,
 * and takes `SELL_PRICE_MULTIPLIER` times this to buy from the player.
 */
export const RESOURCE_BASE_FACTORS: Record<MarketResource, number> = Object.fromEntries(
  MARKET_RESOURCES.map((key) => [key, RESOURCES[key].baseFactor]),
) as Record<MarketResource, number>;

/** Price the player pays to buy one unit, as a multiple of the base factor. */
export const BUY_PRICE_MULTIPLIER = 1.5;

/** Price the player receives for selling one unit, as a multiple of the base factor. */
export const SELL_PRICE_MULTIPLIER = 0.75;

/**
 * Trade positions a single merchant provides per tick.
 *
 * A merchant provides one trade position capacity, which can be used for
 * either a buy or a sell order. Raising the total quantity of orders beyond
 * this capacity requires another merchant.
 */
export const TRADES_PER_MERCHANT = 1;

/**
 * Extra trade positions a single merchant gains per caravanserai.
 *
 * A caravanserai has no staff of its own; it gives every merchant room for
 * one more trade.
 */
export const TRADES_PER_CARAVANSERAI = 1;

/**
 * Units a single trade position carries per tick for a resource of rarity 1.
 */
export const UNITS_PER_TRADE_PER_TICK = 0.5;

/**
 * Units of `resource` one trade position carries per tick: the base rate
 * divided by the resource's rarity, so a rarer good moves more slowly.
 */
export const getUnitsPerTrade = (resource: MarketResource): number =>
  UNITS_PER_TRADE_PER_TICK / RESOURCES[resource].baseRarity;

/**
 * Total trade positions that `merchantCount` merchants can provide per tick.
 *
 * Each caravanserai adds a trade position to every merchant, so three
 * merchants and three caravanserai carry twelve positions.
 */
export const getTradeCapacity = (merchantCount: number, caravanseraiCount: number): number =>
  merchantCount * (TRADES_PER_MERCHANT + (caravanseraiCount * TRADES_PER_CARAVANSERAI));

/** Display metadata for the market rows, derived from RESOURCES. */
export const MARKET_RESOURCE_INFO: Record<MarketResource, { label: string; description: string }>
  = Object.fromEntries(
    MARKET_RESOURCES.map((key) => [key, {
      label: RESOURCES[key].name,
      description: RESOURCES[key].description,
    }]),
  ) as Record<MarketResource, { label: string; description: string }>;

/** Price the player pays to buy one unit of `resource`. */
export const getBuyPrice = (resource: MarketResource): number =>
  RESOURCE_BASE_FACTORS[resource] * BUY_PRICE_MULTIPLIER;

/** Price the player receives for selling one unit of `resource`. */
export const getSellPrice = (resource: MarketResource): number =>
  RESOURCE_BASE_FACTORS[resource] * SELL_PRICE_MULTIPLIER;

/**
 * The resources the gold tab lists as trades: every resource in `pinned`
 * (the trades active when the tab was opened) plus every resource with a buy
 * or sell order now, in market order. A pinned trade stays listed after its
 * order is cleared.
 */
export const getListedTrades = (
  pinned: readonly MarketResource[],
  orders: { buys: Partial<Record<string, number>>; sells: Partial<Record<string, number>> },
): MarketResource[] =>
  MARKET_RESOURCES.filter((key) =>
    pinned.includes(key) || (orders.buys[key] ?? 0) > 0 || (orders.sells[key] ?? 0) > 0,
  );

/** The trades held: every buy and sell order in `orders`, summed over resources. */
export const getMaintainedTrades = (
  orders: { buys: Partial<Record<string, number>>; sells: Partial<Record<string, number>> },
): number =>
  Object.values(orders.buys).reduce<number>((sum, count) => sum + (count ?? 0), 0)
  + Object.values(orders.sells).reduce<number>((sum, count) => sum + (count ?? 0), 0);

/** The resources that have a buy or sell order in `orders`. */
export const getOrderedResources = (
  orders: { buys: Partial<Record<string, number>>; sells: Partial<Record<string, number>> },
): MarketResource[] => getListedTrades([], orders);
