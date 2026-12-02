import { onSettled, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { tsParticles } from '@tsparticles/engine';
import { loadSlim } from '@tsparticles/slim';
import { getGameState } from '../../hooks/useGameState.js';

/**
 * A yellow particle glow rendered behind the header story button while at
 * least one story entry is unread. The particles sit inside a tiny
 * absolutely-positioned overlay sized to the button (~26×20px), so the glow
 * hugs the button rather than filling the screen.
 *
 * The tsparticles instance is created once (on first unread) and destroyed
 * when the component cleans up. Because this component is rendered inside a
 * `<Show when={unread}>`, Solid mounts/unmounts it as unread state flips,
 * which starts and stops the glow automatically.
 */
let slimLoaded = false;

const StoryButtonGlow: Component = () => {
  let container: HTMLDivElement | undefined;

  // onSettled runs once on mount. In Solid 2 it cannot call onCleanup
  // directly; it must *return* a cleanup function. The tsparticles instance
  // is created asynchronously, so a shared ref holds it until the async
  // load resolves — the returned cleanup reads that ref at disposal time.
  onSettled(() => {
    let instance: { destroy: () => void } | undefined;

    void (async () => {
      if (!slimLoaded) {
        await loadSlim(tsParticles);
        slimLoaded = true;
      }

      if (!container) {return;}

      instance = await tsParticles.load({
        id: 'story-button-particles',
        element: container,
        options: {
          fullScreen: { enable: false },
          background: { color: 'transparent' },
          particles: {
            number: { value: 14 },
            color: { value: '#ffcc33' },
            opacity: {
              value: { min: 0.3, max: 0.8 },
              animation: { enable: true, speed: 1.2, sync: false },
            },
            size: {
              value: { min: 0.6, max: 1.8 },
            },
            move: {
              enable: true,
              speed: { min: 0.3, max: 0.8 },
              direction: 'top',
              random: true,
              straight: false,
              outModes: { default: 'out' },
            },
            twinkle: {
              particles: { enable: true, frequency: 0.4, opacity: 1 },
            },
          },
        },
      });
    })();

    return () => instance?.destroy();
  });

  return <div class="story-glow" ref={container} />;
};

/**
 * The story button's glow wrapper. Renders the particle overlay only while
 * the story log has at least one unread entry.
 */
const StoryButtonGlowGate: Component = () => {
  const gameState = getGameState();
  const unread = () => gameState.hasUnreadStory();

  return (
    <Show when={unread()}>
      <StoryButtonGlow />
    </Show>
  );
};

export default StoryButtonGlowGate;
