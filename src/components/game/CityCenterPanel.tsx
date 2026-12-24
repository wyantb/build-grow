import { createMemo, For, createSignal, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { formatNumber, formatPercent, formatRatePercent } from '../../utils/formatNumber.js';
import Tooltip from '../ui/Tooltip.js';
import Dialog from '../ui/Dialog.js';
import { CancelChallengeControl } from './ChallengeControls.js';
import { WarningIcon } from '../ui/icons.js';
import { CAPPED_RESOURCES, RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import type { Resource } from '../../types/worldState.js';
import DiffusingAether from './DiffusingAether.js';
import { timeToIncome, timeToAvailable, formatTime } from '../../utils/formatTimeToAfford.js';
import { ROCKET } from '../../data/rocket.js';
import { MONUMENTS, MONUMENT_STEPS, getMonumentType, getNextFaithCopy, monumentGrantsFaith, WI_TEMPLE_BOOST_DIVISOR } from '../../data/monuments.js';

/** The City Center's sections: everything, just the monuments, or just the projects. */
type CityCenterTab = 'all' | 'monuments' | 'projects' | 'diffusing';

const CITY_CENTER_TABS: ReadonlyArray<{ id: CityCenterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'monuments', label: 'Monuments' },
  { id: 'projects', label: 'Projects' },
  { id: 'diffusing', label: 'Diffusing Aether' },
];

/** A shared dialog that is currently open. */
type ActiveDialog = 'housing' | 'storage' | 'research' | null;

/**
 * The target field of a build: a text box plus a dropdown of the targets on
 * offer. Empty means the next click on Build aims at one more copy. Typing any
 * whole number works; the engine clamps it and the field shows what it kept.
 * With no option on offer the field is disabled.
 */
const TargetInput: Component<{
  label: string;
  value: number | null;
  options: number[];
  onSet: (target: number | null) => void;
}> = (props) => {
  const [open, setOpen] = createSignal(false);
  const disabled = () => props.options.length === 0;
  let input: HTMLInputElement | undefined;

  const commit = (raw: string) => {
    const trimmed = raw.trim();
    props.onSet(trimmed === '' ? null : Number(trimmed));
    if (input) {input.value = props.value === null ? '' : String(props.value);}
  };

  return (
    <div
      class="build-target"
      onFocusOut={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {setOpen(false);}
      }}
    >
      <span>Target</span>
      <input
        ref={input}
        type="text"
        inputmode="numeric"
        placeholder="next"
        aria-label={props.label}
        disabled={disabled()}
        value={props.value ?? ''}
        onChange={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {commit(e.currentTarget.value); setOpen(false);}
          if (e.key === 'Escape') {setOpen(false);}
        }}
      />
      <button
        class="build-target-toggle"
        aria-label={`${props.label} options`}
        aria-expanded={open() ? 'true' : 'false'}
        disabled={disabled()}
        onClick={() => setOpen(!open())}
      >
        ▾
      </button>
      <Show when={open() && !disabled()}>
        <div class="temple-boost-dropdown build-target-dropdown" role="listbox">
          <For each={props.options}>
            {(option) => (
              <button
                class={`temple-boost-option ${props.value === option ? 'temple-boost-current' : ''}`}
                role="option"
                aria-selected={props.value === option ? 'true' : 'false'}
                onClick={() => {
                  props.onSet(option);
                  setOpen(false);
                }}
              >
                {option}
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};

/** The whole numbers from `from` to `to`, both included (empty when `to < from`). */
const countRange = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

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

  const [detailsOpen, setDetailsOpen] = createSignal(false);
  // The first few copies that earn Faith Power, from the def's rule.
  const faithCopies = () => Array.from({ length: 8 }, (_, i) => i + 1).filter(monumentGrantsFaith);

  const toggle = () => {
    gameState.setMonumentBuilding(props.id, !building());
  };

  return (
    <Show when={gameState.isMonumentAvailable(props.id)}>
      <section class="city-section monument-group">
        <h3 class="city-section-heading">
          {type().name}
          {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
          <button class="info-button" type="button" aria-label={`About ${type().name}`} onClick={() => setDetailsOpen(true)}>Details</button>
        </h3>
        <div class="monument-status">
          <span>Built: {completed()}</span>
          <TargetInput
            label={`${type().name} target`}
            value={gameState.getMonumentTarget(props.id)}
            options={countRange(completed() + 1, gameState.getMonumentMaxTarget(props.id))}
            onSet={(target) => gameState.setMonumentTarget(props.id, target)}
          />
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
        <Dialog open={detailsOpen()} onClose={() => setDetailsOpen(false)} title={type().name}>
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
            <div class="tooltip-divider" />
            {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
            <div>
              Faith Power: each temple type earns Faith Power when its 1st and 2nd copies are finished, and then at every even copy after that.
              {' '}Copies that earn it: {faithCopies().join(', ')}, and so on. Built: {completed()}; the next copy that earns Faith Power is copy {getNextFaithCopy(completed())}.
            </div>
          </div>
        </Dialog>
      </section>
    </Show>
  );
};

/**
 * The influence compaction project: copies finished this loop, progress on the
 * next, its influence bill and the build toggle. The engine owns every rule;
 * this only reads and toggles.
 */
const CompactionGroup: Component = () => {
  const gameState = getGameState();
  const idle = createMemo(() => gameState.getJobWarnings().some((w) => w.kind === 'idle_compactor'));
  const unstaffed = createMemo(() => gameState.getJobWarnings().some((w) => w.kind === 'unstaffed_project'));

  const completed = createMemo(() => gameState.getCompactionCompleted());
  const progress = createMemo(() => gameState.getCompactionProgress());
  const building = createMemo(() => gameState.isCompactionBuilding());
  const rate = createMemo(() => gameState.getCompactionRatePerSecond());
  const cost = createMemo(() => gameState.getCompactionCopyCost());
  const status = createMemo(() => gameState.getCompactionStatus());

  const statusText = () => {
    switch (status()) {
      case 'paused': return 'Paused';
      case 'unstaffed': return 'No compactor at work';
      case 'waiting': return 'Waiting for influence';
      default: return 'Compacting';
    }
  };

  return (
    <Show when={gameState.isCompactionAvailable()}>
      <section class="city-section monument-group">
        <h3 class="city-section-heading">
          Influence Compaction
          <Tooltip
            content={
              <div class="tooltip-city-item">
                {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
                <div class="tooltip-description">
                  The compactors press influence into something denser. Each finished copy is compacted influence you spend on equipment at time travel. Compactors build continuously, and every tick's share of the bill is drawn from your largest non-world influence.
                </div>
                <div class="tooltip-divider" />
                <div>Staffed {gameState.state.jobs['compactor']?.name ?? 'compactors'} build {formatRatePercent(rate())} of a copy per second.</div>
              </div>
            }
            placement="right"
          >
            {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
            <button class="info-button" type="button" aria-label="About Influence Compaction">Info</button>
          </Tooltip>
          <Show when={idle()}>
            {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
            <Tooltip content="Your compactors are idle: switch the compaction project on." placement="right">
              <span class="job-warning-icon" tabindex="0"><WarningIcon /></span>
            </Tooltip>
          </Show>
          <Show when={unstaffed()}>
            {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
            <Tooltip content="Nobody is working as a compactor, so this project makes no progress. Assign compactors on the Jobs tab." placement="right">
              <span class="job-warning-icon" tabindex="0"><WarningIcon /></span>
            </Tooltip>
          </Show>
        </h3>
        <div class="monument-status">
          <span>Compacted this loop: {completed()}</span>
          <TargetInput
            label="Compaction target"
            options={countRange(gameState.getCompactionCompleted() + 1, gameState.getCompactionCompleted() + 10)}
            value={gameState.getCompactionTarget()}
            onSet={(target) => gameState.setCompactionTarget(target)}
          />
        </div>
        <div class="monument-cost">
          <span class="monument-cost-item">
            {formatNumber(cost())} influence, from your largest{status() === 'waiting' ? ' (Waiting for influence)' : ''}
          </span>
        </div>
        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-description">
                {building()
                  ? 'Compacting: progress is kept when paused. Click to pause.'
                  : 'Click to start compacting. The toggle turns itself off when a copy finishes.'}
              </div>
              <div class="tooltip-divider" />
              <div>Rate: {formatRatePercent(rate())} of a copy per second</div>
              <Show when={rate() > 0}>
                <div>Time per copy: {formatTime(1 / rate())}</div>
              </Show>
            </div>
          }
          placement="top"
        >
          <button
            class={`city-source-btn monument-toggle ${building() ? 'active' : ''}`}
            onClick={() => gameState.setCompactionBuilding(!building())}
          >
            <span
              class="monument-toggle-fill"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.floor(progress() * 100)}
              style={{ width: `${progress() * 100}%` }}
            />
            <span class="city-source-name monument-toggle-text">{statusText()}</span>
            <span class="city-source-value monument-toggle-text">{formatPercent(progress())} · {building() ? 'click to pause' : 'click to build'}</span>
          </button>
        </Tooltip>
      </section>
    </Show>
  );
};

/** The label of a rocket stage's status. */
const rocketStatusText = (status: string): string => {
  switch (status) {
    case 'locked': return 'Locked';
    case 'done': return 'Done';
    case 'paused': return 'Paused';
    case 'storage': return 'Storage too small';
    case 'waiting': return 'Waiting for resources';
    default: return 'Building';
  }
};

/**
 * The rocket project, laid out like a monument: the current stage's whole bill,
 * one progress-bar switch that builds every stage in order, and, once every
 * stage is built, the Launch button. The All stages button opens the only view that
 * lists all stages together. The engine owns every rule; this only reads and
 * toggles.
 */
const RocketGroup: Component = () => {
  const gameState = getGameState();
  const [partsOpen, setPartsOpen] = createSignal(false);
  const resources = createMemo(() => gameState.getResources());
  const rates = createMemo(() => gameState.getResourceRates());
  const building = createMemo(() => gameState.isRocketBuilding());
  const stageNumber = createMemo(() => gameState.getRocketStageNumber());
  const stageCount = ROCKET.stages.length + 1;
  const launching = createMemo(() => gameState.isRocketBuilt());
  const stage = createMemo(() => ROCKET.stages[Math.min(stageNumber(), ROCKET.stages.length) - 1]!);
  const status = createMemo(() => gameState.getRocketStageStatus(stage().id));
  const progress = createMemo(() => gameState.getRocketStageProgress(stage().id));
  const hasStorage = createMemo(() => gameState.hasStorageForRocketStep(stage().id));
  // The list above the button: the current stage's whole bill, or the launch bill.
  const bill = createMemo(() => Object.entries(launching() ? ROCKET.launchCost : stage().cost) as Array<[ResourceEnum, number]>);
  const stepCostRecord = createMemo(() => gameState.getRocketStepCost(stage().id) as Partial<Resource>);
  const stepCost = createMemo(() => Object.entries(stepCostRecord()) as Array<[ResourceEnum, number]>);
  // Short of the whole launch bill, or of one step of the stage, reads red.
  const isShort = (key: ResourceEnum, amount: number) =>
    resources()[key] < (launching() ? amount : amount / MONUMENT_STEPS);

  return (
    <Show when={gameState.isRocketAvailable()}>
      <section class="city-section monument-group">
        <h3 class="city-section-heading">
          {ROCKET.name}
          {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
          <Tooltip content="See every stage of the rocket and its bill" placement="right">
            <button class="info-button" type="button" aria-label="Rocket stages" onClick={() => setPartsOpen(true)}>All stages</button>
          </Tooltip>
        </h3>
        <div class="monument-status">
          <span>Stage: {stageNumber()} / {stageCount}</span>
        </div>
        <Tooltip
          content={
            <div class="tooltip-city-item">
              <div class="tooltip-description">{launching() ? 'Held in stock and spent on launch.' : `${stage().name}: each 1% step costs`}</div>
              <Show when={!launching()}>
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
              </Show>
            </div>
          }
          placement="top"
        >
          <div class="monument-cost">
            <For each={bill()}>
              {([key, amount]) => (
                <span class={`monument-cost-item ${isShort(key, amount) ? 'monument-cost-short' : ''}`}>
                  {RESOURCES[key].name}: {formatNumber(amount)}
                </span>
              )}
            </For>
          </div>
        </Tooltip>
        <Show when={!launching()}>
            <Tooltip
              content={
                <div class="tooltip-city-item">
                  <div class="tooltip-description">
                    {building()
                      ? 'Building: each time the stock covers a 1% step, it is bought, stage after stage. Click to pause.'
                      : 'Click to build every stage in order. Each 1% step is bought as soon as the stock covers it.'}
                  </div>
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
                onClick={() => gameState.setRocketBuilding(!building())}
              >
                <span
                  class="monument-toggle-fill"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={MONUMENT_STEPS}
                  aria-valuenow={progress()}
                  style={{ width: `${progress()}%` }}
                />
                <span class="city-source-name monument-toggle-text">{rocketStatusText(status())}</span>
                <span class="city-source-value monument-toggle-text">{progress()}% · {building() ? 'click to pause' : 'click to build'}</span>
              </button>
            </Tooltip>
        </Show>
        <Show when={launching()}>
          <button
            class="city-source-btn monument-toggle"
            disabled={!gameState.canLaunchRocket()}
            onClick={() => gameState.launchRocket()}
          >
            <span class="city-source-name monument-toggle-text">{gameState.isRocketLaunched() ? 'Launched' : 'Launch'}</span>
            {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
            <span class="city-source-value monument-toggle-text">
              {gameState.isRocketLaunched() ? '' : gameState.canLaunchRocket() ? 'click to launch' : 'locked: hold the fuel'}
            </span>
          </button>
        </Show>

        <Dialog open={partsOpen()} onClose={() => setPartsOpen(false)} title="Rocket stages">
          <div class="tooltip-description">{ROCKET.description}</div>
          <div class="dialog-divider" />
          <For each={ROCKET.stages}>
            {(entry) => (
              <>
                <div class="dialog-resource-header">
                  {entry.name} · {gameState.getRocketStageProgress(entry.id)}% · {rocketStatusText(gameState.getRocketStageStatus(entry.id))}
                </div>
                <div class="monument-cost">
                  <For each={Object.entries(entry.cost) as Array<[ResourceEnum, number]>}>
                    {([key, amount]) => (
                      <span class="monument-cost-item">{RESOURCES[key].name}: {formatNumber(amount)}</span>
                    )}
                  </For>
                </div>
                <div class="dialog-divider" />
              </>
            )}
          </For>
          <div class="dialog-resource-header">Launch</div>
          <div class="monument-cost">
            <For each={Object.entries(ROCKET.launchCost) as Array<[ResourceEnum, number]>}>
              {([key, amount]) => (
                <span class="monument-cost-item">{RESOURCES[key].name}: {formatNumber(amount)}</span>
              )}
            </For>
          </div>
        </Dialog>
      </section>
    </Show>
  );
};

const CityCenterPanel: Component = () => {
  const gameState = getGameState();
  const [activeDialog, setActiveDialog] = createSignal<ActiveDialog>(null);
  const [activeTab, setActiveTab] = createSignal<CityCenterTab>('all');
  // The Projects tab shows once a project is available; Diffusing Aether once a floor was bought.
  const visibleTabs = createMemo(() => CITY_CENTER_TABS.filter((tab) => {
    if (tab.id === 'projects') {return gameState.isCompactionAvailable() || gameState.isRocketAvailable();}
    if (tab.id === 'diffusing') {return gameState.getAetherFloorSchedule().purchased > 0;}

    return true;
  }));
  const shownTab = createMemo<CityCenterTab>(() => visibleTabs().some((tab) => tab.id === activeTab()) ? activeTab() : 'all');
  const compactionIdle = createMemo(() => gameState.getJobWarnings().some((w) => w.kind === 'idle_compactor' || w.kind === 'unstaffed_project'));

  const popCapacity = createMemo(() => gameState.getPopulationCapacity());
  const cityHousing = createMemo(() => gameState.state.cityCenter.housing);

  const openDialog = (dialog: ActiveDialog) => setActiveDialog(dialog);
  const closeDialog = () => setActiveDialog(null);

  return (
    <div class="city-center-panel">
      <div class="faith-tabs">
        <For each={visibleTabs()}>
          {(tab) => (
            <button
              class={`tab ${shownTab() === tab.id ? 'active' : ''}`}
              type="button"
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
              {tab.id === 'projects' && compactionIdle() ? <span class="tab-warning"><WarningIcon size={14} /></span> : null}
            </button>
          )}
        </For>
      </div>

      {/* The City Center's own buttons share one group. */}
      <Show when={shownTab() === 'all'}>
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
      </Show>

      <Show when={shownTab() === 'diffusing'}>
        <DiffusingAether />
      </Show>

      {/* One group per monument that is available. */}
      <Show when={shownTab() === 'all' || shownTab() === 'monuments'}>
        <For each={MONUMENTS}>
          {(monument) => <MonumentGroup id={monument.id} />}
        </For>
      </Show>

      {/* Projects: incrementally built things that are not monuments. */}
      <Show when={shownTab() === 'all' || shownTab() === 'projects'}>
        <CompactionGroup />
        <RocketGroup />
      </Show>

      {/* The active challenge, below the monuments and projects. */}
      <Show when={shownTab() === 'all' && gameState.getActiveChallengeId()}>
        <section class="city-section">
          <h3 class="city-section-heading">Current Challenge</h3>
          <div class="city-source-row">
            <CancelChallengeControl variant="city" />
          </div>
        </section>
      </Show>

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
