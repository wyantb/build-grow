import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { SPECIES } from '../../data/species.js';
import { getBuyPrice, getSellPrice, getUnitsPerTrade } from '../../data/market.js';
import { TICKS_PER_SECOND } from '../ticks.js';

// The bronzesmith burns bronze per its catalog consumption (0.5/tick); the
// engine rate is that × 5 ticks/sec.
const TENDER_CONSUMPTION = JOBS['brazier_tender']?.consumption.bronze ?? 0;
const BRAZIER_BRONZE_PER_SECOND = TENDER_CONSUMPTION * 5;

const sum = (entries: Array<{ value: number }>): number =>
  entries.reduce((acc, e) => acc + e.value, 0);

describe('getResourceBreakdown', () => {
  it('lists a single job as the producer of wood', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({
      buildings: ['lumberjack'],
      unlockedBuildings: ['lumberjack'],
      workers: { lumberjack: 1 },
    }));

    const breakdown = engine.getResourceBreakdown('wood');

    expect(breakdown.producers).toHaveLength(1);
    expect(breakdown.producers[0]!.label).toBe(JOBS['lumberjack']!.name);
    // Base rate 1.0/tick × 5 ticks/sec = 5/s, neutral stats.
    expect(breakdown.producers[0]!.value).toBeCloseTo(5, 5);
    expect(breakdown.consumers).toHaveLength(0);
    expect(breakdown.multipliers).toHaveLength(0);
  });

  it('breaks down bronze into caster production and tender consumption', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['copper_mine', 'tin_mine', 'copper_kiln', 'brazier'],
      unlockedBuildings: ['copper_mine', 'tin_mine', 'copper_kiln', 'brazier'],
      researchedTechs: ['mining', 'bronze_alloy', 'bronze_axe'],
      workers: { copper_miner: 1, tin_miner: 1, bronze_caster: 1, brazier_tender: 1 },
      resources: { copper: 50, tin: 50, bronze: 50 },
    }));

    const breakdown = engine.getResourceBreakdown('bronze');

    // Caster produces bronze; the tender burns it.
    expect(breakdown.producers.some((e) => e.label === JOBS['bronze_caster']!.name)).toBe(true);
    const tender = breakdown.consumers.find((e) => e.label === JOBS['brazier_tender']!.name);
    expect(tender).toBeDefined();
    expect(tender!.value).toBeCloseTo(BRAZIER_BRONZE_PER_SECOND, 5);
  });

  it('lists each species as a food consumer', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 5,
      workers: { lumberjack: 1 },
      buildings: ['lumberjack'],
      unlockedBuildings: ['lumberjack'],
    }));

    const breakdown = engine.getResourceBreakdown('food');

    // The default world holds humans; one lumberjack (1) plus the remaining
    // unassigned population (4) all eat as humans.
    const human = SPECIES.find((s) => s.id === 'human')!;
    const humanEntry = breakdown.consumers.find((e) => e.label.startsWith(human.name));
    expect(humanEntry).toBeDefined();
    expect(humanEntry!.value).toBeCloseTo(human.foodConsumption * 5 * 5, 5);
  });

  it('aggregates research base, chief bonus, and librarian multiplier', () => {
    expect.assertions(7);
    const engine = new GameEngine(createTestWorld({
      population: 5,
      buildings: ['estate', 'library'],
      unlockedBuildings: ['estate', 'library'],
      workers: { chief: 1, librarian: 1 },
      // The librarian's boost is gated on paper: without it the job is
      // inactive and grants no multiplier. Provide paper so it fires.
      resources: { paper: 100 },
    }));

    const breakdown = engine.getResourceBreakdown('research');

    // Every producer is positive and the librarian shows as a multiplier.
    const human = SPECIES.find((s) => s.id === 'human')!;
    const base = breakdown.producers.find((e) => e.label.includes('base research'));
    expect(base).toBeDefined();
    expect(base!.value).toBeCloseTo(human.baseResearch * 5 * 5, 5);

    const chief = breakdown.producers.find((e) => e.label.startsWith('Chief'));
    expect(chief).toBeDefined();
    expect(chief!.value).toBeGreaterThan(0);

    expect(breakdown.multipliers).toHaveLength(1);
    expect(breakdown.multipliers[0]!.label).toContain('Librarian');
    // 1 librarian → ×1.05
    expect(breakdown.multipliers[0]!.value).toBeCloseTo(1.05, 5);
  });

  it('the breakdown sums to the resource rate for wood', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['lumberjack'],
      unlockedBuildings: ['lumberjack'],
      workers: { lumberjack: 2 },
    }));

    const breakdown = engine.getResourceBreakdown('wood');
    const rate = engine.getResourceRates().wood;

    // No consumers, no multipliers for wood, so producers alone match.
    expect(sum(breakdown.producers) - sum(breakdown.consumers)).toBeCloseTo(rate, 5);
  });

  it('the breakdown sums to the resource rate for food', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 5,
      buildings: ['farm'],
      unlockedBuildings: ['farm'],
      workers: { farmer: 1 },
    }));

    const breakdown = engine.getResourceBreakdown('food');
    const rate = engine.getResourceRates().food;

    expect(sum(breakdown.producers) - sum(breakdown.consumers)).toBeCloseTo(rate, 5);
  });

  it('the breakdown (producers × multipliers) matches the research rate', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 5,
      buildings: ['estate', 'library'],
      unlockedBuildings: ['estate', 'library'],
      workers: { chief: 1, librarian: 2 },
    }));

    const breakdown = engine.getResourceBreakdown('research');
    const rate = engine.getResourceRates().research;

    let combined = sum(breakdown.producers) - sum(breakdown.consumers);
    for (const m of breakdown.multipliers) {
      combined *= m.value;
    }

    expect(combined).toBeCloseTo(rate, 5);
  });

  it('the breakdown matches the research rate with a philosopher present', () => {
    expect.assertions(2);
    // The chief must not amplify the philosopher's direct output, and the
    // librarian multiplies the whole research yield (natural + chief +
    // philosopher). The breakdown's (producers × multipliers) must still
    // equal the rate, so the tooltip and the resources panel agree even when
    // a direct research producer is staffed alongside the chief.
    const engine = new GameEngine(createTestWorld({
      population: 5,
      buildings: ['farm', 'estate', 'library', 'academia'],
      unlockedBuildings: ['farm', 'estate', 'library', 'academia'],
      workers: { farmer: 2, chief: 1, librarian: 1, philosopher: 1 },
      resources: { paper: 100, clay: 100 },
    }));

    const breakdown = engine.getResourceBreakdown('research');
    const rate = engine.getResourceRates().research;

    // The philosopher is listed as a producer.
    expect(breakdown.producers.some((e) => e.label.startsWith('Philosopher'))).toBe(true);

    let combined = sum(breakdown.producers) - sum(breakdown.consumers);
    for (const m of breakdown.multipliers) {
      combined *= m.value;
    }

    expect(combined).toBeCloseTo(rate, 5);
  });

  it('gold has no breakdown', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['market'],
      unlockedBuildings: ['market'],
      workers: { merchant: 1 },
      resources: { gold: 100, wood: 50 },
      marketBuys: { wood: 1 },
    }));

    const breakdown = engine.getResourceBreakdown('gold');

    expect(breakdown.producers).toHaveLength(0);
    expect(breakdown.consumers).toHaveLength(0);
    expect(breakdown.multipliers).toHaveLength(0);
  });

  it('a job that cannot afford its consumption contributes nothing', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['copper_mine', 'copper_kiln'],
      unlockedBuildings: ['copper_mine', 'copper_kiln'],
      researchedTechs: ['mining', 'bronze_alloy'],
      workers: { bronze_caster: 1 },
      // No copper or tin available, so the caster cannot afford consumption.
      resources: { copper: 0, tin: 0 },
    }));

    const bronze = engine.getResourceBreakdown('bronze');
    const copper = engine.getResourceBreakdown('copper');
    const tin = engine.getResourceBreakdown('tin');

    // The caster is skipped entirely: it neither produces bronze nor
    // consumes copper/tin this tick.
    expect(bronze.producers).toHaveLength(0);
    expect(copper.consumers).toHaveLength(0);
    expect(tin.consumers).toHaveLength(0);
  });
});

