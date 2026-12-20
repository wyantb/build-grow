import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { getBuildingType, getBuildingScaledCost, COST_SCALE_FACTOR } from '../../data/buildings.js';

const COPPER = JOBS['copper_miner']!.production.copper!;
const BOOST = JOBS['brazier_tender']!.boosts!.perWorker!;
const UPKEEP = JOBS['brazier_tender']!.consumption.bronze!;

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
    expect(rates.copper).toBeCloseTo(COPPER * (1 + BOOST), 5);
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
    // Workers of one granter add.
    expect(rates.copper).toBeCloseTo(COPPER * (1 + 2 * BOOST), 5);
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
    expect(rates.copper).toBeCloseTo(COPPER, 5);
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
    expect(rates.copper).toBeCloseTo(COPPER, 5);
  });

  it('a tender that cannot afford bronze grants no boost and burns nothing', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'copper_mine'],
      unlockedBuildings: ['brazier', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1 },
      // Not enough bronze for even one tick of upkeep.
      resources: { bronze: UPKEEP / 4 },
    }));

    const rates = engine.getTickRates();
    // The tender is cold: no boost, and no bronze consumed this tick.
    expect(rates.copper).toBeCloseTo(COPPER, 5);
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
    expect(rates.bronze).toBeCloseTo(-UPKEEP, 5);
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
    // base * strength factor (130 strength = x1.3) * tender boost
    expect(rates.copper).toBeCloseTo(COPPER * 1.3 * (1 + BOOST), 5);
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
      // Exactly enough bronze for 100 ticks of burning.
      resources: { bronze: UPKEEP * 100 },
    }));

    const before = engine.getState().resources.copper;
    engine.runTicks(100);
    const after = engine.getState().resources.copper;

    // The boost stays on for the full batch as long as the tender's bronze holds.
    expect(after - before).toBeCloseTo(COPPER * (1 + BOOST) * 100, 5);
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
      // Exactly enough bronze for 10 ticks of burning.
      resources: { bronze: UPKEEP * 10 },
    }));

    const copperBefore = engine.getState().resources.copper;
    engine.runTicks(20);
    const copperAfter = engine.getState().resources.copper;

    // First 10 ticks at the boosted rate, last 10 ticks at the base rate.
    expect(copperAfter - copperBefore).toBeCloseTo(COPPER * (1 + BOOST) * 10 + COPPER * 10, 5);
    // Bronze is exhausted.
    expect(engine.getState().resources.bronze).toBeCloseTo(0, 5);
  });
});

describe('smith building cost scaling', () => {
  // The smiths front-load their boost onto a single worker, so a second copy
  // buys nothing but upkeep. Their per-copy cost escalates at a steeper
  // `scaleFactor` than the default every other building uses, to make a second forge a deliberate,
  // expensive choice rather than the default.
  it('the bronzesmith escalates at its own scaleFactor per copy, not the default', () => {
    expect.assertions(4);
    const type = getBuildingType('brazier');
    if (!type) {
      throw new Error('The bronzesmith is missing from the catalog.');
    }
    expect(type.scaleFactor).toBeGreaterThan(COST_SCALE_FACTOR);

    const researched = new Set<string>();
    const base = type.cost.bronze!;
    // First copy is base cost; later copies scale by the override, not the default.
    expect(getBuildingScaledCost(type, 1, researched).bronze)
      .toBe(Math.ceil(base * type.scaleFactor!));
    expect(getBuildingScaledCost(type, 2, researched).bronze)
      .toBe(Math.ceil(base * type.scaleFactor! ** 2));
    // A default factor would give a smaller third copy; assert they differ so
    // a future change that drops the override is caught.
    expect(getBuildingScaledCost(type, 2, researched).bronze)
      .toBeGreaterThan(Math.ceil(base * COST_SCALE_FACTOR ** 2));
  });

  it('the blacksmith escalates at its own scaleFactor per copy', () => {
    expect.assertions(3);
    const type = getBuildingType('blacksmith');
    if (!type) {
      throw new Error('The blacksmith is missing from the catalog.');
    }
    expect(type.scaleFactor).toBeGreaterThan(COST_SCALE_FACTOR);

    const researched = new Set<string>();
    const base = type.cost.iron!;
    expect(getBuildingScaledCost(type, 1, researched).iron)
      .toBe(Math.ceil(base * type.scaleFactor!));
    expect(getBuildingScaledCost(type, 2, researched).iron)
      .toBe(Math.ceil(base * type.scaleFactor! ** 2));
  });

  it('buildings without a scaleFactor override still use the default factor', () => {
    expect.assertions(2);
    const hut = getBuildingType('hut');
    if (!hut) {
      throw new Error('The hut is missing from the catalog.');
    }
    expect(hut.scaleFactor).toBeUndefined();

    const researched = new Set<string>();
    expect(getBuildingScaledCost(hut, 2, researched).wood)
      .toBe(Math.ceil(hut.cost.wood! * COST_SCALE_FACTOR ** 2));
  });
});
