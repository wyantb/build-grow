import { describe, expect, it } from 'vitest';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { JOBS } from '../../data/jobs.js';
import {
  STEAM_PERIOD_RANGE,
  createSteamParticles,
  getSteamParticleFrame,
} from '../steamParticles.js';

const sequence = (values: number[]) => {
  let i = 0;

  return () => values[i++ % values.length] ?? 0;
};

describe('steamParticles', () => {
  it('creates the requested number of puffs within range', () => {
    expect.assertions(4);
    const particles = createSteamParticles(25);

    expect(particles).toHaveLength(25);
    expect(particles.every((p) => p.period >= STEAM_PERIOD_RANGE[0] && p.period <= STEAM_PERIOD_RANGE[1])).toBe(true);
    expect(particles.every((p) => p.side === 1 || p.side === -1)).toBe(true);
    expect(createSteamParticles(-3)).toHaveLength(0);
  });

  it('is deterministic for a given random source', () => {
    expect.assertions(1);
    const a = createSteamParticles(4, sequence([0.1, 0.5, 0.9, 0.3, 0.7]));
    const b = createSteamParticles(4, sequence([0.1, 0.5, 0.9, 0.3, 0.7]));

    expect(a).toEqual(b);
  });

  it('fades in and out at both ends of a trip', () => {
    expect.assertions(2);
    const puff = { phase: 0, period: 4, side: 1, reach: 1, offset: 0 };

    expect(getSteamParticleFrame(puff, 0, 14).alpha).toBeCloseTo(0, 5);
    expect(getSteamParticleFrame(puff, 4, 14).alpha).toBeCloseTo(0, 5);
  });

  it('rises and grows over a trip', () => {
    expect.assertions(2);
    const puff = { phase: 0, period: 4, side: 1, reach: 1, offset: 0 };
    const early = getSteamParticleFrame(puff, 0.2, 14);
    const late = getSteamParticleFrame(puff, 3.8, 14);

    expect(late.y).toBeLessThan(early.y);
    expect(late.size).toBeGreaterThan(early.size);
  });

  it('curls out to its side and back toward the middle', () => {
    expect.assertions(3);
    const right = { phase: 0, period: 4, side: 1, reach: 1, offset: 0 };
    const left = { ...right, side: -1 };
    const outRight = getSteamParticleFrame(right, 2, 14);
    const outLeft = getSteamParticleFrame(left, 2, 14);
    const end = getSteamParticleFrame(right, 3.99, 14);

    expect(outRight.x).toBeGreaterThan(0);
    expect(outLeft.x).toBeLessThan(0);
    expect(end.x).toBeLessThan(outRight.x);
  });

  it('wraps time, including negative time', () => {
    expect.assertions(2);
    const puff = { phase: 0.25, period: 4, side: 1, reach: 1, offset: 0 };

    expect(getSteamParticleFrame(puff, 4, 14).x).toBeCloseTo(getSteamParticleFrame(puff, 0, 14).x, 5);
    expect(getSteamParticleFrame(puff, -1, 14).alpha).toBeGreaterThanOrEqual(0);
  });

  it('tags the steam-engine techs and the steam jobs', () => {
    expect.assertions(4);
    const tagged = Object.values(TECHNOLOGIES).filter((t) => 'steamtech' in t && t.steamtech);

    expect(tagged.length).toBeGreaterThan(0);
    expect(tagged.every((t) => t.period === 'steam_age' || t.period === 'fusion_age')).toBe(true);
    expect(JOBS['steam_fitter']?.steamtech).toBe(true);
    expect(JOBS['steam_engineer']?.steamtech).toBe(true);
  });
});
