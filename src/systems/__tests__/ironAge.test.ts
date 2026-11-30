import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';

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
  it('an iron miner produces iron ore', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['iron_mine'],
      unlockedBuildings: ['iron_mine'],
      researchedTechs: ['iron_mining'],
      workers: { iron_miner: 1 },
    }));

    const rates = engine.getTickRates();
    // 0.20 iron_ore/tick at neutral stats.
    expect(rates.iron_ore).toBeCloseTo(0.20, 5);
  });

  it('an iron smelter consumes iron ore to produce iron', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['iron_smelter'],
      unlockedBuildings: ['iron_smelter'],
      researchedTechs: ['iron_smelting'],
      workers: { iron_caster: 1 },
      resources: { iron_ore: 100 },
    }));

    const rates = engine.getTickRates();
    // 0.25 iron/tick out, 0.3 iron_ore/tick in.
    expect(rates.iron).toBeCloseTo(0.25, 5);
    expect(rates.iron_ore).toBeCloseTo(-0.3, 5);
  });

  it('a smelter with no iron ore produces nothing', () => {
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

  it('iron ore and iron are not tradable before their techs', () => {
    // The cap is 0 until the tech is researched, so the resource is
    // effectively locked. The engine still lists the job's rate as 0
    // when the building is absent.
    const engine = new GameEngine(createTestWorld({
      researchedTechs: [],
    }));

    expect(engine.getMaxStorage('iron_ore')).toBe(0);
    expect(engine.getMaxStorage('iron')).toBe(0);
  });

  it('iron ore and iron storage unlock with their techs', () => {
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['iron_mining', 'iron_smelting'],
    }));

    expect(engine.getMaxStorage('iron_ore')).toBe(400);
    expect(engine.getMaxStorage('iron')).toBe(150);
  });
});

describe('the blacksmith tool boost', () => {
  it('a staffed blacksmith boosts a tool job by 10% per worker', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'copper_mine'],
      unlockedBuildings: ['blacksmith', 'copper_mine'],
      researchedTechs: ['iron_tools', 'mining', 'bronze_pick'],
      workers: { copper_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const rates = engine.getTickRates();
    // Base 0.25 copper, +10% from one blacksmith → 0.275. The blacksmith
    // is the only granter here (no bronzesmith), so this matches the
    // single-granter case the bronze tests assert.
    expect(rates.copper).toBeCloseTo(0.275, 5);
  });

  it('a blacksmith with no iron grants no boost', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'copper_mine'],
      unlockedBuildings: ['blacksmith', 'copper_mine'],
      researchedTechs: ['iron_tools', 'mining', 'bronze_pick'],
      workers: { copper_miner: 1, blacksmith: 1 },
      resources: { iron: 0 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(0.25, 5);
  });

  it('a blacksmith grants no boost without iron_tools', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'copper_mine'],
      unlockedBuildings: ['blacksmith', 'copper_mine'],
      researchedTechs: ['mining', 'bronze_pick'],
      workers: { copper_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(0.25, 5);
  });

  it('iron tools compound multiplicatively with bronze tools', () => {
    // The core invariant of the iron tier: one bronzesmith (10%) and one
    // blacksmith (10%) multiply to 1.21×, not add to 1.20×. A copper
    // miner at base 0.25 therefore yields 0.25 × 1.21 = 0.3025.
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'blacksmith', 'copper_mine'],
      unlockedBuildings: ['brazier', 'blacksmith', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'iron_tools', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1, blacksmith: 1 },
      resources: { bronze: 100, iron: 100 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(0.25 * 1.21, 5);
  });

  it('two blacksmiths stack additively within the granter', () => {
    // Within one granter type, workers add: two blacksmiths → 1.20×.
    // Combined with one bronzesmith (1.10×) → 1.10 × 1.20 = 1.32×.
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'blacksmith', 'blacksmith', 'copper_mine'],
      unlockedBuildings: ['brazier', 'blacksmith', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'iron_tools', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1, blacksmith: 2 },
      resources: { bronze: 100, iron: 100 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(0.25 * 1.10 * 1.20, 5);
  });

  it('a blacksmith also boosts the iron miner', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'iron_mine'],
      unlockedBuildings: ['blacksmith', 'iron_mine'],
      researchedTechs: ['iron_tools', 'iron_mining'],
      workers: { iron_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const rates = engine.getTickRates();
    // 0.20 base × 1.10 = 0.22
    expect(rates.iron_ore).toBeCloseTo(0.22, 5);
  });
});

describe('the academia and philosopher chain', () => {
  it('a philosopher produces research directly', () => {
    // The philosopher's direct research is its marginal contribution
    // over the population's natural research, so compare two worlds
    // that differ only in whether a philosopher is staffed.
    const base = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
      resources: { paper: 100, clay: 100 },
    }));
    const withPhilosopher = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
      workers: { philosopher: 1 },
      resources: { paper: 100, clay: 100 },
    }));

    const marginal = withPhilosopher.getTickRates().research - base.getTickRates().research;
    // 0.6 research/tick from the philosopher alone.
    expect(marginal).toBeCloseTo(0.6, 5);
    // Consumes 0.08 paper and 0.15 clay per tick.
    expect(withPhilosopher.getTickRates().paper).toBeCloseTo(-0.08, 5);
    expect(withPhilosopher.getTickRates().clay).toBeCloseTo(-0.15, 5);
  });

  it('a philosopher with no paper or clay produces nothing', () => {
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

  it('the academia building adds research storage', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
    }));

    // City center base 200 + academia 250 = 450.
    expect(engine.getMaxStorage('research')).toBe(450);
  });

  it('each philosopher adds 250 research storage', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
      workers: { philosopher: 2 },
      resources: { paper: 100, clay: 100 },
    }));

    // 200 base + 250 academia + 2 × 250 philosopher = 950.
    expect(engine.getMaxStorage('research')).toBe(950);
  });

  it('philosopher research storage stacks with librarian research storage', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['academia', 'library'],
      unlockedBuildings: ['academia', 'library'],
      researchedTechs: ['philosophy', 'writing'],
      workers: { philosopher: 1, librarian: 1 },
      resources: { paper: 100, clay: 100 },
    }));

    // 200 base + 100 library building + 100 librarian worker
    // + 250 academia + 250 philosopher = 900.
    expect(engine.getMaxStorage('research')).toBe(900);
  });
});
