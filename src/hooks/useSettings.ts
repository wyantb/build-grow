import { untrack } from 'solid-js';
import { getGameState } from './useGameState.js';
import { DEFAULT_TOOLTIP_DELAY } from '../data/settings.js';
import type { ColorPalette, FontChoice, GridScheme } from '../data/settings.js';
import type { Settings } from '../types/worldState.js';

/**
 * Reactive access to the player's settings.
 *
 * The settings live in `WorldState.settings` and are saved with the world;
 * the engine is their single writer. This hook reads the store's mirror and
 * calls the engine to change them.
 */
export const useSettings = () => {
  const gameState = getGameState();

  const settings = () => gameState.getSettings();
  const tooltipDelay = (): number => settings().tooltipDelay;
  const isPaused = (): boolean => settings().paused;
  const saveOnExit = (): boolean => settings().saveOnExit;

  const togglePaused = () => {
    gameState.setPaused(!untrack(isPaused));
  };

  /** Back to the default tooltip delay and save-on-exit; the pause is left alone. */
  const resetSettings = () => {
    gameState.setTooltipDelay(DEFAULT_TOOLTIP_DELAY);
    gameState.setSaveOnExit(true);
  };

  return {
    settings,
    tooltipDelay,
    setTooltipDelay: gameState.setTooltipDelay,
    isPaused,
    setPaused: gameState.setPaused,
    togglePaused,
    saveOnExit,
    setSaveOnExit: gameState.setSaveOnExit,
    resourceViews: (): Settings['resourceViews'] => settings().resourceViews,
    setResourceView: gameState.setResourceView,
    resourceGridScheme: (): GridScheme => settings().resourceGridScheme,
    setResourceGridScheme: gameState.setResourceGridScheme,
    colorPalette: (): ColorPalette => settings().colorPalette,
    setColorPalette: gameState.setColorPalette,
    font: (): FontChoice => settings().font,
    setFont: gameState.setFont,
    newLoopDefaultJob: (): string => settings().newLoopDefaultJob,
    setNewLoopDefaultJob: gameState.setNewLoopDefaultJob,
    resetSettings,
  };
};

/**
 * Reads the tooltip delay without creating a reactive dependency.
 *
 * The tooltip layer needs the delay synchronously while positioning a
 * tooltip, which happens outside of any tracking scope, so it asks the
 * engine rather than the store.
 */
export const getTooltipDelay = (): number => getGameState().gameEngine.getSettings().tooltipDelay;
