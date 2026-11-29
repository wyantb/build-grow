import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';

describe('the brazier productivity chain', () => {
  it('a staffed tender boosts a job with bronze tools', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      resources: { bronze: 100 },
    }));

    const rates = engine.getTickRates();
    // Without a tender: 0.3 copper/tick. With 1 active tender: 10% boost → 0.3 * 1.10 = 0.33
    expect(rates.copper).toBeCloseTo(0.33, 5);
  });

  it('two active tenders give a larger boost', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 2 },
      resources: { bronze: 100 },
    }));

    const rates = engine.getTickRates();
    // With 2 active tenders: 20% boost → 0.3 * 1.20 = 0.36
    expect(rates.copper).toBeCloseTo(0.36, 5);
  });

  it('a brazier with no tender grants no boost', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1 },
      resources: { bronze: 100 },
    }));

    const rates = engine.getTickRates();
    // The brazier stands idle: no tender, no boost.
    expect(rates.copper).toBeCloseTo(0.3, 5);
  });

  it('a tender grants no boost without the matching bronze tool tech', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['mining'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      resources: { bronze: 100 },
    }));

    const rates = engine.getTickRates();
    // bronze_pick is not researched, so the tender burns bronze for nothing.
    expect(rates.copper).toBeCloseTo(0.3, 5);
  });

  it('a tender that cannot afford bronze grants no boost and burns nothing', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      // Not enough bronze for even one tick (needs 0.5/tick).
      resources: { bronze: 0.1 },
    }));

    const rates = engine.getTickRates();
    // The tender is cold: no boost, and no bronze consumed this tick.
    expect(rates.copper).toBeCloseTo(0.3, 5);
    expect(rates.bronze).toBeCloseTo(0, 5);
  });

  it('a tender consumes bronze per tick', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier'],
      unlockedBuildings: ['brazier'],
      researchedTechs: ['bronze_pick'],
      workers: { brazier_tender: 1 },
      resources: { bronze: 10 },
    }));

    const rates = engine.getTickRates();
    // Each tender burns 0.5 bronze/tick.
    expect(rates.bronze).toBeCloseTo(-0.5, 5);
  });

  it('tender boost stacks with stat bonuses', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      resources: { bronze: 100 },
      species: {
        human: { strength: 130 },
      },
      jobSpecies: { copper_miner: { human: 1 } },
    }));

    const rates = engine.getTickRates();
    // 0.3 base * 1.3 strength * 1.1 tender boost = 0.429
    expect(rates.copper).toBeCloseTo(0.429, 5);
  });

  it('the boost holds across a batch of ticks while bronze lasts', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      // bronze_alloy is a prerequisite of bronze_pick and also gates bronze
      // storage, so without it the bronze stock clamps to 0 each tick.
      researchedTechs: ['bronze_pick', 'mining', 'bronze_alloy'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      // 50 bronze: enough for 50 / 0.5 = 100 ticks of burning.
      resources: { bronze: 50, stone: 1000 },
    }));

    const before = engine.getState().resources.copper;
    engine.runTicks(100);
    const after = engine.getState().resources.copper;

    // Over 100 ticks: 0.3 base * 1.10 boost * 100 = 33 copper produced.
    // (copper_miner consumes stone, not bronze, so the boost stays on for
    // the full batch as long as the tender's bronze holds.)
    expect(after - before).toBeCloseTo(33, 5);
    // Bronze was burned down to near zero over the batch.
    expect(engine.getState().resources.bronze).toBeCloseTo(0, 5);
  });

  it('the boost stops once the tender runs out of bronze', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining', 'bronze_alloy'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      // 5 bronze: enough for 5 / 0.5 = 10 ticks of burning.
      resources: { bronze: 5, stone: 1000 },
    }));

    const copperBefore = engine.getState().resources.copper;
    engine.runTicks(20);
    const copperAfter = engine.getState().resources.copper;

    // First 10 ticks at boosted rate (0.3 * 1.10 = 0.33/tick → 3.3),
    // last 10 ticks at base rate (0.3/tick → 3.0). Total 6.3.
    expect(copperAfter - copperBefore).toBeCloseTo(6.3, 5);
    // Bronze is exhausted.
    expect(engine.getState().resources.bronze).toBeCloseTo(0, 5);
  });
});
