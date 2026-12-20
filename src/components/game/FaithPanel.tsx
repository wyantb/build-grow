import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { FAITH_BUYS, LINEAGE_STAT_GAIN, DEVOTION_MONUMENT_IDS, devotionMaxLevel, devotionName, devotionDescription, smithPerkStepDescription, SIMPLE_FAITH_BUY_IDS, LINEAGE_TAB_BUY_IDS, FAITH_TAB_IDS, type FaithTabId, isSimpleFaithBuyMaxed, simpleFaithBuyCost, SMITH_PERKS, SMITH_PERK_MAX_LEVEL, SINGLE_YIELD_MAX_LEVEL, SINGLE_YIELD_STEP_BONUS, singleYieldMultiplier, type SimpleFaithBuyId } from '../../data/faithBuys.js';
import { RESOURCES, type CappedResource, type ResourceEnum } from '../../data/resources.js';
import { SPECIES, STAT_LABELS, type StatName } from '../../data/species.js';
import Tooltip from '../ui/Tooltip.js';
import Dialog from '../ui/Dialog.js';

/**
 * The Faith Power panel, shown as a tab in the rebirth view.
 *
 * Faith Power is the rebirth-type prestige currency: earned at rebirth
 * (the friendly-village count) and spent here on permanent upgrades that
 * apply to every future world. Per `game_design/rebirth.md`, Faith is only
 * spent in the rebirth view, outside the world.
 */
