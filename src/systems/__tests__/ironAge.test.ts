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
    expect.assertions(1);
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
    expect.assertions(2);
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

  it('iron ore and iron are not tradable before their techs', () => {
    expect.assertions(2);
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
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['iron_mining', 'iron_smelting'],
    }));

    expect(engine.getMaxStorage('iron_ore')).toBe(400);
    expect(engine.getMaxStorage('iron')).toBe(150);
  });
});

describe('the blacksmith tool boost', () => {
  it('a staffed blacksmith boosts a tool job by 35% per worker', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'copper_mine'],
      unlockedBuildings: ['blacksmith', 'copper_mine'],
      researchedTechs: ['iron_pick', 'mining', 'bronze_pick'],
      workers: { copper_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const rates = engine.getTickRates();
    // Base 0.25 copper, +35% from one blacksmith → 0.3375. The blacksmith
    // is the only granter here (no bronzesmith), so this matches the
    // single-granter case the bronze tests assert.
    expect(rates.copper).toBeCloseTo(0.25 * 1.35, 5);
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
    expect(rates.copper).toBeCloseTo(0.25, 5);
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
    expect(rates.copper).toBeCloseTo(0.25, 5);
  });

  it('iron tools compound multiplicatively with bronze tools', () => {
    expect.assertions(1);
    // The core invariant of the iron tier: one bronzesmith (25%) and one
    // blacksmith (35%) multiply, not add. A copper miner at base 0.25
    // therefore yields 0.25 × 1.25 × 1.35 = 0.421875.
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'blacksmith', 'copper_mine'],
      unlockedBuildings: ['brazier', 'blacksmith', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'iron_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1, blacksmith: 1 },
      resources: { bronze: 100, iron: 100 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(0.25 * 1.25 * 1.35, 5);
  });

  it('two blacksmiths stack additively within the granter', () => {
    expect.assertions(1);
    // Within one granter type, workers add: two blacksmiths → 1.70×.
    // Combined with one bronzesmith (1.25×) → 1.25 × 1.70 = 2.125×.
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier', 'blacksmith', 'blacksmith', 'copper_mine'],
      unlockedBuildings: ['brazier', 'blacksmith', 'copper_mine'],
      researchedTechs: ['bronze_pick', 'iron_pick', 'mining'],
      workers: { copper_miner: 1, brazier_tender: 1, blacksmith: 2 },
      resources: { bronze: 100, iron: 100 },
    }));

    const rates = engine.getTickRates();
    expect(rates.copper).toBeCloseTo(0.25 * 1.25 * 1.70, 5);
  });

  it('a blacksmith with iron_pick boosts the iron miner', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'iron_mine'],
      unlockedBuildings: ['blacksmith', 'iron_mine'],
      researchedTechs: ['iron_pick', 'iron_mining'],
      workers: { iron_miner: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const rates = engine.getTickRates();
    // 0.20 base × 1.35 = 0.27
    expect(rates.iron_ore).toBeCloseTo(0.20 * 1.35, 5);
  });

  it('iron_pick does not boost the bronzesmith-only jobs (farmer)', () => {
    expect.assertions(1);
    // iron_pick covers copper_miner, tin_miner, iron_miner — not farmer.
    // Farmer gets iron_hoe. A blacksmith with only iron_pick must not boost
    // a farmer, so the farmer's food rate is the same with or without one.
    const withSmith = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'farm'],
      unlockedBuildings: ['blacksmith', 'farm'],
      researchedTechs: ['iron_pick', 'iron_mining'],
      workers: { farmer: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));
    const withoutSmith = new GameEngine(createTestWorld({
      buildings: ['farm'],
      unlockedBuildings: ['farm'],
      researchedTechs: ['iron_pick', 'iron_mining'],
      workers: { farmer: 1 },
    }));
    expect(withSmith.getTickRates().food).toBeCloseTo(withoutSmith.getTickRates().food, 5);
  });

  it('iron_kiln boosts the ceramist', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'pottery_studio'],
      unlockedBuildings: ['blacksmith', 'pottery_studio'],
      researchedTechs: ['iron_kiln', 'clay_making'],
      workers: { ceramist: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const base = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      researchedTechs: ['clay_making'],
      workers: { ceramist: 1 },
    }));
    const boost = 1.35;
    expect(engine.getTickRates().clay).toBeCloseTo(base.getTickRates().clay * boost, 5);
  });

  it('iron_press boosts the paper maker', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith', 'paper_mill'],
      unlockedBuildings: ['blacksmith', 'paper_mill'],
      researchedTechs: ['iron_press', 'paper_making'],
      workers: { paper_maker: 1, blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const base = new GameEngine(createTestWorld({
      buildings: ['paper_mill'],
      unlockedBuildings: ['paper_mill'],
      researchedTechs: ['paper_making'],
      workers: { paper_maker: 1 },
    }));
    const boost = 1.35;
    expect(engine.getTickRates().paper).toBeCloseTo(base.getTickRates().paper * boost, 5);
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
  it('a philosopher produces research directly', () => {
    expect.assertions(3);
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
    // 1.35 research/tick from the philosopher alone.
    expect(marginal).toBeCloseTo(1.35, 5);
    // Consumes 0.08 paper and 0.15 clay per tick.
    expect(withPhilosopher.getTickRates().paper).toBeCloseTo(-0.08, 5);
    expect(withPhilosopher.getTickRates().clay).toBeCloseTo(-0.15, 5);
  });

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

  it('the academia building adds research storage', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
    }));

    // City center base 200 + academia 250 = 450.
    expect(engine.getMaxStorage('research')).toBe(450);
  });

  it('each philosopher adds 250 research storage', () => {
    expect.assertions(1);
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
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['academia', 'library'],
      unlockedBuildings: ['academia', 'library'],
      researchedTechs: ['philosophy', 'writing'],
      workers: { philosopher: 1, librarian: 1 },
      resources: { paper: 100, clay: 100 },
    }));

    // 200 base + 125 library building + 100 librarian worker
    // + 250 academia + 250 philosopher = 925.
    expect(engine.getMaxStorage('research')).toBe(925);
  });
});
