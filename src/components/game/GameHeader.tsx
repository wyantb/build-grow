import { For, Show, createMemo, createSignal, onCleanup } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useTheme } from '../../hooks/useTheme.js';
import { formatCalendarDate, formatCalendarDateLong, formatPlaytime } from '../../systems/calendar.js';
import { GAME_VERSION } from '../../systems/gameVersion.js';
import Tooltip from '../ui/Tooltip.js';
import GameIcon from '../ui/GameIcon.js';
import { UI_ICONS } from '../../data/icons.js';
import Dialog from '../ui/Dialog.js';
import StoryView from './StoryView.js';
import AvatarSkills from './AvatarSkills.js';
import EquipmentView from './EquipmentView.js';
import { EQUIPMENT_SKILL_ID } from '../../data/equipment.js';
import FaithPurchases from './FaithPurchases.js';
import ControlsView from './ControlsView.js';
import TipsView from './TipsView.js';
import CreditsView from './CreditsView.js';
import OfflineBoostMenu from './OfflineBoostMenu.js';
import StoryButtonGlow from './StoryButtonGlow.js';
import { getCurrentBreakpoint } from '../../hooks/useBreakpoint.js';
import { DEBUG, GAME_SPEEDS } from '../../utils/debug.js';
import { DEBUG_PRESETS } from '../../utils/debugState.js';

const ThemeToggle: Component = () => {
  const { theme, toggleTheme } = useTheme();

  return (
    <Tooltip
      content={`Switch to ${theme() === 'light' ? 'dark' : 'light'} mode.`}
      placement="bottom"
    >
      <button
        class="theme-toggle"
        id="theme-toggle"
        type="button"
        onClick={toggleTheme}
        aria-label={`Switch to ${theme() === 'light' ? 'dark' : 'light'} mode`}
      >
        <GameIcon icon={theme() === 'light' ? UI_ICONS.themeDark : UI_ICONS.themeLight} size={18} class="theme-icon" />
      </button>
    </Tooltip>
  );
};

