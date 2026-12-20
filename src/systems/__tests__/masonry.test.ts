import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';

/**
 * The Masonry chain: a limestone quarry (lime miner)
 * feeds a concrete mixer (concrete, not tool-boosted). Concrete is the
 * building material for the Insula. See game_design/buildings.md.
 */
describe('the masonry chain', () => {

  it('an iron pick with a staffed blacksmith does not boost the lime miner', () => {
    expect.assertions(1);
    const withoutPick = new GameEngine(createTestWorld({
      buildings: ['limestone_quarry', 'blacksmith'],
      unlockedBuildings: ['limestone_quarry', 'blacksmith'],
      researchedTechs: ['masonry', 'iron_smelting'],
      workers: { lime_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const withPick = new GameEngine(createTestWorld({
      buildings: ['limestone_quarry', 'blacksmith'],
      unlockedBuildings: ['limestone_quarry', 'blacksmith'],
      researchedTechs: ['masonry', 'iron_smelting', 'iron_pick'],
      workers: { lime_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    // The lime miner is outside the iron_pick list, so its output stays at base.
    expect(withPick.getTickRates().lime).toBeCloseTo(withoutPick.getTickRates().lime, 5);
  });

  it('a concrete mixer consumes lime and stone to produce concrete', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['concrete_mixer'],
      unlockedBuildings: ['concrete_mixer'],
      researchedTechs: ['masonry'],
      workers: { concrete_mixer_job: 1 },
      resources: { lime: 100, stone: 100 },
    }));

    const rates = engine.getTickRates();
    const job = JOBS['concrete_mixer_job']!;
    expect(rates.concrete).toBeCloseTo(job.production.concrete!, 5);
    expect(rates.lime).toBeCloseTo(-job.consumption.lime!, 5);
    expect(rates.stone).toBeCloseTo(-job.consumption.stone!, 5);
  });

  it('the concrete mixer is not boosted by iron tools', () => {
    expect.assertions(1);
    const withoutPick = new GameEngine(createTestWorld({
      buildings: ['concrete_mixer', 'blacksmith'],
      unlockedBuildings: ['concrete_mixer', 'blacksmith'],
      researchedTechs: ['masonry', 'iron_smelting'],
      workers: { concrete_mixer_job: 1, blacksmith: 1 },
      resources: { iron: 100, lime: 100, stone: 100 },
    }));

    const withPick = new GameEngine(createTestWorld({
      buildings: ['concrete_mixer', 'blacksmith'],
      unlockedBuildings: ['concrete_mixer', 'blacksmith'],
      researchedTechs: ['masonry', 'iron_smelting', 'iron_pick'],
      workers: { concrete_mixer_job: 1, blacksmith: 1 },
      resources: { iron: 100, lime: 100, stone: 100 },
    }));

    // No iron tool boosts concrete_mixer_job, so the rate is unchanged.
    expect(withPick.getTickRates().concrete).toBeCloseTo(withoutPick.getTickRates().concrete, 5);
  });
});
