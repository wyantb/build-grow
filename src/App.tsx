import { createSignal, createMemo, createEffect, For, Show, onSettled } from 'solid-js';
import type { Component } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { useGameLoop } from './hooks/useGameLoop.js';
import { getGameState } from './hooks/useGameState.js';
import { useSaveSystem } from './hooks/useSaveSystem.js';
import { useSettings } from './hooks/useSettings.js';
import GameHeader from './components/game/GameHeader.js';
import PausedBanner from './components/game/PausedBanner.js';
import ResourcePanel from './components/game/ResourcePanel.js';
import ResourceGrid from './components/game/ResourceGrid.js';
import Dialog from './components/ui/Dialog.js';
import BuildingGrid from './components/game/BuildingGrid.js';
import BuildingQueueList from './components/game/BuildingQueueList.js';
import JobPanel from './components/game/JobPanel.js';
import ResearchPanel from './components/game/ResearchPanel.js';
import CityCenterPanel from './components/game/CityCenterPanel.js';
import MarketPanel from './components/game/MarketPanel.js';
import RebirthPanel from './components/game/RebirthPanel.js';
import RebirthView from './components/game/RebirthView.js';
import SettingsPanel from './components/game/SettingsPanel.js';
import DiplomacyPanel from './components/game/DiplomacyPanel.js';
import { getChallenge } from './data/challenges.js';
import Tooltip from './components/ui/Tooltip.js';
import { useDiffusingAetherSummary } from './components/game/DiffusingAether.js';
import {
  getResourceTab, getResourceTabName, getResourceTabIcon, openResourceTab,
  jumpBack, jumpForward, canJumpBack, canJumpForward,
  getResourceTabHistory, getResourceTabIndex, getResourcePanelNeighbour,
} from './hooks/useResourceTab.js';
import { getCurrentBreakpoint } from './hooks/useBreakpoint.js';
import { activateResource, closeResourceDialog, isResourceDialogOpen } from './hooks/useResourceDialog.js';
import { getDrawerOpenAfterPress } from './utils/drawerSwipe.js';
import { isAboveTabsMode, isGridMode } from './data/settings.js';
import { getVisibleResourcePanelOrder } from './hooks/useResourceVisible.js';
import { JUMP_KEY_TARGETS, STEP_KEY_DIRECTIONS, TAB_KEY_DIRECTIONS } from './data/keybindings.js';
import { getVisibleVillageTabs, getAdjacentTab } from './hooks/useVillageTabs.js';
import { WarningIcon } from './components/ui/icons.js';
import GameIcon from './components/ui/GameIcon.js';
import { UI_ICONS } from './data/icons.js';
import { formatNumber } from './utils/formatNumber.js';
import { JOBS } from './data/jobs.js';
import { isAetherShortageKind } from './data/jobWarnings.js';
import { resetJobListView } from './hooks/useJobResourceFilter.js';
import ResourceTabPanel from './components/game/ResourceTabPanel.js';
import type GameEngine from './systems/gameEngine.js';
import type { GameStateReturnType } from './hooks/useGameState.js';

declare global {
  interface Window {
    gameEngine: GameEngine;
    gameState: GameStateReturnType;
  }
}

/**
 * The tabs of the village.
 */
export type VillageTab = 'resource' | 'buildings' | 'queue' | 'jobs' | 'research' | 'citycenter' | 'market' | 'diplomacy' | 'rebirth' | 'settings';