const FaithPanel: Component = () => {
  const gameState = getGameState();

  const faith = createMemo(() => gameState.getFaithPower());

  // Lineage targets every species the rebirth knows about; the pending
  // rebirth's `after` holds exactly those. Fall back to human.
  const lineageSpecies = createMemo(() => {
    const pending = gameState.getPendingRebirth();
    const ids = pending ? Object.keys(pending.after) : ['human'];

    return SPECIES.filter((s) => ids.includes(s.id));
  });

  const [lineageSpeciesId, setLineageSpeciesId] = createSignal<string>(
    lineageSpecies()[0]?.id ?? 'human',
  );

  // Mana-related lineage and the trade options stay hidden until the avatar
  // has learned the matching skill (nothing grants them yet).
  const hasManaKnowledge = createMemo(() => gameState.hasSkill('mana_knowledge'));
  const lineageStats = createMemo(() => gameState.getOfferedLineageStats());

  // One tab per class of buy. A tab that offers nothing is not shown.
  const TAB_LABELS: Record<FaithTabId, string> = {
    upgrades: 'Upgrades',
    devotion: 'Monument Devotion',
    smithing: 'Smithing Perks',
    lineage: 'Lineage',
    vault: 'City Vault',
    trade: 'Trade',
  };
  const visibleTabs = createMemo(() => {
    const options = gameState.getFaithTabOptions();

    return FAITH_TAB_IDS.filter((tab) => options[tab].length > 0);
  });
  const newTabs = createMemo(() => gameState.getFaithTabsWithNewOptions());
  const [activeTab, setActiveTab] = createSignal<FaithTabId>('upgrades');
  const shownTab = createMemo(() => (visibleTabs().includes(activeTab()) ? activeTab() : 'upgrades'));

  // Viewing a tab marks every option it offers as seen, including one that
  // appears while the tab is open.
  createEffect(
    () => ({ tab: shownTab(), options: gameState.getFaithTabOptions()[shownTab()] }),
    ({ tab }) => gameState.markFaithTabSeen(tab),
  );

  // Finished one-time upgrades are tucked away unless the player asks.
  const [showCompleted, setShowCompleted] = createSignal(false);

  // Single Yield: the dialog lists every raw resource ever discovered.
  const [singleYieldOpen, setSingleYieldOpen] = createSignal(false);
  const singleYieldResources = createMemo(() => gameState.getSingleYieldDiscoveredResources());

  const cityVaultResources = createMemo(() => gameState.getCityVaultEligibleResources());

  const tradePartnerResources = createMemo(() => gameState.getTradePartnerEligibleResources());

  return (
    <div class="faith-panel" id="rebirth-faith-tab-content">
      <div class="faith-header">
        <h2>Faith Power</h2>
        <span class="faith-balance">
          {faith()} FP
        </span>
      </div>

      <p class="rebirth-hint">
        Permanent upgrades that apply to every future world. Spent here, in your lab, before beginning the loop anew.
      </p>

      <div class="faith-tabs">
        <For each={visibleTabs()}>
          {(tab) => (
            <button
              class={`tab ${shownTab() === tab ? 'active' : ''}`}
              type="button"
              onClick={() => setActiveTab(tab)}
            >
              {TAB_LABELS[tab]}
              {newTabs().includes(tab) ? ' (New!)' : ''}
            </button>
          )}
        </For>
      </div>

      {/* Simple one-time and repeatable % buys. */}
      <Show when={shownTab() === 'upgrades'}>
      <section class="faith-section">
        <h3>Upgrades</h3>
        <label class="faith-show-completed">
          <input
            type="checkbox"
            checked={showCompleted()}
            onChange={(e) => setShowCompleted(e.currentTarget.checked)}
          />
          Show completed
        </label>
        <div class="faith-buy-list">
          <For each={SIMPLE_FAITH_BUY_IDS}>
            {(id) => {
              const entry = FAITH_BUYS[id];
              const owned = createMemo(() => gameState.getFaithBuyCount(id));
              const affordable = createMemo(() => gameState.canAffordFaithBuy(id));
              const maxed = createMemo(() => isSimpleFaithBuyMaxed(id, owned()));
              const offered = createMemo(() => gameState.isFaithBuyOffered(id));

              return (
                <>
                <Show when={!LINEAGE_TAB_BUY_IDS.includes(id) && offered() && (!maxed() || showCompleted())}>
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">{entry.name}</span>
                    <span class="faith-buy-desc">{entry.description}</span>
                    {entry.repeatable && <span class="faith-buy-owned">Owned: {owned()}{entry.levelCosts ? ` / ${entry.levelCosts.length}` : ''}</span>}
                    {maxed() && !entry.repeatable && <span class="faith-buy-owned">Owned</span>}
                  </div>
                  <button
                    class="action-button"
                    type="button"
                    disabled={!affordable()}
                    onClick={() => gameState.purchaseFaithBuy(id as SimpleFaithBuyId)}
                  >
                    {maxed() && entry.levelCosts ? 'Maxed' : `${simpleFaithBuyCost(id, owned())} FP`}
                  </button>
                </div>
                </Show>
                {/* Single Yield sits directly below Yield. */}
                <Show when={id === 'yield'}>
                  <div class="faith-buy-row">
                    <div class="faith-buy-info">
                      <span class="faith-buy-name">Single Yield</span>
                      <span class="faith-buy-desc">
                        +{SINGLE_YIELD_STEP_BONUS * 100}% production of one raw resource per buy, up to {SINGLE_YIELD_MAX_LEVEL} buys each.
                        Owning all {SINGLE_YIELD_MAX_LEVEL} doubles that resource's boost.
                      </span>
                    </div>
                    <button
                      class="action-button"
                      type="button"
                      onClick={() => setSingleYieldOpen(true)}
                    >
                      Choose
                    </button>
                  </div>
                </Show>
                </>
              );
            }}
          </For>
        </div>
      </section>
      </Show>

      <Dialog
        open={singleYieldOpen()}
        onClose={() => setSingleYieldOpen(false)}
        title="Single Yield"
        panelId="single-yield-dialog"
      >
        <p class="rebirth-hint">
          Raw resources you've discovered. Each buy adds +{SINGLE_YIELD_STEP_BONUS * 100}% to that resource's
          production; the last buy doubles the whole boost.
        </p>
        <div class="faith-buy-list">
          <For each={singleYieldResources()}>
            {(resource) => {
              const level = createMemo(() => gameState.getSingleYieldLevel(resource));
              const cost = createMemo(() => gameState.getSingleYieldCost(resource));
              const affordable = createMemo(() => gameState.canAffordSingleYield(resource));

              return (
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">{RESOURCES[resource].name}</span>
                    <span class="faith-buy-owned">
                      Level {level()} of {SINGLE_YIELD_MAX_LEVEL} (x{singleYieldMultiplier(level())})
                    </span>
                  </div>
                  <Show
                    when={level() < SINGLE_YIELD_MAX_LEVEL}
                    fallback={<span class="faith-buy-owned">Maxed</span>}
                  >
                    <button
                      class="action-button"
                      type="button"
                      disabled={!affordable()}
                      onClick={() => gameState.purchaseSingleYield(resource)}
                    >
                      {cost()} FP
                    </button>
                  </Show>
                </div>
              );
            }}
          </For>
        </div>
      </Dialog>

      {/* Monument Devotion: one buy per monument, gating its production boost and cap bonus. */}
      <Show when={shownTab() === 'devotion'}>
      <section class="faith-section">
        <h3>Monument Devotion</h3>
        <p class="rebirth-hint">
          Each monument has its own upgrade series.
          Level 1 unlocks that monument's Temple Boost slots per instance (which boosts one job's production).
          Level 2 unlocks its capped-storage influence bonus (with a third monument).
        </p>
        <For each={DEVOTION_MONUMENT_IDS}>
          {(monumentId) => {
            const level = createMemo(() => gameState.getDevotionLevel(monumentId));
            const cost = createMemo(() => gameState.getDevotionCost(monumentId));
            const affordable = createMemo(() => gameState.canAffordDevotion(monumentId));
            const maxLevel = devotionMaxLevel(monumentId);

            return (
              <div class="faith-buy-row">
                <div class="faith-buy-info">
                  <span class="faith-buy-name">{devotionName(monumentId)}</span>
                  <span class="faith-buy-desc">{devotionDescription(monumentId)}</span>
                  <span class="faith-buy-owned">Level {level()} of {maxLevel}</span>
                </div>
                <Show
                  when={level() < maxLevel}
                  fallback={<span class="faith-buy-owned">Maxed</span>}
                >
                  <button
                    class="action-button"
                    type="button"
                    disabled={!affordable()}
                    onClick={() => gameState.purchaseDevotion(monumentId)}
                  >
                    {cost()} FP
                  </button>
                </Show>
              </div>
            );
          }}
        </For>
      </section>
      </Show>

      <Show when={shownTab() === 'smithing'}>
        <section class="faith-section">
          <h3>Smithing Perks</h3>
          <p class="rebirth-hint">
            Each smith perk is bought in two steps. Step 1 makes that smith's tool improvement
            multiply per worker instead of adding. Step 2 opens a tech that
            extends the same improvement to the matching metal caster.
          </p>
          <For each={SMITH_PERKS}>
            {(line) => {
              const level = createMemo(() => gameState.getSmithPerkLevel(line.smithJobId));
              const cost = createMemo(() => gameState.getSmithPerkCost(line.smithJobId));
              const affordable = createMemo(() => gameState.canAffordSmithPerk(line.smithJobId));
              const offered = createMemo(() => gameState.isSmithPerkOffered(line.smithJobId));

              return (
                <Show when={offered() && level() < SMITH_PERK_MAX_LEVEL}>
                  <div class="faith-buy-row">
                    <div class="faith-buy-info">
                      <span class="faith-buy-name">{line.name}</span>
                      <span class="faith-buy-desc">
                        {`Step ${level() + 1} of ${SMITH_PERK_MAX_LEVEL}: `}
                        {smithPerkStepDescription(line, level() === 0 ? 1 : 2)}
                      </span>
                    </div>
                    <button
                      class="action-button"
                      type="button"
                      disabled={!affordable()}
                      onClick={() => gameState.purchaseSmithPerk(line.smithJobId)}
                    >
                      {cost()} FP
                    </button>
                  </div>
                </Show>
              );
            }}
          </For>
        </section>
      </Show>

      {/* Lineage: +N to one species stat, cost by band. */}
      <Show when={shownTab() === 'lineage'}>
      <section class="faith-section">
        <h3>Lineage</h3>
        <p class="rebirth-hint">
          +2 to a species stat. Cost rises by 100-point band.{hasManaKnowledge() ? ' Aether Efficiency is 5x.' : ''}
        </p>
        <For each={LINEAGE_TAB_BUY_IDS}>
          {(id) => {
            const entry = FAITH_BUYS[id];
            const owned = createMemo(() => gameState.getFaithBuyCount(id));
            const maxed = createMemo(() => isSimpleFaithBuyMaxed(id, owned()));
            const affordable = createMemo(() => gameState.canAffordFaithBuy(id));

            return (
              <Show when={gameState.isFaithBuyOffered(id) || owned() > 0}>
                <div class="faith-buy-list">
                  <div class="faith-buy-row">
                    <div class="faith-buy-info">
                      <span class="faith-buy-name">{entry.name}</span>
                      <span class="faith-buy-desc">{entry.description}</span>
                      {maxed() && <span class="faith-buy-owned">Owned</span>}
                    </div>
                    <Show when={!maxed()}>
                      <button
                        class="action-button"
                        type="button"
                        disabled={!affordable()}
                        onClick={() => gameState.purchaseFaithBuy(id)}
                      >
                        {simpleFaithBuyCost(id, owned())} FP
                      </button>
                    </Show>
                  </div>
                </div>
              </Show>
            );
          }}
        </For>
        <div class="lineage-species-tabs">
          <For each={lineageSpecies()}>
            {(s) => (
              <button
                class={`tab ${lineageSpeciesId() === s.id ? 'active' : ''}`}
                type="button"
                onClick={() => setLineageSpeciesId(s.id)}
              >
                {s.name}
              </button>
            )}
          </For>
        </div>
        <div class="faith-buy-list">
          <For each={lineageStats()}>
            {(stat) => {
              const cost = createMemo(() =>
                gameState.getLineageCost(lineageSpeciesId(), stat as StatName),
              );
              const owned = createMemo(() =>
                gameState.getLineageCount(lineageSpeciesId(), stat as StatName),
              );
              const affordable = createMemo(() =>
                gameState.canAffordLineage(lineageSpeciesId(), stat as StatName),
              );

              // What the stat will be in the next world, before and after one
              // more buy: the rolled value (or the live one) plus the Lineage
              // gains already owned.
              const current = createMemo(() => {
                const pending = gameState.getPendingRebirth();
                const rolled = pending?.after[lineageSpeciesId()]?.[stat as StatName];
                const base = rolled ?? gameState.state.species[lineageSpeciesId()]?.stats[stat as StatName] ?? 0;

                return base + owned() * LINEAGE_STAT_GAIN;
              });

              return (
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">
                      {STAT_LABELS[stat]} ({current()} → {current() + LINEAGE_STAT_GAIN})
                    </span>
                    {owned() > 0 && <span class="faith-buy-owned">Owned: {owned()}</span>}
                  </div>
                  <button
                    class="action-button"
                    type="button"
                    disabled={!affordable()}
                    onClick={() => gameState.purchaseLineage(lineageSpeciesId(), stat as StatName)}
                  >
                    {cost()} FP
                  </button>
                </div>
              );
            }}
          </For>
        </div>
      </section>
      </Show>

      {/* City Vault: +flat storage to one resource, exponential per resource. */}
      <Show when={shownTab() === 'vault'}>
      <section class="faith-section">
        <h3>City Vault</h3>
        <p class="rebirth-hint">
          +{200} flat storage to the city center for one resource. Each next buy of a resource
          doubles in cost.
        </p>
        <div class="faith-buy-list">
          <For each={cityVaultResources()}>
            {(resource) => {
              const cost = createMemo(() => gameState.getCityVaultCost(resource as CappedResource));
              const owned = createMemo(() =>
                gameState.getCityVaultCount(resource as CappedResource),
              );
              const affordable = createMemo(() =>
                gameState.canAffordCityVault(resource as CappedResource),
              );

              return (
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">{RESOURCES[resource].name}</span>
                    {owned() > 0 && <span class="faith-buy-owned">Owned: {owned()}</span>}
                  </div>
                  <Tooltip
                    content={`+${200} storage to ${RESOURCES[resource].name} city-center cap`}
                    placement="top"
                  >
                    <button
                      class="action-button"
                      type="button"
                      disabled={!affordable()}
                      onClick={() => gameState.purchaseCityVault(resource as CappedResource)}
                    >
                      {cost()} FP
                    </button>
                  </Tooltip>
                </div>
              );
            }}
          </For>
        </div>
      </section>
      </Show>

      <Show when={shownTab() === 'trade'}>
      {/* Trade Partner: guarantee one resource is tradable at market. */}
      <section class="faith-section">
        <h3>Trade Partners</h3>
        <p class="rebirth-hint">
          Guarantee a resource is tradable at market without a friendly village. One-time per
          resource; cost is ceil(baseFactor) × 2.
        </p>
        <div class="faith-buy-list">
          <For each={tradePartnerResources()}>
            {(resource) => {
              const cost = createMemo(() =>
                gameState.getTradePartnerCost(resource as ResourceEnum),
              );
              const owned = createMemo(() =>
                gameState.getTradePartnerCount(resource as ResourceEnum),
              );
              const affordable = createMemo(() =>
                gameState.canAffordTradePartner(resource as ResourceEnum),
              );

              return (
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">{RESOURCES[resource].name}</span>
                    {owned() > 0 && <span class="faith-buy-owned">Partner secured</span>}
                  </div>
                  <Tooltip
                    content={`Guarantees ${RESOURCES[resource].name} can be traded at market in every future world`}
                    placement="top"
                  >
                    <button
                      class="action-button"
                      type="button"
                      disabled={!affordable()}
                      onClick={() => gameState.purchaseTradePartner(resource as ResourceEnum)}
                    >
                      {owned() > 0 ? 'Secured' : `${cost()} FP`}
                    </button>
                  </Tooltip>
                </div>
              );
            }}
          </For>
        </div>
      </section>

      {/* Extra Trade Routes: raise market/caravanserai copy cap. */}
      <section class="faith-section">
        <h3>Extra Trade Routes</h3>
        <p class="rebirth-hint">
          Raise the per-type cap on Markets and Caravanserai by one apiece, beyond the
          friendly-village allowance. Repeatable; cost doubles each buy.
        </p>
        {(() => {
          const owned = createMemo(() => gameState.getExtraTradeRoutesCount());
          const cost = createMemo(() => gameState.getExtraTradeRoutesCost());
          const affordable = createMemo(() => gameState.canAffordExtraTradeRoutes());

          return (
            <div class="faith-buy-row">
              <div class="faith-buy-info">
                <span class="faith-buy-name">Extra Trade Route</span>
                <span class="faith-buy-desc">+1 Market and +1 Caravanserai cap</span>
                {owned() > 0 && <span class="faith-buy-owned">Owned: {owned()}</span>}
              </div>
              <Tooltip
                content="Both the Market and Caravanserai may exceed the friendly-village cap by this many copies"
                placement="top"
              >
                <button
                  class="action-button"
                  type="button"
                  disabled={!affordable()}
                  onClick={() => gameState.purchaseExtraTradeRoutes()}
                >
                  {cost()} FP
                </button>
              </Tooltip>
            </div>
          );
        })()}
      </section>
      </Show>
    </div>
  );
};

export default FaithPanel;
