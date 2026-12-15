/**
 * The math behind `SteamParticles`: soft puffs that rise from a point, curl
 * sideways and back around as they climb, grow, and fade. Pure functions, so
 * the motion is testable without a canvas. See `ux_design/particles.md`.
 */

export interface SteamParticle {
  /** Where in its trip the puff starts, `[0, 1)`. */
  phase: number;
  /** Seconds for one full trip. */
  period: number;
  /** `-1` or `1`: which way the puff curls. */
  side: number;
  /** Scales the curl and the rise, `[0.7, 1.15]`. */
  reach: number;
  /** Horizontal start offset, as a fraction of the radius, `[-0.25, 0.25]`. */
  offset: number;
}

export interface SteamParticleFrame {
  /** Offset from the center, in CSS pixels. */
  x: number;
  y: number;
  /** `[0, 1]`: 0 at both ends of the trip, peaking early so puffs fade slowly. */
  alpha: number;
  /** Puff radius in CSS pixels; grows as the puff rises. */
  size: number;
}

export const STEAM_PERIOD_RANGE: readonly [number, number] = [3.2, 5.4];
/** Start and end puff radius, as fractions of the effect radius. */
export const STEAM_SIZE_RANGE: readonly [number, number] = [0.14, 0.42];
/** How far around the loop a puff travels, in radians. */
const CURL_ANGLE = Math.PI * 1.35;

/** A fresh set of puffs with random phases, speeds and curl directions. */
export function createSteamParticles(count: number, random: () => number = Math.random): SteamParticle[] {
  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => ({
    phase: random(),
    period: STEAM_PERIOD_RANGE[0] + random() * (STEAM_PERIOD_RANGE[1] - STEAM_PERIOD_RANGE[0]),
    side: random() < 0.5 ? -1 : 1,
    reach: 0.7 + random() * 0.45,
    offset: (random() - 0.5) * 0.5,
  }));
}

/** Where one puff is, `timeSeconds` into the effect. */
export function getSteamParticleFrame(
  particle: SteamParticle,
  timeSeconds: number,
  radius: number,
): SteamParticleFrame {
  const progress = (((timeSeconds / particle.period) + particle.phase) % 1 + 1) % 1;
  const theta = progress * CURL_ANGLE;
  const loop = 0.2 * radius * particle.reach;
  // The loop makes the puff swing out to one side, over the top and back
  // toward the middle; the linear term keeps the whole path climbing.
  const x = particle.offset * radius + particle.side * loop * (1 - Math.cos(theta));
  const y = radius * 0.5 - loop * Math.sin(theta) - radius * 1.05 * particle.reach * progress;
  // Quick fade-in, long fade-out.
  const alpha = Math.sin(Math.PI * Math.pow(progress, 0.6));
  const size = radius * (STEAM_SIZE_RANGE[0] + (STEAM_SIZE_RANGE[1] - STEAM_SIZE_RANGE[0]) * progress);

  return { x, y, alpha, size };
}
