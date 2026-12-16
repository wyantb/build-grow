import { createMemo, For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { getGameState } from '../../hooks/useGameState.js';
import { formatExact, formatNumber } from '../../utils/formatNumber.js';
import { timeToFull, formatTime } from '../../utils/formatTimeToAfford.js';
import Tooltip from '../ui/Tooltip.js';
import { WarningIcon } from '../ui/icons.js';
import { RESOURCES, RAW_MATERIAL_RESOURCES, MANUFACTURED_RESOURCES, METAPHYSICAL_RESOURCES, INFLUENCE_RESOURCES } from '../../data/resources.js';
import type { ResourceEnum, ResourceEntry, CappedResource } from '../../data/resources.js';
import { focusResource, clearResourceFocus } from '../../hooks/useResourceFocus.js';
import { getResourceTab, openResourceTab, isResourceTabTarget, pinTrades } from '../../hooks/useResourceTab.js';
import { getOrderedResources } from '../../data/market.js';
import type { VillageTab } from '../../App.js';

type ResourceRowDef = {
  key: ResourceEnum;
  cappedKey?: CappedResource | undefined;
};

/**
 * The resource rows above the first divider.
 *
 * Gold and research are the economy; food is sustenance. None of these
 * are production-focused, though food has a rate.
 */
const STANDARD_ROWS: ResourceRowDef[] = [
  { key: 'gold' },
  { key: 'research', cappedKey: 'research' },
  { key: 'food', cappedKey: 'food' },
];

/**
 * Raw materials: harvested or gathered directly from the world.
 * Derived from RESOURCES category.
 */
const RAW_MATERIAL_ROWS: ResourceRowDef[] = RAW_MATERIAL_RESOURCES.map(
  (key) => ({ key, cappedKey: key as CappedResource }),
);

/**
 * Manufactured resources: crafted from raw materials.
 * Derived from RESOURCES category. Clay appears only after clay making is
 * researched; more manufactured resources will appear here later.
 */
const MANUFACTURED_ROWS: ResourceRowDef[] = MANUFACTURED_RESOURCES.map(
  (key) => ({ key, cappedKey: key as CappedResource }),
);

const METAPHYSICAL_ROWS: ResourceRowDef[] = METAPHYSICAL_RESOURCES.map(
  (key) => ({ key, cappedKey: RESOURCES[key].capped ? key as CappedResource : undefined }),
);

// Influence resources (cultural influence, carried across rebirth) are
// shown only in debug builds, so a developer can watch the production
// breakdown while tuning the drama chain. They are not part of the shipped
// resource panel.
const INFLUENCE_ROWS: ResourceRowDef[] = INFLUENCE_RESOURCES.map((key) => ({ key }));

const ResourceRow = (props: {
  row: ResourceRowDef;
  rates: () => { [K in ResourceEnum]: number };
  openTab: (tab: VillageTab) => void;
}) => {
  const gameState = getGameState();

  // The row's own stall. The engine flags a resource the instant a tick
  // cannot supply it and keeps it flagged while a shortage tick occurred
  // within the last STALL_WARNING_SECONDS, so a stall entry here means the
  // warning is live.
  const stall = () =>
    gameState.getProductionStalls().find((entry) => entry.resource === props.row.key);
  const isStalled = () => stall() !== undefined;

  // World Influence is derived (the live sum of cultural + production +
  // scientific influence), never stored in state.resources. Read the three
  // component leaves from the reactive store so the amount updates each
  // tick — delegating to the engine would read its plain state, which is
  // invisible to the Solid store and would freeze the counter.
  const amount = (): number => {
    if (props.row.key === 'world_influence') {
      const r = gameState.getResources();

      return r.cultural_influence + r.production_influence + r.scientific_influence;
    }

    return gameState.getResources()[props.row.key];
  };

  const amountDisplay = (): JSX.Element => {
    if (!props.row.cappedKey) {
      return formatNumber(amount());
    }

    const resourceAmount = amount();
    const cap = gameState.getMaxStorage(props.row.cappedKey);
    const isFull = resourceAmount >= cap;

    if (isFull) {
      return (
        <>
          <span class="pill pill-capped">CAP</span> @ {formatNumber(cap)}
        </>
      );
    }

    return <>{formatNumber(resourceAmount)} / {formatNumber(cap)}</>;
  };

  // A resource sitting at its storage cap shows its rate muted: the income
  // is going to waste.
  const isAtCap = (): boolean => {
    const key = props.row.cappedKey;

    return key !== undefined && amount() >= gameState.getMaxStorage(key);
  };

  const amountTooltip = (): JSX.Element => {
    if (!props.row.cappedKey) {
      return formatExact(amount());
    }

    const cap = gameState.getMaxStorage(props.row.cappedKey);
    const breakdown = gameState.getStorageBreakdown(props.row.cappedKey);

    return (
      <div>
        <div>
          {formatExact(amount())} / {formatExact(cap)}
        </div>
        <div class="tooltip-divider" />
        <div class="tooltip-storage-header">Storage</div>
        <For each={breakdown.filter((entry) => entry.percent === undefined)}>
          {(entry) => (
            <div class="tooltip-storage-line">
              +{formatExact(entry.value)} from {entry.label.toLowerCase()}
            </div>
          )}
        </For>
        <For each={breakdown.filter((entry) => entry.percent !== undefined)}>
          {(entry) => (
            <>
              <div class="tooltip-divider" />
              <div class="tooltip-storage-line">
                +{formatExact(entry.value)} from {entry.label.toLowerCase()} (+{entry.percent}%)
              </div>
            </>
          )}
        </For>
      </div>
    );
  };

  const rateTooltip = (): JSX.Element => {
    const rate = props.rates()[props.row.key];
    const parts: JSX.Element[] = [
      isAtCap()
        ? <div>Capped; contributing to influence instead.</div>
        : <div>Changes by {formatNumber(rate)} per second.</div>,
    ];

    const breakdown = gameState.getResourceBreakdown(props.row.key);

    if (breakdown.producers.length > 0) {
      parts.push(<div class="tooltip-divider" />);
      parts.push(<div class="tooltip-storage-header">Producing</div>);
      for (const entry of breakdown.producers) {
        parts.push(
          <div class="tooltip-storage-line">
            {entry.label}: +{formatNumber(entry.value)}/s
          </div>,
        );
      }
    }

    if (breakdown.consumers.length > 0) {
      parts.push(<div class="tooltip-divider" />);
      parts.push(<div class="tooltip-storage-header">Consuming</div>);
      for (const entry of breakdown.consumers) {
        parts.push(
          <div class="tooltip-storage-line">
            {entry.label}: -{formatNumber(entry.value)}/s
          </div>,
        );
      }
    }

    if (breakdown.multipliers.length > 0) {
      parts.push(<div class="tooltip-divider" />);
      parts.push(<div class="tooltip-storage-header">Multipliers</div>);
      for (const entry of breakdown.multipliers) {
        parts.push(
          <div class="tooltip-storage-line">
            {entry.label}: ×{formatNumber(entry.value)}
          </div>,
        );
      }
    }

    // Accrued influence resources (cultural / production / scientific): a
    // per-source breakdown of what feeds this component of World Influence.
    // world_influence is derived and returns no breakdown.
    const influenceSources = gameState.getInfluenceBreakdown(props.row.key);
    if (influenceSources.length > 0) {
      parts.push(<div class="tooltip-divider" />);
      parts.push(<div class="tooltip-storage-header">Contributions</div>);
      for (const entry of influenceSources) {
        parts.push(
          <div class="tooltip-storage-line">
            {entry.label}: +{formatNumber(entry.value)}/s
          </div>,
        );
      }
    }

    const currentStall = stall();
    if (currentStall) {
      parts.push(<div class="tooltip-divider" />);
      const message = currentStall.kind === 'input'
        ? `In short supply for ${Math.floor(currentStall.seconds)}s: ${currentStall.jobs.join(', ')} cannot get enough.`
        : currentStall.kind === 'gate'
          ? `Idle for ${Math.floor(currentStall.seconds)}s: ${currentStall.jobs.join(', ')} need a bronzesmith or blacksmith producing tools.`
          : `No production for ${Math.floor(currentStall.seconds)}s: ${currentStall.jobs.join(', ')} waiting on inputs.`;
      parts.push(<div class="tooltip-storage-line">{message}</div>);
    }

    if (props.row.cappedKey) {
      const amount = gameState.getResources()[props.row.key];
      const maxStorage = gameState.getMaxStorage(props.row.cappedKey);
      const ttf = timeToFull(amount, maxStorage, rate);

      parts.push(<div class="tooltip-divider" />);
      parts.push(<div>Time to full: {formatTime(ttf ?? 0)}</div>);
    }

    return <>{parts}</>;
  };

  // Clicking a resource row opens the resource tab on that resource and
  // jumps to it; clicking the shown resource again just returns to the tab. Ignored for resources with no jobs to list (the
  // influences), so a click on those is a no-op rather than a silent failure.
  // Opening the gold tab pins the trades active at that moment.
  const onRowClick = (): void => {
    if (!isResourceTabTarget(props.row.key)) {return;}
    if (openResourceTab(props.row.key)) {
      if (props.row.key === 'gold') {
        pinTrades(getOrderedResources(gameState.getMarketOrders()));
      }
      props.openTab('resource');
    }
  };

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
        <span class={{
          'resource-rate': true,
          'positive': props.rates()[props.row.key] > 0,
          'negative': props.rates()[props.row.key] < 0,
          'resource-rate-capped': isAtCap(),
        }}>
          {props.rates()[props.row.key] === 0
            ? '-'
            : <>{props.rates()[props.row.key] >= 0 ? '+' : ''}{formatNumber(props.rates()[props.row.key])}/s</>
          }
          <Show when={isStalled()}>
            <span class="resource-stall-icon">
              <WarningIcon title={
                stall()?.kind === 'input' ? 'In short supply'
                  : stall()?.kind === 'gate' ? 'Needs a tool forge'
                    : 'Production stalled'
              } />
            </span>
          </Show>
        </span>
      </Tooltip>
    </div>
  );
};