// A separate component so the theme signal is read inside JSX, which is a
// tracking scope. Reading it directly in a component body is a
// STRICT_READ_UNTRACKED diagnostic in Solid 2.
const App: Component = () => {
  // Initialize game state and loop
  const { gameEngine, gameState } = useGameLoop();

  // Start the autosave loop and restore the last save.
  useSaveSystem();

  // Tab management
  const [activeTab, selectTab] = createSignal<VillageTab>('buildings');

  // Leaving the Jobs tab drops its filters and sort.
  // The resource tab is skipped while it is hidden (mobile with the resource
  // grid), so no key or link lands on a tab that has no button.
  const setActiveTab = (tab: VillageTab): void => {
    if (tab === 'resource' && !getVisibleVillageTabs().includes('resource')) { return; }
    if (tab !== 'jobs') { resetJobListView(); }
    selectTab(tab);
  };

  // The palette setting reaches the stylesheet as a `data-palette` attribute on the body.
  createEffect(
    () => useSettings().colorPalette(),
    (palette) => {
      document.body.dataset['palette'] = palette;
    },
  );

  // The font setting reaches the stylesheet as a `data-font` attribute on the body.
  createEffect(
    () => useSettings().font(),
    (font) => {
      document.body.dataset['font'] = font;
    },
  );

  // When the resource tab becomes hidden under the player, fall back to Buildings.
  createEffect(
    () => getVisibleVillageTabs().includes('resource'),
    (shown) => {
      if (!shown && activeTab() === 'resource') {
        selectTab('buildings');
      }
    },
  );

  // An emptied building queue takes its tab away; fall back to Buildings.
  createEffect(
    () => getVisibleVillageTabs().includes('queue'),
    (shown) => {
      if (!shown && activeTab() === 'queue') {
        selectTab('buildings');
      }
    },
  );

  // A pending rebirth takes the player out of the village. The view holds
  // no buildings, no jobs and no resources, so it replaces the whole game
  // content rather than sitting in one of its tabs.
  const rebirthing = createMemo(() => gameState.getPendingRebirth() !== null);

  // When a rebirth ends, the player lands back in the village. Reset the
  // active tab to Buildings so they do not land on the rebirth tab pane.
  let wasRebirthing = false;

  createEffect(
    () => rebirthing(),
    (now) => {
      if (wasRebirthing && !now) {
        setActiveTab('buildings');
      }

      wasRebirthing = now;
    },
  );

  // Exposed for debugging and for the browser verification suite.
  window.gameEngine = gameEngine;
  window.gameState = gameState;

  // Spacebar toggles play/pause from anywhere in the game, mirroring the
  // header's pause button. A single global listener (registered for the
  // app's lifetime) keeps this in one place rather than wiring it onto
  // every panel. It deliberately does NOT fire when an interactive control
  // has focus — space on a focused button/checkbox/input must do that
  // control's own thing — and yields to any handler that already called
  // preventDefault (e.g. a story entry's space-to-open), so it composes
  // with per-element keyboard handling instead of double-firing.
  const { togglePaused } = useSettings();
  const isSpaceTarget = (el: Element | null): boolean => {
    if (!el) { return false; }
    const tag = el.tagName;

    return tag === 'INPUT'
      || tag === 'TEXTAREA'
      || tag === 'SELECT'
      || tag === 'BUTTON'
      || (el as HTMLElement).isContentEditable;
  };
  // 'b' jumps the resource tab back through the resources the player has
  // viewed, shift-b forward; on another tab it first returns to the resource
  // tab. 'r', 'a' and 'q' open the resource tab on Research, Aether and
  // Population ('a' only once the aether counter is visible). 'w' and 's'
  // move it to the resource above or below in the resource panel. 'd' and 'f'
  // move to the visible tab on the left or right. Same focus rules as the
  // spacebar. 'c' opens the City Center tab.
  const onKeydown = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    const jumpTarget = JUMP_KEY_TARGETS[key];
    const stepDirection = STEP_KEY_DIRECTIONS[key];
    const tabDirection = TAB_KEY_DIRECTIONS[key];

    if ((key === 'b' || key === 'c' || jumpTarget !== undefined || stepDirection !== undefined || tabDirection !== undefined) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // A focused button (the clicked resource row) must not block the key.
      const active = document.activeElement as HTMLElement | null;
      const typing = active !== null
        && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable);

      if (e.defaultPrevented || typing) { return; }

      if (key === 'c') {
        if (e.shiftKey) { return; }
        e.preventDefault();
        setActiveTab('citycenter');

        return;
      }

      if (tabDirection !== undefined) {
        if (e.shiftKey) { return; }

        const next = getAdjacentTab(getVisibleVillageTabs(), activeTab(), tabDirection);

        if (next !== null) {
          e.preventDefault();
          setActiveTab(next);
        }

        return;
      }

      if (stepDirection !== undefined) {
        if (e.shiftKey) { return; }

        const next = getResourcePanelNeighbour(getVisibleResourcePanelOrder(), getResourceTab(), stepDirection);

        if (next !== null && openResourceTab(next)) {
          e.preventDefault();
          setActiveTab('resource');
        }

        return;
      }

      if (jumpTarget !== undefined) {
        if (e.shiftKey) { return; }
        if (jumpTarget === 'aether' && !gameState.hasSkill('mana_instinct')) { return; }
        if (openResourceTab(jumpTarget)) {
          e.preventDefault();
          setActiveTab('resource');
        }

        return;
      }

      // From any other tab the first press only returns to the resource tab;
      // the next one moves through the history.
      if (activeTab() !== 'resource') {
        if (getResourceTab() !== null) {
          e.preventDefault();
          setActiveTab('resource');
        }

        return;
      }

      const moved = e.shiftKey ? jumpForward() : jumpBack();

      if (moved) {
        e.preventDefault();
        setActiveTab('resource');
      }

      return;
    }
    if (e.code !== 'Space' && e.key !== ' ') { return; }
    if (e.defaultPrevented) { return; }
    if (isSpaceTarget(document.activeElement)) { return; }
    e.preventDefault();
    togglePaused();
  };
  // `onSettled` is the Solid 2 replacement for `onMount`: it runs once after
  // the first render, and the returned function is the cleanup.
  onSettled(() => {
    window.addEventListener('keydown', onKeydown);

    return () => window.removeEventListener('keydown', onKeydown);
  });

  return (
    <div class="game-container">
      <header>
        <GameHeader />
      </header>
      <PausedBanner />

      <Show
        when={rebirthing()}
        fallback={<VillageView activeTab={activeTab} setActiveTab={setActiveTab} />}
      >
        <RebirthView />
      </Show>
    </div>
  );
};

