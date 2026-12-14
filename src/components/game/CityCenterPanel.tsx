import { createMemo, For, createSignal, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { formatNumber } from '../../utils/formatNumber.js';
import Tooltip from '../ui/Tooltip.js';
import Dialog from '../ui/Dialog.js';
import { CAPPED_RESOURCES, RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import type { Resource } from '../../types/worldState.js';
import { timeToIncome, timeToAvailable, formatTime } from '../../utils/formatTimeToAfford.js';
import {
  MONUMENTS,
  MONUMENT_STEPS,
  getMonumentType,
  WI_CAP_BONUS_DEVOTION_LEVEL,
  WI_CAP_BONUS_UNLOCK_COPIES,
  WI_TEMPLE_BOOST_DIVISOR,
} from '../../data/monuments.js';

/** A shared dialog that is currently open. */
type ActiveDialog = 'housing' | 'storage' | 'research' | null;

/**
 * One monument: how many copies stand, progress on the next, its bill, and
 * the build toggle. The engine owns every rule; this only reads and toggles.
 */
const MonumentGroup: Component<{ id: string }> = (props) => {
  const gameState = getGameState();
  const type = () => getMonumentType(props.id)!;

  const completed = createMemo(() => gameState.getMonumentCompleted(props.id));
  const effect = createMemo(() => gameState.getWiSlotEffects().find((e) => e.monumentId === props.id));
  const progress = createMemo(() => gameState.getMonumentProgress(props.id));
  const building = createMemo(() => gameState.isMonumentBuilding(props.id));
  const hasStorage = createMemo(() => gameState.hasStorageForMonumentStep(props.id));
  const cost = createMemo(() => Object.entries(gameState.getMonumentCopyCost(props.id)) as Array<[ResourceEnum, number]>);

  const resources = createMemo(() => gameState.getResources());
  const rates = createMemo(() => gameState.getResourceRates());
  const stepCostRecord = createMemo(() => {
    const out: Partial<Record<ResourceEnum, number>> = {};
    for (const [key, amount] of cost()) {
      out[key] = amount / MONUMENT_STEPS;
    }

    return out as Partial<Resource>;
  });
  const stepCost = createMemo(() => Object.entries(stepCostRecord()) as Array<[ResourceEnum, number]>);

  const affordableNow = createMemo(() => {
    for (const [key, amount] of stepCost()) {
      if (resources()[key] < amount) {return false;}
    }

    return true;
  });
  const statusText = () => {
    if (!building()) {return 'Paused';}
    if (affordableNow()) {return 'Building';}
    const ago = gameState.getMonumentLastStepAgo(props.id);

    return `Waiting for resources (last 1% build: ${ago === null ? 'none yet' : (ago < 1 ? 'just now' : `${formatTime(ago)} ago`)})`;
  };

  const toggle = () => {
    gameState.setMonumentBuilding(props.id, !building());
  };

  return (
    <Show when={gameState.isMonumentAvailable(props.id)}>
      <section class="city-section monument-group">
        <h3 class="city-section-heading">
          {type().name}
          <Tooltip
            content={
              <div class="tooltip-city-item">
                <div class="tooltip-description">{type().description}</div>
                <Show when={effect()}>
                  {(e) => (
                    <>
                      <div class="tooltip-divider" />
                      <div class={e().accrualUnlocked ? '' : 'tooltip-requirement'}>
                        Accrual (1st temple): all influence gain x{formatNumber(e().accrualFactor)}
                        {' '}(log{e().accrualBase} of WI({e().historyLookback})){e().accrualUnlocked ? '' : ' — locked'}
                      </div>
                      <div class="tooltip-divider" />
                      <div class={e().templeBoostUnlocked ? '' : 'tooltip-requirement'}>
                        {e().templeBoostUnlocked ? '' : <>Locked: missing Faith Power skill<br/></>}
                        <span class={e().templeBoostUnlocked ? '' : 'tooltip-struck'}>
                          Temple Boost (each temple): x{formatNumber(e().templeBoostFactor)} to one job you pick on the Jobs tab
                          {' '}
                          (1 + log{e().templeBoostBase}/{WI_TEMPLE_BOOST_DIVISOR} of WI({e().historyLookback}); {e().templeBoostSlots} {e().templeBoostSlots === 1 ? 'slot' : 'slots'})
                        </span>
                      </div>
                      <div class="tooltip-divider" />
                      <div class={e().capBonusUnlocked ? '' : 'tooltip-requirement'}>
                        {e().capBonusUnlocked ? '' : <>Locked: missing Faith Power skill or 3rd temple<br/></>}
                        <span class={e().capBonusUnlocked ? '' : 'tooltip-struck'}>
                          Capped storage (3rd temple): each capped resource adds temples x log10(cap) influence per second
                          {' '}
                          <span class={e().capBonusUnlocked ? '' : 'tooltip-struck'}>(now {e().capBonusCopies} x)</span>
                        </span>
                      </div>
                      <div class="tooltip-divider" />
                      <div>
                        This temple uses the {RESOURCES[e().influenceType].name} component of WI at the end of
                        {e().historyLookback === 1 ? ' your last loop' : ` the loop ${e().historyLookback} loops back`}
                        {` (aka WI(${e().historyLookback}) for this temple)`}
                      </div>
                    </>
                  )}
                </Show>
              </div>
            }
            placement="right"
          >
            <span class="info-icon" tabindex="0" aria-label={`About ${type().name}`}>i</span>
          </Tooltip>
        </h3>
        <div class="monument-status">
          <span>Built: {completed()}</span>
        </div>
        <div class="monument-cost">
          <For each={cost()}>
            {([key, amount]) => (
              <span class={`monument-cost-item ${gameState.state.resources[key] >= amount / MONUMENT_STEPS ? '' : 'monument-cost-short'}`}>
                {RESOURCES[key].name}: {formatNumber(amount)}
              </span>
            )}
          </For>
        </div>
        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-description">
                {building()
                  ? 'Building: each time the stock covers a 1% step, it is bought. Click to pause.'
                  : 'Click to start building. Each 1% step is bought as soon as the stock covers it.'}
              </div>
              <div class="tooltip-divider" />
              <div class="tooltip-costs">
                <For each={stepCost()}>
                  {([key, amount]) => (
                    <span class={`cost ${resources()[key] >= amount ? '' : 'cost-unaffordable'}`}>
                      {formatNumber(amount)} {RESOURCES[key].name}
                    </span>
                  )}
                </For>
              </div>
              <div class="tooltip-divider" />
              <div class="tooltip-time">To buy 1% at current income: {formatTime(timeToIncome(stepCostRecord(), rates()) ?? 0)}</div>
              <div class="tooltip-available">1% progress available in: {formatTime(timeToAvailable(stepCostRecord(), rates(), resources()) ?? 0)}</div>
              <Show when={!hasStorage()}>
                <div class="tooltip-requirement">Insufficient storage to build</div>
              </Show>
            </div>
          }
          placement="top"
        >
          <button
            class={`city-source-btn monument-toggle ${building() ? 'active' : ''}`}
            disabled={!building() && !hasStorage()}
            onClick={toggle}
          >
            <span
              class="monument-toggle-fill"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={MONUMENT_STEPS}
              aria-valuenow={progress()}
              style={{ width: `${progress()}%` }}
            />
            <span class="city-source-name monument-toggle-text">{statusText()}</span>
            <span class="city-source-value monument-toggle-text">{progress()}% · {building() ? 'click to pause' : 'click to build'}</span>
          </button>
        </Tooltip>
      </section>
    </Show>
  );
};

const CityCenterPanel: Component = () => {
  const gameState = getGameState();
  const [activeDialog, setActiveDialog] = createSignal<ActiveDialog>(null);

  const popCapacity = createMemo(() => gameState.getPopulationCapacity());
  const cityHousing = createMemo(() => gameState.state.cityCenter.housing);

  const openDialog = (dialog: ActiveDialog) => setActiveDialog(dialog);
  const closeDialog = () => setActiveDialog(null);

  return (
    <div class="city-center-panel">
      {/* The City Center's own buttons share one group. */}
      <section class="city-section">
        <h3 class="city-section-heading">City Center</h3>
        <div class="city-source-row">
        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-city-title">City Housing</div>
              <div class="tooltip-divider" />
              <div class="tooltip-description">The core of your community center, this housing supports your initial population.</div>
              <div class="tooltip-divider" />
              <div class="tooltip-city-stat">Provides {cityHousing()} housing</div>
            </div>
          }
          placement="top"
        >
          <button
            class="city-source-btn"
            onClick={() => openDialog('housing')}
          >
            <span class="city-source-name">City Housing</span>
            <span class="city-source-value">{cityHousing()} housing</span>
          </button>
        </Tooltip>

        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-city-title">City Storage</div>
              <div class="tooltip-divider" />
              <div class="tooltip-description">The city center provides a small amount of base storage for all resources.</div>
            </div>
          }
          placement="top"
        >
          <button
            class="city-source-btn"
            onClick={() => openDialog('storage')}
          >
            <span class="city-source-name">City Storage</span>
            <span class="city-source-value">View all resources</span>
          </button>
        </Tooltip>

        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-city-title">City Library</div>
              <div class="tooltip-divider" />
              <div class="tooltip-description">The city library provides a place to store the research your people discover.</div>
              <div class="tooltip-divider" />
              <div class="tooltip-city-stat">Capacity: {formatNumber(gameState.state.cityCenter.storage.research)} research</div>
            </div>
          }
          placement="top"
        >
          <button
            class="city-source-btn"
            onClick={() => openDialog('research')}
          >
            <span class="city-source-name">City Library</span>
            <span class="city-source-value">{formatNumber(gameState.getMaxStorage('research'))} research</span>
          </button>
        </Tooltip>
        </div>
      </section>

      {/* One group per monument that is available. */}
      <For each={MONUMENTS}>
        {(monument) => <MonumentGroup id={monument.id} />}
      </For>

      {/* Population Breakdown Dialog */}
      <Dialog
        open={activeDialog() === 'housing'}
        onClose={closeDialog}
        title="Maximum Population"
      >
        <div class="dialog-total">Total: {popCapacity()} population</div>
        <div class="dialog-divider" />
        <For each={gameState.getHousingBreakdown()}>
          {(entry) => (
            <div class="dialog-row">
              <span class="dialog-label">{entry.label}</span>
              <span class="dialog-value">{entry.value}</span>
            </div>
          )}
        </For>
      </Dialog>

      {/* Storage Breakdown Dialog — all capped resources */}
      <Dialog
        open={activeDialog() === 'storage' || activeDialog() === 'research'}
        onClose={closeDialog}
        title="Storage Capacity"
      >
        <For each={CAPPED_RESOURCES}>
          {(resource) => {
            if (resource === 'research' && activeDialog() !== 'research') {
              return;
            }
            if (resource !== 'research' && activeDialog() === 'research') {
              return;
            }

            const breakdown = () => gameState.getStorageBreakdown(resource);
            const maxStorage = () => gameState.getMaxStorage(resource);
            const entries = () => breakdown();
            const hasEntries = () => entries().length > 0;

            return (
              <Show when={hasEntries()}>
                <>
                  <div class="dialog-resource-header">{RESOURCES[resource].name}</div>
                  <For each={entries()}>
                    {(entry) => (
                      <div class="dialog-row">
                        <span class="dialog-label">{entry.label}</span>
                        <span class="dialog-value">{formatNumber(entry.value)}</span>
                      </div>
                    )}
                  </For>
                  <div class="dialog-row dialog-total-row">
                    <span class="dialog-label">Total {RESOURCES[resource].name}</span>
                    <span class="dialog-value">{formatNumber(maxStorage())}</span>
                  </div>
                  <div class="dialog-divider" />
                </>
              </Show>
            );
          }}
        </For>
      </Dialog>
    </div>
  );
};

export default CityCenterPanel;
