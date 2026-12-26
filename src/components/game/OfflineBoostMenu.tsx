import { For, createSignal, onCleanup } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import Tooltip from '../ui/Tooltip.js';
import GameIcon from '../ui/GameIcon.js';
import { UI_ICONS } from '../../data/icons.js';
import { BOOST_JUMPS, BOOST_SPEEDS, getJumpCostMs } from '../../data/offlineBoost.js';

const MINUTE_MS = 60_000;

/** "1h 3min", "3min" or "0min": whole minutes of banked time. */
const formatBank = (ms: number): string => {
  const minutes = Math.floor(ms / MINUTE_MS);
  const hours = Math.floor(minutes / 60);

  return hours > 0 ? `${hours}h ${minutes % 60}min` : `${minutes}min`;
};

/**
 * The stopwatch beside the header buttons: it shows the banked offline time
 * and spends it on a faster pace or a jump ahead.
 */
const OfflineBoostMenu: Component = () => {
  const { gameEngine } = getGameState();
  const [open, setOpen] = createSignal(false);
  const [bank, setBank] = createSignal(gameEngine.getOfflineBank());
  const [boost, setBoost] = createSignal(gameEngine.getBoostSpeed());
  let rootRef: HTMLDivElement | undefined;

  // A paused game sends no notifications, so the bank is also read on a timer.
  const refresh = () => {
    setBank(gameEngine.getOfflineBank());
    setBoost(gameEngine.getBoostSpeed());
  };
  const unsubscribe = gameEngine.subscribe(refresh);
  const timerId = window.setInterval(refresh, 1000);

  const onDocPointer = (e: PointerEvent) => {
    if (rootRef && !rootRef.contains(e.target as Node)) {
      setOpen(false);
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {setOpen(false);}
  };

  document.addEventListener('pointerdown', onDocPointer);
  document.addEventListener('keydown', onKey);
  onCleanup(() => {
    unsubscribe();
    window.clearInterval(timerId);
    document.removeEventListener('pointerdown', onDocPointer);
    document.removeEventListener('keydown', onKey);
  });

  // Under a minute displays as 0min, so the menu treats it as none.
  const hasBank = () => bank() >= MINUTE_MS;
  const affordableJumps = () => BOOST_JUMPS.filter((option) => bank() >= getJumpCostMs(option.minutes, option.rate));

  const chooseSpeed = (speed: number) => {
    gameEngine.setBoostSpeed(boost() === speed ? null : speed);
    refresh();
    setOpen(false);
  };

  const jump = (minutes: number) => {
    gameEngine.jumpAhead(minutes);
    refresh();
  };

  return (
    <div class="debug-state-menu" ref={rootRef}>
      {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
      <Tooltip content="Time boost" placement="bottom">
        <button
          class={`pause-toggle offline-boost-toggle ${boost() !== null ? 'active' : ''}`}
          id="offline-boost-toggle"
          type="button"
          onClick={() => {
            refresh();
            setOpen((v) => !v);
          }}
          aria-haspopup="true"
          aria-expanded={open() ? 'true' : 'false'}
          aria-label="Time boost"
        >
          {boost() === null
            ? <GameIcon icon={UI_ICONS.speed} size={16} class="pause-icon" />
            : <span class="pause-icon">{boost()}x</span>}
        </button>
      </Tooltip>
      {open() && (
        <div class="debug-state-dropdown offline-boost-dropdown" role="menu">
          {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
          <div class="offline-boost-info">{hasBank() ? `${formatBank(bank())} of time boost available` : 'No time boost available'}</div>
          <hr class="offline-boost-divider" />
          <For each={BOOST_SPEEDS}>
            {(option) => (
              <button
                type="button"
                class={`offline-boost-option ${boost() === option.speed ? 'active' : ''}`}
                role="menuitem"
                disabled={boost() !== option.speed && !hasBank()}
                onClick={() => chooseSpeed(option.speed)}
              >
                {boost() === option.speed ? 'Stop' : 'Run at'} {option.speed}x speed ({option.rate} conversion rate)
              </button>
            )}
          </For>
          {affordableJumps().length > 0 && <hr class="offline-boost-divider" />}
          <For each={affordableJumps()}>
            {(option) => (
              <button
                type="button"
                class="offline-boost-option"
                role="menuitem"
                onClick={() => jump(option.minutes)}
              >
                Jump {option.minutes} minutes ({option.rate} conversion rate)
              </button>
            )}
          </For>
        </div>
      )}
    </div>
  );
};

export default OfflineBoostMenu;
