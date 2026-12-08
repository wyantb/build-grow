import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getBuildingType, getBuildingScaledCost, COST_SCALE_FACTOR } from '../../data/buildings.js';

describe('the brazier productivity chain', () => {
  it('a staffed tender boosts a job with bronze tools', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      resources: { bronze: 100 },
    }));

    const rates = engine.getTickRates();
    // Without a tender: 0.25 copper/tick. With 1 active tender: 25% boost → 0.25 * 1.25 = 0.3125
    expect(rates.copper).toBeCloseTo(0.3125, 5);
  });

  it('two active tenders give a larger boost', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 2 },
      resources: { bronze: 100 },
    }));

    const rates = engine.getTickRates();
    // With 2 active tenders: 50% boost → 0.25 * 1.50 = 0.375
    expect(rates.copper).toBeCloseTo(0.375, 5);
  });

  it('a brazier with no tender grants no boost', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1 },
      resources: { bronze: 100 },
    }));

    const rates = engine.getTickRates();
    // The brazier stands idle: no tender, no boost.
    expect(rates.copper).toBeCloseTo(0.25, 5);
  });

  it('a tender grants no boost without the matching bronze tool tech', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['mining'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      resources: { bronze: 100 },
    }));

    const rates = engine.getTickRates();
    // bronze_pick is not researched, so the tender burns bronze for nothing.
    expect(rates.copper).toBeCloseTo(0.25, 5);
  });

  it('a tender that cannot afford bronze grants no boost and burns nothing', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      // Not enough bronze for even one tick (needs 0.4/tick).
      resources: { bronze: 0.1 },
    }));

    const rates = engine.getTickRates();
    // The tender is cold: no boost, and no bronze consumed this tick.
    expect(rates.copper).toBeCloseTo(0.25, 5);
    expect(rates.bronze).toBeCloseTo(0, 5);
  });

  it('a tender consumes bronze per tick', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier'],
      unlockedBuildings: ['brazier'],
      researchedTechs: ['bronze_pick'],
      workers: { brazier_tender: 1 },
      resources: { bronze: 10 },
    }));

    const rates = engine.getTickRates();
    // Each tender burns 0.4 bronze/tick.
    expect(rates.bronze).toBeCloseTo(-0.4, 5);
  });

  it('tender boost stacks with stat bonuses', () => {
    expect.assertions(1);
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
    // 0.25 base * 1.3 strength * 1.25 tender boost = 0.40625
    expect(rates.copper).toBeCloseTo(0.40625, 5);
  });

  it('the boost holds across a batch of ticks while bronze lasts', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      // bronze_alloy is a prerequisite of bronze_pick and also gates bronze
      // storage, so without it the bronze stock clamps to 0 each tick.
      researchedTechs: ['bronze_pick', 'mining', 'bronze_alloy'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      // 40 bronze: enough for 40 / 0.4 = 100 ticks of burning.
      resources: { bronze: 40 },
    }));

    const before = engine.getState().resources.copper;
    engine.runTicks(100);
    const after = engine.getState().resources.copper;

    // Over 100 ticks: 0.25 base * 1.25 boost * 100 = 31.25 copper produced.
    // (copper_miner consumes nothing, so the boost stays on for the full
    // batch as long as the tender's bronze holds.)
    expect(after - before).toBeCloseTo(31.25, 5);
    // Bronze was burned down to near zero over the batch.
    expect(engine.getState().resources.bronze).toBeCloseTo(0, 5);
  });

  it('the boost stops once the tender runs out of bronze', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining', 'bronze_alloy'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      // 4 bronze: enough for 4 / 0.4 = 10 ticks of burning.
      resources: { bronze: 4 },
    }));

    const copperBefore = engine.getState().resources.copper;
    engine.runTicks(20);
    const copperAfter = engine.getState().resources.copper;

    // First 10 ticks at boosted rate (0.25 * 1.25 = 0.3125/tick → 3.125),
    // last 10 ticks at base rate (0.25/tick → 2.5). Total 5.625.
    expect(copperAfter - copperBefore).toBeCloseTo(5.625, 5);
    // Bronze is exhausted.
    expect(engine.getState().resources.bronze).toBeCloseTo(0, 5);
  });
});