/**
 * A small circular count shown inline on a tab. It is purely visual: the
 * tooltip that explains the number lives on the tab button itself, so the
 * whole button is the long-press target on mobile rather than just this
 * small pill.
 */
const TabBadge: Component<{ value: JSX.Element }> = (props) => {
  return <span class="tab-badge">{props.value}</span>;
};

/**
 * A tab button wrapped in a tooltip. The whole button is the long-press
 * target on mobile, so the tooltip (and its badge explanation) is reachable
 * without having to hit a tiny pill. The tooltip trigger is `display:
 * contents`, so it does not disturb the `.tabs` flex row.
 */
const TabButton: Component<{
  label: string;
  active: boolean;
  onClick: () => void;
  tooltip: JSX.Element;
  badge?: JSX.Element;
  hidden?: boolean;
  /** An icon drawn in place of the label; the label stays its accessible name. */
  icon?: string | undefined;
}> = (props) => {
  return (
    <Tooltip content={props.tooltip} placement="bottom">
      <button
        class={`tab ${props.active ? 'active' : ''}`}
        onClick={() => props.onClick()}
        hidden={props.hidden}
        aria-label={props.icon ? props.label : undefined}
        type="button"
      >
        {props.icon ? <GameIcon icon={props.icon} size={18} /> : props.label}
        {props.badge}
      </button>
    </Tooltip>
  );
};

/**
 * A jump-through-history button for the resource tab: the compact ones sit in
 * the tab row, the full-titled ones next to the pane heading. It jumps the tab
 * and brings the player to it.
 */
const JumpButton: Component<{
  step: -1 | 1;
  label: string;
  tooltip: (step: -1 | 1) => string;
  setActiveTab: (tab: VillageTab) => void;
}> = (props) => {
  return (
    <Tooltip content={props.tooltip(props.step)} placement="bottom">
      <button
        class="action-button tab-history-button"
        type="button"
        disabled={props.step < 0 ? !canJumpBack() : !canJumpForward()}
        onClick={() => {
          if (props.step < 0) { jumpBack(); } else { jumpForward(); }
          props.setActiveTab('resource');
        }}
      >
        {props.label}
      </button>
    </Tooltip>
  );
};

/**
 * The village: the resources on the left and the tabs on the right.
 *
 * It is a separate component so the rebirth view can take the player's
 * place without either one having to know about the other.
 */
