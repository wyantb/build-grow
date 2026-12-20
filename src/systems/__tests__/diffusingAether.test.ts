import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getManaCaptures } from '../manaSystem.js';
import { getAetherFloorSchedule, getDiffusedAetherFloor } from '../../data/mana.js';
import { JOBS } from '../../data/jobs.js';

const HOUR = 3600;

describe('the diffusing aether floor', () => {
  it('holds the purchased floor for the first six hours', () => {
    expect.assertions(4);
    expect(getDiffusedAetherFloor(10, 0)).toBe(10);
    expect(getDiffusedAetherFloor(10, 3 * HOUR)).toBe(10);
    expect(getDiffusedAetherFloor(10, 6 * HOUR)).toBe(10);
    expect(getDiffusedAetherFloor(10, 6 * HOUR + 1)).toBeLessThan(10);
  });

  it('steps once per game hour', () => {
    expect.assertions(3);
    expect(getDiffusedAetherFloor(10, 7 * HOUR)).toBe(getDiffusedAetherFloor(10, 6 * HOUR + 1));
    expect(getDiffusedAetherFloor(10, 7 * HOUR + 1)).toBeLessThan(getDiffusedAetherFloor(10, 7 * HOUR));
    expect(getDiffusedAetherFloor(10, 8 * HOUR)).toBe(getDiffusedAetherFloor(10, 7 * HOUR + 1));
  });

  it('diffuses to about 63% at a day and about 16% at day 7', () => {
    expect.assertions(3);
    expect(getDiffusedAetherFloor(10, 24 * HOUR)).toBeCloseTo(6.3, 1);
    expect(getDiffusedAetherFloor(10, 144 * HOUR)).toBeCloseTo(1.82, 2);
    expect(getDiffusedAetherFloor(10, 168 * HOUR)).toBeCloseTo(1.59, 2);
  });

  it('falls in a straight line from day 7 to nothing at day 14', () => {
    expect.assertions(5);
    const day7 = getDiffusedAetherFloor(10, 168 * HOUR);
    const step = day7 / 168;

    expect(getDiffusedAetherFloor(10, 169 * HOUR)).toBeCloseTo(day7 - step, 8);
    expect(getDiffusedAetherFloor(10, 200 * HOUR) - getDiffusedAetherFloor(10, 201 * HOUR)).toBeCloseTo(step, 8);
    expect(getDiffusedAetherFloor(10, 252 * HOUR)).toBeCloseTo(day7 / 2, 8);
    expect(getDiffusedAetherFloor(10, 336 * HOUR)).toBe(0);
    expect(getDiffusedAetherFloor(10, 500 * HOUR)).toBe(0);
  });

  it('is 0 for a floor that was never bought', () => {
    expect.assertions(1);
    expect(getDiffusedAetherFloor(0, 24 * HOUR)).toBe(0);
  });

  it('reports where the floor stands and when it next changes', () => {
    expect.assertions(9);
    const start = getAetherFloorSchedule(30, 0);

    expect(start.holding).toBe(true);
    expect(start.current).toBe(30);
    expect(start.secondsToDiffusion).toBe(6 * HOUR);
    expect(getAetherFloorSchedule(30, 1 * HOUR).secondsToDiffusion).toBe(5 * HOUR);
    expect(start.secondsToNextStep).toBe(HOUR);

    const later = getAetherFloorSchedule(30, 24 * HOUR + 600);

    expect(later.holding).toBe(false);
    expect(later.secondsToNextStep).toBe(HOUR - 600);
    expect(getAetherFloorSchedule(30, 400 * HOUR).gone).toBe(true);
    expect(getAetherFloorSchedule(0, 400 * HOUR).gone).toBe(false);
  });

  it('counts the floor in the aether available, so a new world shows it at once', () => {
    expect.assertions(2);
    const w = createTestWorld({ gameTime: 0 });
    w.worldMana = 0;
    w.aetherFloor = 6;
    const engine = new GameEngine(w);

    expect(engine.getWorldMana()).toBe(0);
    expect(engine.getAetherAvailable()).toBe(6);
  });

  it('feeds the pullers what is left of the floor at that point in the loop', () => {
    expect.assertions(2);
    const world = (gameTime: number) => {
      const w = createTestWorld({
        population: 10,
        buildings: ['crystallization_hall'],
        researchedTechs: ['aether_crystallization'],
        skills: ['mana_knowledge'],
        workers: { crystallizer: 2 },
        gameTime,
      });
      w.worldMana = 0;
      w.aetherFloor = 30;
      w.lastPulseTime = 1e9;

      return new GameEngine(w);
    };
    const captured = (engine: GameEngine): number => getManaCaptures(engine.getState()).get('crystallizer')!;

    expect(captured(world(2 * HOUR))).toBeCloseTo(JOBS['crystallizer']!.aetherPull! * 2 * 30, 6);
    expect(captured(world(24 * HOUR))).toBeCloseTo(JOBS['crystallizer']!.aetherPull! * 2 * getDiffusedAetherFloor(30, 24 * HOUR), 6);
  });
});