const GameSpeedMenu: Component = () => {
  const gameState = getGameState();
  const [speed, setSpeed] = createSignal(1);
  const [open, setOpen] = createSignal(false);
  let rootRef: HTMLDivElement | undefined;

  const choose = (next: number) => {
    setSpeed(next);
    gameState.gameEngine.setTickMultiplier(next);
    setOpen(false);
  };

  const onDocPointer = (e: PointerEvent) => {
    if (!rootRef) {return;}
    if (!rootRef.contains(e.target as Node)) {
      setOpen(false);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {setOpen(false);}
  };

  document.addEventListener('pointerdown', onDocPointer);
  document.addEventListener('keydown', onKey);
  onCleanup(() => {
    document.removeEventListener('pointerdown', onDocPointer);
    document.removeEventListener('keydown', onKey);
  });

  return (
    <div class="debug-state-menu" ref={rootRef}>
      <Tooltip content={`Game speed: ${speed()}x`} placement="bottom">
        <button
          class="game-speed-toggle"
          id="game-speed-toggle"
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="true"
          aria-expanded={open() ? 'true' : 'false'}
          aria-label={`Game speed: ${speed()}x`}
        >
          <GameIcon icon={UI_ICONS.speed} size={14} class="speed-icon" />
          <span class="speed-label">{speed()}x</span>
        </button>
      </Tooltip>
      {open() && (
        <div class="debug-state-dropdown" role="menu">
          <For each={GAME_SPEEDS}>
            {(option) => (
              <button
                type="button"
                class="debug-state-option"
                role="menuitem"
                onClick={() => choose(option)}
              >
                {option}x
              </button>
            )}
          </For>
        </div>
      )}
    </div>
  );
};

const DebugStateMenu: Component = () => {
  const [open, setOpen] = createSignal(false);
  let rootRef: HTMLDivElement | undefined;

  const activate = (preset: string) => {
    window.location.href = `${window.origin}/?debugState=${preset}`;
  };

  const onDocPointer = (e: PointerEvent) => {
    if (!rootRef) {return;}
    if (!rootRef.contains(e.target as Node)) {
      setOpen(false);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {setOpen(false);}
  };

  document.addEventListener('pointerdown', onDocPointer);
  document.addEventListener('keydown', onKey);
  onCleanup(() => {
    document.removeEventListener('pointerdown', onDocPointer);
    document.removeEventListener('keydown', onKey);
  });

  return (
    <div class="debug-state-menu" ref={rootRef}>
      <Tooltip content="Debug: load a debug state." placement="bottom">
        <button
          class="debug-state-toggle"
          id="debug-state-toggle"
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="true"
          aria-expanded={open() ? 'true' : 'false'}
          aria-label="Debug: load a debug state"
        >
          <span class="debug-icon">(S)</span>
        </button>
      </Tooltip>
      {open() && (
        <div class="debug-state-dropdown" role="menu">
          <For each={DEBUG_PRESETS}>
            {(preset) => (
              <button
                type="button"
                class="debug-state-option"
                role="menuitem"
                onClick={() => activate(preset)}
              >
                {preset}
              </button>
            )}
          </For>
        </div>
      )}
    </div>
  );
};

const isMobile = (): boolean => getCurrentBreakpoint() === 'mobile';

const GameHeader: Component = () => {
  const gameState = getGameState();
  const { isPaused, togglePaused } = useSettings();
  // The common dialog behind the person and storybook buttons: `null` is
  // closed, otherwise the tab it opens on.
  const [dialogTab, setDialogTab] = createSignal<'avatar' | 'equipment' | 'story' | 'purchases' | 'controls' | 'tips' | 'credits' | null>(null);
  const hasSkills = createMemo(() => gameState.getVisibleSkills().length > 0);
  const hasPurchases = createMemo(() => gameState.getFaithPurchases().length > 0);

  const date = createMemo(() => formatCalendarDate(gameState.getGameTime()));

  return (
    <>
      <div class="header-left">
        <Show when={!isMobile()}>
          <h1>Aether Rising Idle</h1>
        </Show>

        <ThemeToggle />

        {DEBUG && !isMobile() && <GameSpeedMenu />}

        {DEBUG && !isMobile() && (
          <Tooltip content="Debug: fill capped resources to storage cap." placement="bottom">
            <button
              class="debug-resources"
              id="debug-resources"
              type="button"
              onClick={() => gameState.gameEngine.debugAddResources()}
              aria-label="Debug: fill capped resources to storage cap"
            >
              <span class="debug-icon">(R)</span>
            </button>
          </Tooltip>
        )}

        {DEBUG && !isMobile() && (
          <Tooltip content="Debug: print world state." placement="bottom">
            <button
              class="debug-print"
              id="debug-print"
              type="button"
              onClick={() => console.info(gameState.gameEngine.getState())}
              aria-label="Debug: print world state"
            >
              <span class="debug-icon">(P)</span>
            </button>
          </Tooltip>
        )}

        {DEBUG && !isMobile() && <DebugStateMenu />}
      </div>

      <div class="header-center">
        <Tooltip
          content={`${formatCalendarDateLong(gameState.getGameTime())}\n---\nPlayed: ${formatPlaytime(gameState.getGameTime())}`}
          placement="bottom"
        >
          <span class="header-date">{date()}</span>
        </Tooltip>

        <Tooltip content={isPaused() ? 'Resume the game.' : 'Pause the game.'} placement="bottom">
          <button
            class="pause-toggle"
            id="pause-toggle"
            type="button"
            onClick={togglePaused}
            aria-label={isPaused() ? 'Resume the game' : 'Pause the game'}
            aria-pressed={isPaused() ? 'true' : 'false'}
          >
            <GameIcon icon={isPaused() ? UI_ICONS.play : UI_ICONS.pause} size={16} class="pause-icon" />
          </button>
        </Tooltip>

        <Show when={hasSkills()}>
          <Tooltip content="Avatar" placement="bottom">
            <button
              class="pause-toggle avatar-toggle"
              id="avatar-toggle"
              type="button"
              onClick={() => setDialogTab('avatar')}
              aria-label="Avatar"
            >
              <GameIcon icon={UI_ICONS.avatar} size={16} class="pause-icon" />
            </button>
          </Tooltip>
        </Show>

        <Tooltip content="Story History" placement="bottom">
          <button
            class="pause-toggle story-history-toggle"
            id="story-history-toggle"
            type="button"
            onClick={() => setDialogTab('story')}
            aria-label="Story History"
          >
            <StoryButtonGlow />
            <GameIcon icon={UI_ICONS.story} size={16} class="pause-icon" />
          </button>
        </Tooltip>

        {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
        <Tooltip content="About &amp; Credits" placement="bottom">
          <button
            class="pause-toggle credits-toggle"
            id="credits-toggle"
            type="button"
            onClick={() => setDialogTab('credits')}
            aria-label="About &amp; Credits"
          >
            <span class="pause-icon">(C)</span>
          </button>
        </Tooltip>

        <OfflineBoostMenu />
      </div>

      <div class="header-right">
        {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
        <Tooltip content="About &amp; Credits" placement="bottom">
          <button
            class="header-version header-version-button"
            id="version-toggle"
            type="button"
            onClick={() => setDialogTab('credits')}
            aria-label={`Version ${GAME_VERSION}: About & Credits`}
          >
            v{GAME_VERSION}
          </button>
        </Tooltip>
      </div>

      <Dialog
        open={dialogTab() !== null}
        onClose={() => setDialogTab(null)}
        title="Info"
        panelId="story-history-dialog"
      >
        <div class="tabs">
          <button
            class={`tab ${dialogTab() === 'avatar' ? 'active' : ''}`}
            type="button"
            onClick={() => setDialogTab('avatar')}
          >
            Dr Aether
          </button>
          <Show when={gameState.hasSkill(EQUIPMENT_SKILL_ID)}>
            <button
              class={`tab ${dialogTab() === 'equipment' ? 'active' : ''}`}
              type="button"
              onClick={() => setDialogTab('equipment')}
            >
              Equipment
            </button>
          </Show>
          <button
            class={`tab ${dialogTab() === 'story' ? 'active' : ''}`}
            type="button"
            onClick={() => setDialogTab('story')}
          >
            Story
          </button>
          <Show when={hasPurchases()}>
            <button
              class={`tab ${dialogTab() === 'purchases' ? 'active' : ''}`}
              type="button"
              onClick={() => setDialogTab('purchases')}
            >
              Purchases
            </button>
          </Show>
          <button
            class={`tab ${dialogTab() === 'controls' ? 'active' : ''}`}
            type="button"
            onClick={() => setDialogTab('controls')}
          >
            Keybindings
          </button>
          <button
            class={`tab ${dialogTab() === 'tips' ? 'active' : ''}`}
            type="button"
            onClick={() => setDialogTab('tips')}
          >
            Tips
          </button>
          <button
            class={`tab ${dialogTab() === 'credits' ? 'active' : ''}`}
            type="button"
            onClick={() => setDialogTab('credits')}
          >
            About &amp; Credits
          </button>
        </div>
        <Show when={dialogTab() === 'avatar'}>
          <AvatarSkills />
        </Show>
        <Show when={dialogTab() === 'equipment'}>
          <EquipmentView />
        </Show>
        <Show when={dialogTab() === 'story'}>
          <StoryView />
        </Show>
        <Show when={dialogTab() === 'purchases'}>
          <FaithPurchases />
        </Show>
        <Show when={dialogTab() === 'controls'}>
          <ControlsView />
        </Show>
        <Show when={dialogTab() === 'tips'}>
          <TipsView />
        </Show>
        <Show when={dialogTab() === 'credits'}>
          <CreditsView />
        </Show>
      </Dialog>
    </>
  );
};

export default GameHeader;
