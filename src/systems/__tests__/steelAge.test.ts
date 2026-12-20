import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';

describe('the steelworker', () => {

  it('produces nothing without coal', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['bessemer_converter'],
      unlockedBuildings: ['bessemer_converter'],
      researchedTechs: ['steel_production'],
      workers: { steelworker: 1 },
      resources: { iron: 100, coal: 0 },
    }));

    expect(engine.getTickRates().steel).toBe(0);
  });
});

describe('the steelsmith tool boost', () => {
  const pickTargets = JOBS['steelsmith']!.boosts!.byTech!['steel_pick'] as Record<string, number>;
  const pickRate = pickTargets['iron_miner']!;
  const minerRate = JOBS['iron_miner']!.production.iron_ore!;

  const mine = (steel: number, researchedTechs: string[], extra: { blacksmith?: number } = {}) =>
    new GameEngine(createTestWorld({
      buildings: ['steelsmith', 'blacksmith', 'iron_mine'],
      unlockedBuildings: ['steelsmith', 'blacksmith', 'iron_mine'],
      researchedTechs,
      workers: { iron_miner: 1, steelsmith: 1, ...extra },
      resources: { steel, iron: 100 },
    }));

  it('multiplies with the blacksmith rather than adding', () => {
    expect.assertions(1);
    const engine = mine(100, ['steel_pick', 'iron_pick', 'iron_mining'], { blacksmith: 1 });
    const ironPerWorker = JOBS['blacksmith']!.boosts!.perWorker;
    expect(engine.getTickRates().iron_ore).toBeCloseTo(minerRate * (1 + pickRate) * (1 + ironPerWorker), 5);
  });
});

describe('urban rowhomes', () => {
  const world = (researchedTechs: string[]) => new GameEngine(createTestWorld({
    buildings: ['hut', 'hut'],
    researchedTechs,
  }));
  const hutHousing = (engine: GameEngine) =>
    engine.getHousingBreakdown().find((e) => /^(Hut|Rowhome) /.test(e.label))!.value;

  it('each hut houses one more person once researched', () => {
    expect.assertions(1);
    expect(hutHousing(world(['urban_rowhomes']))).toBe(hutHousing(world([])) + 2);
  });
});
