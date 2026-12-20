import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';

const COPPER = JOBS['copper_miner']!.production.copper!;
const boostOf = (jobId: string): number => JOBS[jobId]!.boosts!.perWorker!;

/**
 * The Iron Age tier: iron mining → iron smelting → iron tools, plus the
 * blacksmith whose tool boost multiplies (rather than adds) with the
 * bronzesmith's, and the Academia/Philosopher research chain.
 *
 * Rates here are asserted against the job table's numbers, the same way
 * the bronze-chain tests do it. See game_design/technologies.md for the
 * tech tree and jobs.md for the production rates.
 */
describe('the iron mining chain', () => {

  it('a smelter with no iron ore produces nothing', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['iron_smelter'],
      unlockedBuildings: ['iron_smelter'],
      researchedTechs: ['iron_smelting'],
      workers: { iron_caster: 1 },
      resources: { iron_ore: 0 },
    }));

    const rates = engine.getTickRates();
    expect(rates.iron).toBe(0);
  });
});

describe('the blacksmith tool boost', () => {
  it('a staffed blacksmith boosts a tool job by its per-worker boost', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'copper_mine'],
      unlockedBuildings: ['blacksmith', 'copper_mine'],
      researchedTechs: ['iron_pick', 'mining', 'bronze_pick'],
      workers: { copper_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const rates = engine.getTickRates();
    // The blacksmith is the only granter here (no bronzesmith), so this
    // matches the single-granter case the bronze tests assert.
    expect(rates.copper).toBeCloseTo(COPPER * (1 + boostOf('blacksmith')), 5);
  });

  it('a blacksmith with no iron grants no boost', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'copper_mine'],
      unlockedBuildings: ['blacksmith', 'copper_mine'],
      researchedTechs: ['iron_pick', 'mining', 'bronze_pick'],
      workers: { copper_miner: 1, blacksmith: 1 },
      resources: { iron: 0 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(COPPER, 5);
  });

  it('a blacksmith grants no boost without the matching iron tool tech', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'copper_mine'],
      unlockedBuildings: ['blacksmith', 'copper_mine'],
      researchedTechs: ['mining', 'bronze_pick'],
      workers: { copper_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(COPPER, 5);
  });

  it('iron tools compound multiplicatively with bronze tools', () => {
    expect.assertions(1);
    // The core invariant of the iron tier: one bronzesmith and one
    // blacksmith multiply, not add.
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'blacksmith', 'copper_mine'],
      unlockedBuildings: ['brazier', 'blacksmith', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'iron_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1, blacksmith: 1 },
      resources: { bronze: 100, iron: 100 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(
      COPPER * (1 + boostOf('brazier_tender')) * (1 + boostOf('blacksmith')), 5);
  });

  it('two blacksmiths stack additively within the granter', () => {
    expect.assertions(1);
    // Within one granter type, workers add; across granters they multiply.
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'blacksmith', 'blacksmith', 'copper_mine'],
      unlockedBuildings: ['brazier', 'blacksmith', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'iron_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1, blacksmith: 2 },
      resources: { bronze: 100, iron: 100 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(
      COPPER * (1 + boostOf('brazier_tender')) * (1 + 2 * boostOf('blacksmith')), 5);
  });
});

describe('the explorer gate', () => {
  it('a blacksmith with iron_machete opens the explorer gate', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'explorers_guild'],
      unlockedBuildings: ['blacksmith', 'explorers_guild'],
      researchedTechs: ['iron_machete', 'iron_smelting', 'exploration', 'bronze_machete'],
      workers: { explorer: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    // A blacksmith with iron_machete and iron to spend holds the gate.
    expect(engine.isExplorerGateOpen()).toBe(true);
  });

  it('a blacksmith without iron_machete does not open the gate', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'explorers_guild'],
      unlockedBuildings: ['blacksmith', 'explorers_guild'],
      researchedTechs: ['iron_smelting', 'exploration', 'bronze_machete'],
      workers: { explorer: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    // No bronzesmith is staffed and the blacksmith lacks iron_machete, so
    // the gate stays closed.
    expect(engine.isExplorerGateOpen()).toBe(false);
  });

  it('a starved blacksmith does not open the gate', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'explorers_guild'],
      unlockedBuildings: ['blacksmith', 'explorers_guild'],
      researchedTechs: ['iron_machete', 'iron_smelting', 'exploration', 'bronze_machete'],
      workers: { explorer: 1, blacksmith: 1 },
      resources: { iron: 0 },
    }));

    // The blacksmith cannot afford its iron, so it is cold and the gate
    // stays closed even though iron_machete is researched.
    expect(engine.isExplorerGateOpen()).toBe(false);
  });
});

describe('the academia and philosopher chain', () => {

  it('a philosopher with no paper or clay produces nothing', () => {
    expect.assertions(1);
    const base = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
      resources: { paper: 0, clay: 0 },
    }));
    const withPhilosopher = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
      workers: { philosopher: 1 },
      resources: { paper: 0, clay: 0 },
    }));

    // No consumables means the philosopher cannot work, so its marginal
    // research contribution is zero.
    expect(withPhilosopher.getTickRates().research - base.getTickRates().research).toBe(0);
  });
});
