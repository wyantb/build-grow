/**
 * The math behind `DivineParticles`: a few soft beams of light fanning out
 * diagonally from a corner, swaying slowly and pulsing in brightness, with
 * motes drifting outward along them. Pure functions, so the motion is
 * testable without a canvas. Angles are radians from the +x axis toward +y
 * (down on screen), so the beams point down and to the right; the component
 * mirrors them for a source on the right. See `ux_design/particles.md`.
 */

export interface DivineRay {
  /** Resting direction, between `DIVINE_ANGLE_RANGE`. */
  angle: number;
  /** Radians the beam sways to either side of its resting direction. */
  swayAmount: number;
  /** Seconds for one full sway. */
  swayPeriod: number;
  swayPhase: number;
  /** Seconds for one full brightness pulse. */
  pulsePeriod: number;
  pulsePhase: number;
  /** Beam length as a fraction of the longest beam, `[0.7, 1]`. */
  length: number;
  /** Beam width at its far end, as a fraction of the effect radius. */
  width: number;
}

export interface DivineRayFrame {
  angle: number;
  /** Beam length in CSS pixels. */
  length: number;
  /** Beam width in CSS pixels. */
  width: number;
  /** `[DIVINE_MIN_ALPHA, 1]`: the pulse never lets a beam disappear. */
  alpha: number;
}

export interface DivineMote {
  /** Index of the beam the mote drifts along. */
  ray: number;
  /** Where in its trip the mote starts, `[0, 1)`. */
  phase: number;
  /** Seconds for one trip from the corner to the end of the beam. */
  period: number;
  /** Sideways position within the beam, `[-0.5, 0.5]` of its width. */
  lane: number;
  /** Mote radius as a fraction of the effect radius. */
  size: number;
}

export interface DivineMoteFrame {
  /** Offset from the corner, in CSS pixels. */
  x: number;
  y: number;
  /** `[0, 1]`: 0 at both ends of the trip. */
  alpha: number;
  /** Mote radius in CSS pixels. */
  size: number;
}

/** The fan: from nearly flat to nearly straight down, so beams stay inside the host. */
export const DIVINE_ANGLE_RANGE: readonly [number, number] = [0.15, 1.42];
export const DIVINE_SWAY_PERIOD_RANGE: readonly [number, number] = [6, 11];
export const DIVINE_PULSE_PERIOD_RANGE: readonly [number, number] = [4, 8];
export const DIVINE_MIN_ALPHA = 0.5;
/** The longest beam, as a multiple of the effect radius. */
const MAX_BEAM_LENGTH = 1.3;

const lerp = (range: readonly [number, number], t: number): number => range[0] + (range[1] - range[0]) * t;

/**
 * `count` beams spread evenly across the fan, each nudged a little off its
 * even slot so the fan is not mechanical.
 */
export function createDivineRays(count: number, random: () => number = Math.random): DivineRay[] {
  const total = Math.max(0, Math.floor(count));

  return Array.from({ length: total }, (_, i) => {
    const slot = (i + 0.5 + (random() - 0.5) * 0.5) / total;

    return {
      angle: lerp(DIVINE_ANGLE_RANGE, slot),
      swayAmount: 0.04 + random() * 0.06,
      swayPeriod: lerp(DIVINE_SWAY_PERIOD_RANGE, random()),
      swayPhase: random(),
      pulsePeriod: lerp(DIVINE_PULSE_PERIOD_RANGE, random()),
      pulsePhase: random(),
      length: 0.7 + random() * 0.3,
      width: 0.26 + random() * 0.24,
    };
  });
}

/** `count` motes, dealt onto random beams of a fan of `rayCount`. */
export function createDivineMotes(count: number, rayCount: number, random: () => number = Math.random): DivineMote[] {
  const rays = Math.max(1, Math.floor(rayCount));

  return Array.from({ length: Math.max(0, Math.floor(count)) }, () => ({
    ray: Math.min(rays - 1, Math.floor(random() * rays)),
    phase: random(),
    period: 3 + random() * 3,
    lane: random() - 0.5,
    size: 0.07 + random() * 0.05,
  }));
}

/** Where one beam points and how bright it is, `timeSeconds` into the effect. */
export function getDivineRayFrame(ray: DivineRay, timeSeconds: number, radius: number): DivineRayFrame {
  const sway = Math.sin(2 * Math.PI * (timeSeconds / ray.swayPeriod + ray.swayPhase));
  const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * (timeSeconds / ray.pulsePeriod + ray.pulsePhase));

  return {
    angle: ray.angle + ray.swayAmount * sway,
    length: radius * MAX_BEAM_LENGTH * ray.length,
    width: radius * ray.width,
    alpha: DIVINE_MIN_ALPHA + (1 - DIVINE_MIN_ALPHA) * pulse,
  };
}

/** Where one mote is on its beam's current frame, `timeSeconds` into the effect. */
export function getDivineMoteFrame(
  mote: DivineMote,
  ray: DivineRayFrame,
  timeSeconds: number,
  radius: number,
): DivineMoteFrame {
  const progress = (((timeSeconds / mote.period) + mote.phase) % 1 + 1) % 1;
  const along = progress * ray.length;
  // The beam widens as it goes, and the mote keeps to its lane inside it.
  const across = mote.lane * ray.width * progress;

  return {
    x: Math.cos(ray.angle) * along - Math.sin(ray.angle) * across,
    y: Math.sin(ray.angle) * along + Math.cos(ray.angle) * across,
    alpha: Math.sin(Math.PI * progress),
    size: radius * mote.size,
  };
}
