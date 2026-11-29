import { Show } from 'solid-js';
import type { Component } from 'solid-js';
import { useSettings } from '../../hooks/useSettings.js';

/**
 * A thin second-layer header shown while the game is paused.
 *
 * It sits directly beneath the main header and tells the player the world
 * is not advancing. The bar is a warning color so it cannot be missed.
 */
const PausedBanner: Component = () => {
  const { isPaused } = useSettings();

  return (
    <Show when={isPaused()}>
      <div class="paused-banner" role="status" aria-live="polite">
        The game is paused
      </div>
    </Show>
  );
};

export default PausedBanner;