describe('market orders in the breakdown', () => {
  const engine = () => new GameEngine(createTestWorld({
    population: 3,
    buildings: ['market', 'market'],
    friendlyVillages: 1,
    workers: { merchant: 2 },
    resources: { wood: 100, gold: 100 },
    marketSells: { wood: 1 },
    marketBuys: { stone: 1 },
  }));
  const wood = getUnitsPerTrade('wood') * TICKS_PER_SECOND;
  const stone = getUnitsPerTrade('stone') * TICKS_PER_SECOND;

  it('lists a sale as consumption and a purchase as production', () => {
    expect.assertions(2);
    const world = engine();

    expect(sum(world.getResourceBreakdown('wood').consumers)).toBeCloseTo(wood, 5);
    expect(sum(world.getResourceBreakdown('stone').producers)).toBeCloseTo(stone, 5);
  });

  it('splits gold into sales and purchases that add up to its rate', () => {
    expect.assertions(3);
    const world = engine();
    const { producers, consumers } = world.getResourceBreakdown('gold');

    expect(sum(producers)).toBeCloseTo(wood * getSellPrice('wood'), 5);
    expect(sum(consumers)).toBeCloseTo(stone * getBuyPrice('stone'), 5);
    expect(sum(producers) - sum(consumers)).toBeCloseTo(world.getResourceRates().gold, 5);
  });
});
