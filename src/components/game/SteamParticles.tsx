import { onSettled } from 'solid-js';
import type { Component } from 'solid-js';
import { createSteamParticles, getSteamParticleFrame } from '../../utils/steamParticles.js';

export interface SteamParticlesProps {
  /** Radius of the effect in CSS pixels. */
  radius?: number;
  /** How many puffs are in flight at once. */
  count?: number;
  /** Puff color, any CSS color. Defaults to the theme's `--steam-color`. */
  color?: string;
}

/** Peak opacity of a puff; the cloud reads as soft, not solid. */
const PEAK_ALPHA = 0.32;
/** Redraw at most this often; a soft cloud doesn't need 60fps. */
const FRAME_MS = 1000 / 30;
const SPRITE_PX = 64;

/** One soft, blurred puff drawn once in `color`, then stamped for every particle. */
const makeSprite = (color: string): HTMLCanvasElement => {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_PX;
  sprite.height = SPRITE_PX;
  const context = sprite.getContext('2d');

  if (context) {
    const gradient = context.createRadialGradient(SPRITE_PX / 2, SPRITE_PX / 2, 0, SPRITE_PX / 2, SPRITE_PX / 2, SPRITE_PX / 2);

    gradient.addColorStop(0, color);
    gradient.addColorStop(0.5, color);
    gradient.addColorStop(1, 'transparent');
    context.fillStyle = gradient;
    context.fillRect(0, 0, SPRITE_PX, SPRITE_PX);
  }

  return sprite;
};

/**
 * A billowing cloud of soft puffs: they rise from the component's own
 * position, curl to one side and back around, grow, and fade. Like
 * `AetherParticles` it renders a zero-size anchor with a canvas centered on
 * it. The color comes from the theme's `--steam-color` (white in dark mode,
 * dark gray in light mode) and follows theme changes.
 *
 * Light on CPU: one pre-rendered sprite stamped per puff, drawn at ~30fps,
 * and nothing is drawn with `prefers-reduced-motion`.
 */
const SteamParticles: Component<SteamParticlesProps> = (props) => {
  let canvas: HTMLCanvasElement | undefined;

  // onSettled must return its cleanup in Solid 2; see ux_design/particles.md.
  onSettled(() => {
    const element = canvas;

    if (!element) {return;}

    const context = element.getContext('2d');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const radius = props.radius ?? 14;
    const particles = createSteamParticles(props.count ?? 12);
    const size = radius * 2;
    const scale = window.devicePixelRatio || 1;
    const readColor = () => props.color
      ?? (getComputedStyle(element).getPropertyValue('--steam-color').trim() || '#ffffff');
    let sprite = makeSprite(readColor());
    let frame = 0;
    let lastDraw = 0;
    const start = performance.now();

    element.width = Math.ceil(size * scale);
    element.height = Math.ceil(size * scale);

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);

      if (!context || now - lastDraw < FRAME_MS) {return;}

      lastDraw = now;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, size, size);

      for (const particle of particles) {
        const f = getSteamParticleFrame(particle, (now - start) / 1000, radius);

        context.globalAlpha = f.alpha * PEAK_ALPHA;
        context.drawImage(sprite, radius + f.x - f.size, radius + f.y - f.size, f.size * 2, f.size * 2);
      }
    };

    const sync = () => {
      cancelAnimationFrame(frame);

      if (motion.matches) {
        context?.clearRect(0, 0, size, size);
      } else {
        frame = requestAnimationFrame(draw);
      }
    };

    // The theme is a class on <body>; rebuild the sprite when it changes.
    const themeWatcher = new MutationObserver(() => {
      sprite = makeSprite(readColor());
    });

    themeWatcher.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    sync();
    motion.addEventListener('change', sync);

    return () => {
      cancelAnimationFrame(frame);
      themeWatcher.disconnect();
      motion.removeEventListener('change', sync);
    };
  });

  return (
    <span class="steam-anchor" aria-hidden="true">
      <canvas
        ref={canvas}
        class="steam-canvas"
        style={{ width: `${(props.radius ?? 14) * 2}px`, height: `${(props.radius ?? 14) * 2}px` }}
      />
    </span>
  );
};

export default SteamParticles;