const VillageView: Component<{
  activeTab: () => VillageTab;
  setActiveTab: (tab: VillageTab) => void;
}> = (props) => {
  // The shared game state, not a second game loop: the loop belongs to the
  // app, and a second one would subscribe twice and stop the engine when
  // this component went away.
  const gameState = getGameState();
  const diffusingAetherSummary = useDiffusingAetherSummary();
  const { resourceViews } = useSettings();

  // On a mobile viewport the tabs are a bottom drawer: a peek of the handle
  // and the tab row, swiped or tapped open to show the tab content.
  const mobile = (): boolean => getCurrentBreakpoint() === 'mobile';
  const [drawerOpen, setDrawerOpen] = createSignal(false);
  let pressStartY = 0;

  // Choosing a tab in the drawer's peek opens the drawer on it.
  const chooseTab = (tab: VillageTab): void => {
    props.setActiveTab(tab);
    if (mobile()) {setDrawerOpen(true);}
  };

  // The resource view is picked by the viewport breakpoint alone.
  const viewMode = createMemo(() => resourceViews()[getCurrentBreakpoint()]);

  // The gated tabs show per the shared visible-tab list, which the d/f keys
  // also walk.
  const visibleTabs = createMemo(() => new Set(getVisibleVillageTabs()));
  const queueShown = (): boolean => visibleTabs().has('queue');
  const shortLabels = (): boolean => gameState.getSettings().shortTabLabels;
  const marketBuilt = (): boolean => visibleTabs().has('market');
  const rebirthReady = (): boolean => visibleTabs().has('rebirth');
  const diplomacyUnlocked = (): boolean => visibleTabs().has('diplomacy');

  // Tab-badge counts. Each reads the engine-derived mirror so the badge
  // updates reactively as resources, workers, or research change.
  const buildableCount = createMemo(() => gameState.getBuildableBuildingCount());
  const monumentCounts = createMemo(() => gameState.getMonumentCounts());
  const idleCount = createMemo(() => gameState.getUnlimitedJobWorkerCount());
  const warningCount = createMemo(() => gameState.getJobWarnings().length);
  const compactionIdle = createMemo(() => gameState.getJobWarnings().some((w) => w.kind === 'idle_compactor'));
  const projectUnstaffed = createMemo(() => gameState.getJobWarnings().some((w) => w.kind === 'unstaffed_project'));
  const onlyAetherWarnings = createMemo(() => {
    const warnings = gameState.getJobWarnings();

    return warnings.length > 0 && warnings.every((w) => isAetherShortageKind(w.kind));
  });
  const unassignedTempleBoosts = createMemo(() => gameState.getUnassignedTempleBoostCount());

  const idleTooltip = createMemo(() => (
    idleCount() > 0
      ? `${idleCount()} ${idleCount() === 1 ? 'life is' : 'lives are'} assigned to the unlimited settler / unemployed jobs`
      : ''
  ));

  // Each job that is the source of a warning, once, by name only.
  const warningJobNames = createMemo(() => {
    const ids = new Set(gameState.getJobWarnings().map((w) => w.jobId));

    return [...ids].map((id) => JOBS[id]?.name ?? id);
  });

  const villageCounts = createMemo(() => gameState.getVillageCounts());

  const researchCounts = createMemo(() => gameState.getResearchableTechCount());
  const researchWarningCount = createMemo(() => gameState.getResearchQueueWarnings().length);

  // The resource tab exists once the player has clicked a resource row.
  const resourceTabKey = createMemo(() => getResourceTab());
  const shownResourceTabKey = createMemo(() => (visibleTabs().has('resource') ? resourceTabKey() : null));

  // Names the resource a jump would show, and the key that does the same.
  const jumpTooltip = (step: -1 | 1): string => {
    const target = getResourceTabHistory()[getResourceTabIndex() + step];
    const key = step < 0 ? 'b' : 'shift-b';
    const word = step < 0 ? 'back' : 'forward';

    return target === undefined
      ? `Nothing to jump ${word} to. Jump between the resources you have viewed with ${key}.`
      : `Jump ${word} to ${getResourceTabName(target)} (${key}).`;
  };

  const activeChallenge = () => {
    const id = gameState.getActiveChallengeId();

    return id === null ? undefined : getChallenge(id);
  };

  return (
    <div class={{ 'game-content': true, 'resources-above': isAboveTabsMode(viewMode()) }}>
      <div class={{ 'panel': true, 'resources-panel': true, 'resources-panel-grid': isGridMode(viewMode()) }}>
        <h2>
          <Show when={activeChallenge()}>
            {(challenge) => (
              <>
                <Tooltip
                  content={(
                    <>
                      <div>{challenge().name}</div>
                      <div class="tooltip-divider" />
                      <div>{challenge().description}</div>
                    </>
                  )}
                  placement="bottom"
                >
                  <span class="challenge-tag" tabindex="0">{challenge().shortName}</span>
                </Tooltip>
                <span class="mana-bullet">•</span>
              </>
            )}
          </Show>
          Resources
          <Show when={gameState.hasSkill('mana_instinct')}>
            <Tooltip
              content={(
                <>
                  <div>The latent aether infusing the air around your village. Pulses of it drift in, and it fades again; shamans and other mages can make use of it.</div>
                  <Show when={diffusingAetherSummary() !== ''}>
                    <div class="tooltip-divider" />
                    <div>{diffusingAetherSummary()}</div>
                  </Show>
                </>
              )}
              placement="bottom"
            >
              <span class="mana-bullet">•</span>
              <span
                class="mana-pool"
                tabindex="0"
                onClick={() => activateResource('aether', props.setActiveTab)}
              >
                <GameIcon icon={UI_ICONS.aether} size={14} class="mana-globe" />
                {' '}{formatNumber(gameState.getAetherAvailable())}
              </span>
            </Tooltip>
          </Show>
        </h2>
        <div id="resources-display">
          <Show when={isGridMode(viewMode())} fallback={<ResourcePanel openTab={props.setActiveTab} />}>
            <ResourceGrid openTab={props.setActiveTab} />
          </Show>
        </div>
      </div>

      <div class={{ 'panel': true, 'main-panel': true, 'tabs-drawer': mobile(), 'tabs-drawer-open': mobile() && drawerOpen() }}>
        <Show when={mobile()}>
          <div
            class="tabs-drawer-handle"
            role="button"
            tabindex="0"
            aria-label={drawerOpen() ? 'Collapse the tabs' : 'Expand the tabs'}
            aria-expanded={drawerOpen() ? 'true' : 'false'}
            onPointerDown={(event) => {
              pressStartY = event.clientY;
              event.currentTarget.setPointerCapture(event.pointerId);
            }}
            onPointerUp={(event) => setDrawerOpen(getDrawerOpenAfterPress(drawerOpen(), event.clientY - pressStartY))}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                setDrawerOpen(!drawerOpen());
              }
            }}
          >
            <span class="tabs-drawer-grip" />
          </div>
        </Show>
        <div class="tabs">
          <Show when={shownResourceTabKey()}>
            {(key) => (
              <TabButton
                label={getResourceTabName(key())}
                icon={gameState.getSettings().resourceTabIcons ? getResourceTabIcon(key()) : undefined}
                active={props.activeTab() === 'resource'}
                onClick={() => chooseTab('resource')}
                tooltip={key() === 'population'
                  ? 'The buildings that house your people.'
                  : key() === 'influence'
                    ? 'Every influence, the World Influence and its history.'
                    : key() === 'aether'
                    ? 'The buildings and jobs that draw on the world aether.'
                    : key() === 'gold'
                      ? 'The merchant buildings, the merchant job and your active trades.'
                      : `The buildings and jobs that use ${getResourceTabName(key())}.`}
              />
            )}
          </Show>
          <Show when={shownResourceTabKey()}>
            <JumpButton step={-1} label="J B" tooltip={jumpTooltip} setActiveTab={props.setActiveTab} />
            <JumpButton step={1} label="J F" tooltip={jumpTooltip} setActiveTab={props.setActiveTab} />
          </Show>
          <TabButton
            label={shortLabels() ? 'Build' : 'Buildings'}
            active={props.activeTab() === 'buildings'}
            onClick={() => chooseTab('buildings')}
            tooltip={buildableCount() > 0
              ? `${buildableCount()} building${buildableCount() === 1 ? '' : 's'} you can afford to build right now`
              : 'Build and place new structures.'}
            badge={buildableCount() > 0 ? <TabBadge value={buildableCount()} /> : undefined}
          />
          <TabButton
            label="Queue"
            active={props.activeTab() === 'queue'}
            onClick={() => chooseTab('queue')}
            hidden={!queueShown()}
            tooltip="The buildings waiting to be built, in order."
            badge={<TabBadge value={gameState.getBuildingQueue().length} />}
          />
          <TabButton
            label="Jobs"
            active={props.activeTab() === 'jobs'}
            onClick={() => chooseTab('jobs')}
            tooltip={(
              <>
                <Show when={idleTooltip() !== ''}>
                  <div>{idleTooltip()}</div>
                </Show>
                <Show when={idleTooltip() === ''}>
                  Assign your people to work.
                </Show>
                <Show when={warningCount() > 0}>
                  <div class="tooltip-divider" />
                  <div>{warningCount()} {warningCount() === 1 ? 'warning:' : 'warnings:'}</div>
                  <For each={warningJobNames()}>{(name) => <div>{name}</div>}</For>
                </Show>
                <Show when={unassignedTempleBoosts() > 0}>
                  <div class="tooltip-divider" />
                  {unassignedTempleBoosts()} temple {unassignedTempleBoosts() === 1 ? 'boost is' : 'boosts are'} not assigned to a job
                </Show>
              </>
            )}
            badge={(
              <>
                {warningCount() > 0 || unassignedTempleBoosts() > 0
                  ? <span class={onlyAetherWarnings() && unassignedTempleBoosts() === 0 ? 'tab-warning tab-warning--aether' : 'tab-warning'}><WarningIcon size={14} /></span>
                  : null}
                {idleCount() > 0 ? <TabBadge value={idleCount()} /> : null}
              </>
            )}
          />
          <TabButton
            label={shortLabels() ? 'Res' : 'Research'}
            active={props.activeTab() === 'research'}
            onClick={() => chooseTab('research')}
            tooltip={(
              <>
                {researchCounts().visible > 0
                  ? `${researchCounts().researchable} of ${researchCounts().visible} visible tech${researchCounts().visible === 1 ? '' : 's'} can be researched right now`
                  : 'Spend research to unlock new technologies.'}
                <Show when={researchWarningCount() > 0}>
                  <div class="tooltip-divider" />
                  {researchWarningCount()} {researchWarningCount() === 1 ? 'warning' : 'warnings'}
                </Show>
              </>
            )}
            badge={(
              <>
                {researchWarningCount() > 0 ? <span class="tab-warning"><WarningIcon size={14} /></span> : null}
                {researchCounts().visible > 0
                  ? <TabBadge value={`${researchCounts().researchable} / ${researchCounts().visible}`} />
                  : null}
              </>
            )}
          />
          <TabButton
            label={shortLabels() ? 'Cent' : 'City Center'}
            active={props.activeTab() === 'citycenter'}
            onClick={() => chooseTab('citycenter')}
            tooltip={(
              <>
                {monumentCounts().startable > 0
                  ? `${monumentCounts().building} of ${monumentCounts().startable} monument${monumentCounts().startable === 1 ? '' : 's'} currently being built (toggled on)`
                  : 'Housing, storage and library at the heart of the village.'}
                <Show when={compactionIdle()}>
                  <div class="tooltip-divider" />
                  {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
                  Your compactors are idle: switch the compaction project on.
                </Show>
                <Show when={projectUnstaffed()}>
                  <div class="tooltip-divider" />
                  {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
                  A project is switched on but nobody works the job that builds it: assign workers on the Jobs tab.
                </Show>
              </>
            )}
            badge={(
              <>
                {compactionIdle() || projectUnstaffed() ? <span class="tab-warning"><WarningIcon size={14} /></span> : null}
                {monumentCounts().startable > 0
                  ? <TabBadge value={`${monumentCounts().building} / ${monumentCounts().startable}`} />
                  : null}
              </>
            )}
          />
          <TabButton
            label={shortLabels() ? 'Mar' : 'Market'}
            active={props.activeTab() === 'market'}
            onClick={() => chooseTab('market')}
            hidden={!marketBuilt()}
            tooltip="Buy and sell resources through merchants."
          />
          <TabButton
            label={shortLabels() ? 'Dip' : 'Diplomacy'}
            active={props.activeTab() === 'diplomacy'}
            onClick={() => chooseTab('diplomacy')}
            hidden={!diplomacyUnlocked()}
            tooltip={(
              <>
                Outsider villages and the trade they open.
                <div class="tooltip-divider" />
                {villageCounts().friendly} of {villageCounts().discovered} discovered
                village{villageCounts().discovered === 1 ? ' is' : 's are'} friendly
              </>
            )}
            badge={<TabBadge value={`${villageCounts().friendly} / ${villageCounts().discovered}`} />}
          />
          <TabButton
            label={shortLabels() ? 'Loop' : 'Time Travel'}
            active={props.activeTab() === 'rebirth'}
            onClick={() => chooseTab('rebirth')}
            hidden={!rebirthReady()}
            tooltip="Travel back in time in your lab and start a new loop with better species genes, powers, and skill."
          />
          <TabButton
            label={shortLabels() ? 'Set' : 'Settings'}
            active={props.activeTab() === 'settings'}
            onClick={() => chooseTab('settings')}
            tooltip="Tooltip delay, save data and resets."
          />
        </div>

        <div class="tab-content">
          <Show when={shownResourceTabKey()}>
            {(key) => (
              <div id="resource-tab" class={`tab-pane ${props.activeTab() === 'resource' ? 'active' : ''}`}>
                <div class="resource-tab-heading">
                  <h2>{getResourceTabName(key())}</h2>
                  <JumpButton step={-1} label="Jump Back" tooltip={jumpTooltip} setActiveTab={props.setActiveTab} />
                  <JumpButton step={1} label="Jump Forward" tooltip={jumpTooltip} setActiveTab={props.setActiveTab} />
                </div>
                <div id="resource-content">
                  <ResourceTabPanel resource={key()} />
                </div>
              </div>
            )}
          </Show>

          <div id="buildings-tab" class={`tab-pane ${props.activeTab() === 'buildings' ? 'active' : ''}`}>
            <h2>Buildings</h2>
            <div id="buildings-list">
              <BuildingGrid />
            </div>
          </div>

          <div id="queue-tab" class={`tab-pane ${props.activeTab() === 'queue' ? 'active' : ''}`}>
            <h2>Building Queue</h2>
            <div id="queue-content">
              <BuildingQueueList />
            </div>
          </div>

          <div id="jobs-tab" class={`tab-pane ${props.activeTab() === 'jobs' ? 'active' : ''}`}>
            <h2>Jobs</h2>
            <div id="jobs-list">
              <JobPanel />
            </div>
          </div>

          <div id="research-tab" class={`tab-pane ${props.activeTab() === 'research' ? 'active' : ''}`}>
            <h2>Research</h2>
            <div id="research-content">
              <ResearchPanel />
            </div>
          </div>

          <div id="citycenter-tab" class={`tab-pane ${props.activeTab() === 'citycenter' ? 'active' : ''}`}>
            <h2>City Center</h2>
            <div id="citycenter-content">
              <CityCenterPanel />
            </div>
          </div>

          <div
            id="market-tab"
            class={`tab-pane ${props.activeTab() === 'market' ? 'active' : ''}`}
            hidden={!marketBuilt()}
          >
            <h2>Market</h2>
            <div id="market-content">
              <MarketPanel />
            </div>
          </div>

          <div
            id="diplomacy-tab"
            class={`tab-pane ${props.activeTab() === 'diplomacy' ? 'active' : ''}`}
            hidden={!diplomacyUnlocked()}
          >
            <h2>Diplomacy</h2>
            <div id="diplomacy-content">
              <DiplomacyPanel />
            </div>
          </div>

          <div
            id="rebirth-tab"
            class={`tab-pane ${props.activeTab() === 'rebirth' ? 'active' : ''}`}
            hidden={!rebirthReady()}
          >
            <div id="rebirth-content">
              <RebirthPanel />
            </div>
          </div>

          <div id="settings-tab" class={`tab-pane ${props.activeTab() === 'settings' ? 'active' : ''}`}>
            <h2>Settings</h2>
            <div id="settings-content">
              <SettingsPanel />
            </div>
          </div>
        </div>
      </div>

      <Show when={resourceTabKey()}>
        {(key) => (
          <Dialog
            open={isResourceDialogOpen()}
            onClose={closeResourceDialog}
            title={getResourceTabName(key())}
            panelId="resource-dialog"
          >
            <ResourceTabPanel resource={key()} />
          </Dialog>
        )}
      </Show>
    </div>
  );
};

export default App;
