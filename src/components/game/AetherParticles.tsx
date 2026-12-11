import { onSettled } from 'solid-js';
import type { Component } from 'solid-js';
import { createAetherParticles, getAetherParticleFrame } from '../../utils/aetherParticles.js';
import type { AetherDirection } from '../../utils/aetherParticles.js';

export interface AetherParticlesProps {
  /** `'in'`: dots stream from the ring to the center. `'out'`: the reverse. */
  direction?: AetherDirection;
  /** Radius of the ring in CSS pixels. */
  radius?: number;
  /** How many dots are in flight at once. */
  count?: number;
  /** Dot color, any CSS color. */
  color?: string;
}

/**
 * A cloud of very small blue dots streaming into or out of a point. The point
 * is the component's own position: it renders a zero-size, relatively
 * positioned anchor with a canvas centered on it, so drop it inside any
 * element (next to a header's dot, on a button corner) and the effect is
 * centered there. The canvas ignores pointer events and never clips.
 *
 * It draws with a plain canvas and `requestAnimationFrame` (no tsparticles):
 * a few dozen 1px dots don't need the engine. With `prefers-reduced-motion`
 * set it draws nothing.
 */
const AetherParticles: Component<AetherParticlesProps> = (props) => {
  let canvas: HTMLCanvasElement | undefined;

  // onSettled must return its cleanup in Solid 2; see ux_design/particles.md.
  onSettled(() => {
    const element = canvas;

    if (!element) {return;}

    const context = element.getContext('2d');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const radius = props.radius ?? 14;
    const direction = props.direction ?? 'in';
    const color = props.color ?? '#4da6ff';
    const particles = createAetherParticles(props.count ?? 40);
    const size = radius * 2;
    const scale = window.devicePixelRatio || 1;
    let frame = 0;
    const start = performance.now();

    element.width = Math.ceil(size * scale);
    element.height = Math.ceil(size * scale);

    const draw = (now: number) => {
      if (!context) {return;}

      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.clearRect(0, 0, size, size);
      context.fillStyle = color;

      for (const particle of particles) {
        const f = getAetherParticleFrame(particle, (now - start) / 1000, radius, direction);

        context.globalAlpha = f.alpha;
        context.beginPath();
        context.arc(radius + f.x, radius + f.y, f.size, 0, Math.PI * 2);
        context.fill();
      }

      frame = requestAnimationFrame(draw);
    };

    const sync = () => {
      cancelAnimationFrame(frame);

      if (motion.matches) {
        context?.clearRect(0, 0, size, size);
      } else {
        frame = requestAnimationFrame(draw);
      }
    };

    sync();
    motion.addEventListener('change', sync);

    return () => {
      cancelAnimationFrame(frame);
      motion.removeEventListener('change', sync);
    };
  });

  return (
    <span class="aether-anchor" aria-hidden="true">
      <canvas
        ref={canvas}
        class="aether-canvas"
        style={{ width: `${(props.radius ?? 14) * 2}px`, height: `${(props.radius ?? 14) * 2}px` }}
      />
    </span>
  );
};

export default AetherParticles;
