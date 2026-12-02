import { For, createMemo, createSignal, onCleanup } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { useSettings } from '../../hooks/useSettings.js';
import { useTheme } from '../../hooks/useTheme.js';
import { formatCalendarDate, formatCalendarDateLong, formatPlaytime } from '../../systems/calendar.js';
import { GAME_VERSION } from '../../systems/gameVersion.js';
import Tooltip from '../ui/Tooltip.js';
import Dialog from '../ui/Dialog.js';
import StoryView from './StoryView.js';
import StoryButtonGlow from './StoryButtonGlow.js';
import { DEBUG, nextGameSpeed } from '../../utils/debug.js';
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
        <span class="theme-icon">{theme() === 'light' ? '🌙' : '☀️'}</span>
      </button>
    </Tooltip>
  );
};

const GameSpeedToggle: Component = () => {
  const gameState = getGameState();
  const [speed, setSpeed] = createSignal(1);

  const cycleSpeed = () => {
    const next = nextGameSpeed(speed());
    setSpeed(next);
    gameState.gameEngine.setTickMultiplier(next);
  };

  return (
    <Tooltip content={`Game speed: ${speed()}x`} placement="bottom">
      <button
        class="game-speed-toggle"
        id="game-speed-toggle"
        type="button"
        onClick={cycleSpeed}
        aria-label={`Game speed: ${speed()}x`}
      >
        <span class="speed-icon">⏱</span>
        <span class="speed-label">{speed()}x</span>
      </button>
    </Tooltip>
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

const GameHeader: Component = () => {
  const gameState = getGameState();
  const { isPaused, togglePaused } = useSettings();
  const [storyOpen, setStoryOpen] = createSignal(false);

  const date = createMemo(() => formatCalendarDate(gameState.getGameTime()));

  return (
    <>
      <div class="header-left">
        <h1>Fantasy Civilization Builder</h1>

        <ThemeToggle />

        {DEBUG && <GameSpeedToggle />}

        {DEBUG && (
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

        {DEBUG && (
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

        {DEBUG && <DebugStateMenu />}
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
            <span class="pause-icon">{isPaused() ? '▶' : '❚❚'}</span>
          </button>
        </Tooltip>

        <Tooltip content="Story History" placement="bottom">
          <button
            class="pause-toggle story-history-toggle"
            id="story-history-toggle"
            type="button"
            onClick={() => setStoryOpen(true)}
            aria-label="Story History"
          >
            <StoryButtonGlow />
            <span class="pause-icon">📖</span>
          </button>
        </Tooltip>
      </div>

      <div class="header-right">
        <span class="header-version">v{GAME_VERSION}</span>
      </div>

      <Dialog
        open={storyOpen()}
        onClose={() => setStoryOpen(false)}
        title="Story History"
        panelId="story-history-dialog"
        >
        <StoryView />
      </Dialog>
    </>
  );
};

export default GameHeader;