/** Whether the resource's tech and skill gates are all met. */
const useResourceVisible = (key: ResourceEnum): (() => boolean) => {
  const gameState = getGameState();
  const { unlocksTech, requiresSkills, revealedBySkills } = RESOURCES[key] as ResourceEntry;

  const revealed = (): boolean => {
    if (!unlocksTech && !revealedBySkills) {return true;}
    if (unlocksTech && gameState.isTechnologyResearched(unlocksTech)) {return true;}

    return (revealedBySkills ?? []).some((skill) => gameState.hasSkill(skill));
  };

  return () => revealed()
    && gameState.isResourceRevealedByVillage(key)
    && (requiresSkills ?? []).every((skill) => gameState.hasSkill(skill));
};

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
        onClick={() => {
          if (openResourceTab('population')) {
            props.openTab('resource');
          }
        }}
      >
        <Tooltip
          content="Your people. Assign them to jobs to produce resources and grow the civilization."
          placement="right"
        >
          <span class="resource-name">Population</span>
        </Tooltip>
        <Tooltip
          content={(
            <div>
              <div>{gameState.getPopulation()} / {gameState.getPopulationCapacity()}</div>
              <div class="tooltip-divider" />
              <For each={Object.entries(gameState.state.species).filter(([, species]) => species.count > 0)}>
                {(entry) => (
                  <div class="tooltip-storage-line">{entry[1].name}: {entry[1].count}</div>
                )}
              </For>
              <div class="tooltip-divider" />
              <div class="tooltip-storage-header">Housing</div>
              <For each={gameState.getHousingBreakdown()}>
                {(entry) => (
                  <div class="tooltip-storage-line">
                    +{formatExact(entry.value)} from {entry.label.toLowerCase()}
                  </div>
                )}
              </For>
            </div>
          )}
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
          // already in STANDARD
          if (row.key === 'food') {
            return;
          }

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
            if (row.key === 'gold' || row.key === 'research') {
              return;
            }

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
            <span class="resource-amount">{formatNumber(row.total)}</span>
            <span class="resource-rate">-</span>
          </div>
        )}
      </For>
      <Show when={gameState.getFaithPower() > 0}>
        <div class="solid-resource-divider" />
        <div class="resource-row faith-row">
          <Tooltip
            content="Your people's faith in you; the truest power. It courses through you; you'll find many uses for it in this dangerous universe."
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
