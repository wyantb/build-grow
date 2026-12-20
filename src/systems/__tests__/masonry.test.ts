import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { createInitialState } from '../../types/worldState.js';
import { getBuildingType } from '../../data/buildings.js';
import { JOBS } from '../../data/jobs.js';

/**
 * The Masonry chain: a limestone quarry (lime miner)
 * feeds a concrete mixer (concrete, not tool-boosted). Concrete is the
 * building material for the Insula. See game_design/buildings.md.
 */
describe('the masonry chain', () => {
  it('masonry tech sits in the Roman period behind iron_chisel', () => {
    expect.assertions(3);
    const tech = TECHNOLOGIES.masonry;
    expect(tech).toBeDefined();
    expect(tech.period).toBe('roman');
    expect(tech.prereqs).toEqual(['iron_chisel']);
  });

  it('a lime miner produces its base lime rate', () => {
    expect.assertions(1);
    const base = new GameEngine(createTestWorld({
      buildings: ['limestone_quarry'],
      unlockedBuildings: ['limestone_quarry'],
      researchedTechs: ['masonry'],
      workers: { lime_miner: 1 },
    }));

    const rates = base.getTickRates();
    // The catalog rate at neutral stats.
    expect(rates.lime).toBeCloseTo(JOBS['lime_miner']!.production.lime!, 5);
  });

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

  it('lime and concrete have no storage before masonry is researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: [],
    }));

    expect(engine.getMaxStorage('lime' as never)).toBe(0);
    expect(engine.getMaxStorage('concrete' as never)).toBe(0);
  });

  it('lime and concrete gain city-center storage once masonry is researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['masonry'],
    }));

    expect(engine.getMaxStorage('lime' as never)).toBe(createInitialState().cityCenter.storage.lime);
    expect(engine.getMaxStorage('concrete' as never)).toBe(createInitialState().cityCenter.storage.concrete);
  });

  it('the limestone quarry and concrete mixer have a bill of raw materials and ingots', () => {
    expect.assertions(2);
    const quarry = getBuildingType('limestone_quarry')!;
    const mixer = getBuildingType('concrete_mixer')!;

    expect(Object.keys(quarry.cost).sort()).toEqual(['iron', 'stone', 'wood']);
    expect(Object.keys(mixer.cost).sort()).toEqual(['clay', 'stone', 'wood']);
  });
});
