import { onSettled } from 'solid-js';
import type { Component } from 'solid-js';
import {
  createDivineMotes,
  createDivineRays,
  getDivineMoteFrame,
  getDivineRayFrame,
} from '../../utils/divineParticles.js';

export interface DivineParticlesProps {
  /** Reach of the beams in CSS pixels. */
  radius?: number;
  /** How many beams fan out from the corner. */
  rays?: number;
  /** How many motes drift along the beams. */
  motes?: number;
  /** Which corner the light comes from: the beams point away from it. */
  side?: 'left' | 'right';
  /** Light color, any CSS color. Defaults to the theme's `--divine-color`. */
  color?: string;
}

/** Peak opacity of a beam; the light reads as soft, not solid. */
const BEAM_ALPHA = 0.55;
const MOTE_ALPHA = 1;
/** Redraw at most this often; slow light doesn't need 60fps. */
const FRAME_MS = 1000 / 30;
const BEAM_PX = 64;
const BEAM_THICK_PX = 16;
const MOTE_PX = 16;

const makeCanvas = (width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] => {
  const sprite = document.createElement('canvas');

  sprite.width = width;
  sprite.height = height;

  return [sprite, sprite.getContext('2d')];
};

/** One beam: bright at the corner, fading along its length and softly at both edges. */
const makeBeamSprite = (color: string): HTMLCanvasElement => {
  const [sprite, context] = makeCanvas(BEAM_PX, BEAM_THICK_PX);

  if (context) {
    const along = context.createLinearGradient(0, 0, BEAM_PX, 0);

    along.addColorStop(0, color);
    along.addColorStop(1, 'transparent');
    context.fillStyle = along;
    context.fillRect(0, 0, BEAM_PX, BEAM_THICK_PX);

    const across = context.createLinearGradient(0, 0, 0, BEAM_THICK_PX);

    across.addColorStop(0, 'transparent');
    across.addColorStop(0.5, '#000');
    across.addColorStop(1, 'transparent');
    context.globalCompositeOperation = 'destination-in';
    context.fillStyle = across;
    context.fillRect(0, 0, BEAM_PX, BEAM_THICK_PX);
  }

  return sprite;
};

/** One soft mote of light. */
const makeMoteSprite = (color: string): HTMLCanvasElement => {
  const [sprite, context] = makeCanvas(MOTE_PX, MOTE_PX);

  if (context) {
    const gradient = context.createRadialGradient(MOTE_PX / 2, MOTE_PX / 2, 0, MOTE_PX / 2, MOTE_PX / 2, MOTE_PX / 2);

    gradient.addColorStop(0, color);
    gradient.addColorStop(0.4, color);
    gradient.addColorStop(1, 'transparent');
    context.fillStyle = gradient;
    context.fillRect(0, 0, MOTE_PX, MOTE_PX);
  }

  return sprite;
};

/**
 * Divine light: soft beams fan out diagonally from the component's own
 * position, swaying and pulsing, with a few motes drifting along them. Like
 * `AetherParticles` it renders a zero-size anchor with a canvas centered on
 * it, so place it in a corner wrapper. The color comes from the theme's
 * `--divine-color` and follows theme changes.
 *
 * Light on CPU: two pre-rendered sprites stamped per beam and mote, drawn at
 * ~30fps, and nothing is drawn with `prefers-reduced-motion`.
 */
const DivineParticles: Component<DivineParticlesProps> = (props) => {
  let canvas: HTMLCanvasElement | undefined;

  // onSettled must return its cleanup in Solid 2; see ux_design/particles.md.
  onSettled(() => {
    const element = canvas;

    if (!element) {return;}

    const context = element.getContext('2d');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const radius = props.radius ?? 14;
    const mirror = props.side === 'right' ? -1 : 1;
    const rays = createDivineRays(props.rays ?? 5);
    const motes = createDivineMotes(props.motes ?? 10, rays.length);
    const size = radius * 2;
    const scale = window.devicePixelRatio || 1;
    const readColor = () => props.color
      ?? (getComputedStyle(element).getPropertyValue('--divine-color').trim() || '#ffd36b');
    let beam = makeBeamSprite(readColor());
    let mote = makeMoteSprite(readColor());
    let frame = 0;
    let lastDraw = 0;
    const start = performance.now();

    element.width = Math.ceil(size * scale);
    element.height = Math.ceil(size * scale);

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);

      if (!context || now - lastDraw < FRAME_MS) {return;}

      lastDraw = now;
      const seconds = (now - start) / 1000;

      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, size, size);

      const frames = rays.map((ray) => getDivineRayFrame(ray, seconds, radius));

      for (const f of frames) {
        context.setTransform(scale * mirror, 0, 0, scale, radius * scale, radius * scale);
        context.rotate(f.angle);
        context.globalAlpha = f.alpha * BEAM_ALPHA;
        context.drawImage(beam, 0, -f.width / 2, f.length, f.width);
      }

      context.setTransform(scale, 0, 0, scale, 0, 0);

      for (const m of motes) {
        const ray = frames[m.ray];

        if (!ray) {continue;}

        const f = getDivineMoteFrame(m, ray, seconds, radius);

        context.globalAlpha = f.alpha * MOTE_ALPHA * (0.6 + 0.4 * ray.alpha);
        context.drawImage(mote, radius + mirror * f.x - f.size, radius + f.y - f.size, f.size * 2, f.size * 2);
      }
    };

    const sync = () => {
      cancelAnimationFrame(frame);

      if (motion.matches) {
        context?.setTransform(1, 0, 0, 1, 0, 0);
        context?.clearRect(0, 0, element.width, element.height);
      } else {
        frame = requestAnimationFrame(draw);
      }
    };

    // The theme is a class on <body>; rebuild the sprites when it changes.
    const themeWatcher = new MutationObserver(() => {
      beam = makeBeamSprite(readColor());
      mote = makeMoteSprite(readColor());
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
    <span class="divine-anchor" aria-hidden="true">
      <canvas
        ref={canvas}
        class="divine-canvas"
        style={{ width: `${(props.radius ?? 14) * 2}px`, height: `${(props.radius ?? 14) * 2}px` }}
      />
    </span>
  );
};

export default DivineParticles;