describe('the brazier building unlock', () => {
  // The brazier is revealed by { or: [any bronze tool tech] }, so the player
  // can pick any tool first instead of being forced down the food path.
  const bronzeToolTechs = ['bronze_hoe', 'bronze_axe', 'bronze_chisel', 'bronze_pick'] as const;
  // Every tool tech's prereqs, so each one is researchable from this world.
  const toolPrereqs = ['bronze_alloy', 'writing', 'mining', 'clay_making', 'paper_making'];

  it('any one bronze tool tech unlocks the brazier', () => {
    expect.assertions(8);
    for (const tech of bronzeToolTechs) {
      const engine = new GameEngine(createTestWorld({
        researchedTechs: [...toolPrereqs],
        resources: { research: 1000 },
      }));

      expect(engine.researchTechnology(tech)).toBe(true);

      expect(engine.getState().unlockedBuildings).toContain('brazier');
    }
  });

  it('the brazier stays locked while only the tool techs\' prereqs are researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: [...toolPrereqs],
      resources: { research: 1000 },
    }));

    // Research an unrelated tech: the unlock loop runs, but neither
    // bronze_alloy nor writing is itself a bronze tool tech, so the
    // brazier stays locked.
    expect(engine.researchTechnology('hierarchy')).toBe(true);

    expect(engine.getState().unlockedBuildings).not.toContain('brazier');
  });
});

describe('smith building cost scaling', () => {
  // The smiths front-load their boost onto a single worker, so a second copy
  // buys nothing but upkeep. Their per-copy cost escalates at 3.75× (vs the
  // 1.35× every other building uses) to make a second forge a deliberate,
  // expensive choice rather than the default.
  it('the bronzesmith escalates at 3.75× per copy, not the default 1.35×', () => {
    expect.assertions(4);
    const type = getBuildingType('brazier');
    if (!type) {
      throw new Error('The bronzesmith is missing from the catalog.');
    }
    expect(type.scaleFactor).toBe(3.75);

    const researched = new Set<string>();
    // First copy is base cost; second scales by the override, not the default.
    expect(getBuildingScaledCost(type, 1, researched).bronze)
      .toBe(Math.ceil(15 * 3.75));
    expect(getBuildingScaledCost(type, 2, researched).bronze)
      .toBe(Math.ceil(15 * 3.75 ** 2));
    // A 1.35× factor would give a smaller second copy; assert they differ so
    // a future change that drops the override is caught.
    expect(getBuildingScaledCost(type, 2, researched).bronze)
      .toBeGreaterThan(Math.ceil(15 * COST_SCALE_FACTOR ** 2));
  });

  it('the blacksmith escalates at 3.75× per copy', () => {
    expect.assertions(3);
    const type = getBuildingType('blacksmith');
    if (!type) {
      throw new Error('The blacksmith is missing from the catalog.');
    }
    expect(type.scaleFactor).toBe(3.75);

    const researched = new Set<string>();
    expect(getBuildingScaledCost(type, 1, researched).iron)
      .toBe(Math.ceil(35 * 3.75));
    expect(getBuildingScaledCost(type, 2, researched).iron)
      .toBe(Math.ceil(35 * 3.75 ** 2));
  });

  it('buildings without a scaleFactor override still use the default 1.35×', () => {
    expect.assertions(2);
    const hut = getBuildingType('hut');
    if (!hut) {
      throw new Error('The hut is missing from the catalog.');
    }
    expect(hut.scaleFactor).toBeUndefined();

    const researched = new Set<string>();
    expect(getBuildingScaledCost(hut, 2, researched).wood)
      .toBe(Math.ceil(20 * COST_SCALE_FACTOR ** 2));
  });
});
