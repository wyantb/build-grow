import { describe, expect, it } from 'vitest';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { JOBS } from '../../data/jobs.js';
import { COMPACTION_TECH_ID, COMPACTOR_JOB_ID } from '../../data/compaction.js';
import { DIVINER_TECH_ID } from '../../data/divination.js';
import {
  DIVINE_ANGLE_RANGE,
  DIVINE_MIN_ALPHA,
  createDivineMotes,
  createDivineRays,
  getDivineMoteFrame,
  getDivineRayFrame,
} from '../divineParticles.js';

const sequence = (values: number[]) => {
  let i = 0;

  return () => values[i++ % values.length] ?? 0;
};

describe('divineParticles', () => {
  it('fans the requested number of beams across the angle range', () => {
    expect.assertions(4);
    const rays = createDivineRays(5);

    expect(rays).toHaveLength(5);
    expect(rays.every((r) => r.angle >= DIVINE_ANGLE_RANGE[0] && r.angle <= DIVINE_ANGLE_RANGE[1])).toBe(true);
    expect(rays.every((r, i) => i === 0 || (rays[i - 1]?.angle ?? 0) < r.angle)).toBe(true);
    expect(createDivineRays(-2)).toHaveLength(0);
  });

  it('is deterministic for a given random source', () => {
    expect.assertions(2);
    const a = createDivineRays(4, sequence([0.1, 0.5, 0.9]));
    const b = createDivineRays(4, sequence([0.1, 0.5, 0.9]));

    expect(a).toEqual(b);
    expect(createDivineMotes(3, 4, sequence([0.2, 0.8]))).toEqual(createDivineMotes(3, 4, sequence([0.2, 0.8])));
  });

  it('keeps every beam sway-bounded and never fully dark', () => {
    expect.assertions(2);
    const [ray] = createDivineRays(1);
    const frames = Array.from({ length: 200 }, (_, i) => getDivineRayFrame(ray!, i * 0.37, 14));

    expect(frames.every((f) => Math.abs(f.angle - ray!.angle) <= ray!.swayAmount + 1e-9)).toBe(true);
    expect(frames.every((f) => f.alpha >= DIVINE_MIN_ALPHA - 1e-9 && f.alpha <= 1 + 1e-9)).toBe(true);
  });

  it('scales beam length and width with the radius', () => {
    expect.assertions(2);
    const [ray] = createDivineRays(1);
    const small = getDivineRayFrame(ray!, 0, 10);
    const big = getDivineRayFrame(ray!, 0, 20);

    expect(big.length).toBeCloseTo(small.length * 2, 5);
    expect(big.width).toBeCloseTo(small.width * 2, 5);
  });

  it('deals motes onto existing beams', () => {
    expect.assertions(2);
    const motes = createDivineMotes(20, 3);

    expect(motes).toHaveLength(20);
    expect(motes.every((m) => m.ray >= 0 && m.ray < 3)).toBe(true);
  });

  it('drifts a mote outward along its beam, fading at both ends', () => {
    expect.assertions(3);
    const ray = { angle: 0.7, length: 20, width: 6, alpha: 1 };
    const mote = { ray: 0, phase: 0, period: 4, lane: 0, size: 0.07 };
    const early = getDivineMoteFrame(mote, ray, 0.5, 14);
    const late = getDivineMoteFrame(mote, ray, 3.5, 14);

    expect(Math.hypot(late.x, late.y)).toBeGreaterThan(Math.hypot(early.x, early.y));
    expect(getDivineMoteFrame(mote, ray, 0, 14).alpha).toBeCloseTo(0, 5);
    expect(getDivineMoteFrame(mote, ray, -1, 14).alpha).toBeGreaterThanOrEqual(0);
  });

  it('tags the monuments, compaction and diviner techs and the compactor job', () => {
    expect.assertions(2);
    const tagged = Object.values(TECHNOLOGIES).filter((t) => 'divinetech' in t && t.divinetech).map((t) => t.id);

    expect(tagged).toEqual(['monuments', COMPACTION_TECH_ID, DIVINER_TECH_ID]);
    expect(Object.values(JOBS).filter((j) => j.divinetech).map((j) => j.id)).toEqual([COMPACTOR_JOB_ID]);
  });
});
