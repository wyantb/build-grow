/**
 * The math behind `AetherParticles`: a stream of tiny dots that travel between
 * a ring and its center. Pure functions, so the motion is testable without a
 * canvas. See `ux_design/particles.md`.
 */

/** Which way the dots travel: from the ring into the center, or out of it. */
export type AetherDirection = 'in' | 'out';

export interface AetherParticle {
  /** Direction of travel from the center, in radians. */
  angle: number;
  /** Where in its trip the particle starts, `[0, 1)`. */
  phase: number;
  /** Seconds for one full trip. */
  period: number;
  /** Dot radius in CSS pixels. */
  size: number;
}

export interface AetherParticleFrame {
  /** Offset from the center, in CSS pixels. */
  x: number;
  y: number;
  /** `[0, 1]`: 0 at both ends of the trip, so dots fade in and out. */
  alpha: number;
  size: number;
}

export const AETHER_PERIOD_RANGE: readonly [number, number] = [1.4, 2.9];
export const AETHER_SIZE_RANGE: readonly [number, number] = [0.6, 1.3];

/** A fresh set of particles with random angles, phases, speeds and sizes. */
export function createAetherParticles(count: number, random: () => number = Math.random): AetherParticle[] {
  const lerp = (range: readonly [number, number]) => range[0] + random() * (range[1] - range[0]);

  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => ({
    angle: random() * Math.PI * 2,
    phase: random(),
    period: lerp(AETHER_PERIOD_RANGE),
    size: lerp(AETHER_SIZE_RANGE),
  }));
}

/** Where one particle is, `timeSeconds` into the effect. */
export function getAetherParticleFrame(
  particle: AetherParticle,
  timeSeconds: number,
  radius: number,
  direction: AetherDirection,
): AetherParticleFrame {
  const progress = (((timeSeconds / particle.period) + particle.phase) % 1 + 1) % 1;
  const distance = direction === 'in' ? radius * (1 - progress) : radius * progress;

  return {
    x: Math.cos(particle.angle) * distance,
    y: Math.sin(particle.angle) * distance,
    alpha: Math.sin(Math.PI * progress),
    size: particle.size,
  };
}
