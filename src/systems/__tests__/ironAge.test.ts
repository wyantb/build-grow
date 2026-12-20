import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { BUILDING_TYPES } from '../../data/buildings.js';

const COPPER = JOBS['copper_miner']!.production.copper!;
const boostOf = (jobId: string): number => JOBS[jobId]!.boosts!.perWorker!;
const storageOf = (buildingId: string, resource: 'research'): number =>
  BUILDING_TYPES.find((b) => b.id === buildingId)!.storageBonus![resource]!;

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
    // The job's production at neutral stats.
    expect(rates.iron_ore).toBeCloseTo(JOBS['iron_miner']!.production.iron_ore!, 5);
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
    expect(rates.iron).toBeCloseTo(JOBS['iron_caster']!.production.iron!, 5);
    expect(rates.iron_ore).toBeCloseTo(-JOBS['iron_caster']!.consumption.iron_ore!, 5);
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

    expect(engine.getMaxStorage('iron_ore')).toBeGreaterThan(0);
    expect(engine.getMaxStorage('iron')).toBeGreaterThan(0);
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
    expect(rates.iron_ore).toBeCloseTo(
      JOBS['iron_miner']!.production.iron_ore! * (1 + boostOf('blacksmith')), 5);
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
    expect(marginal).toBeCloseTo(JOBS['philosopher']!.production.research!, 5);
    expect(withPhilosopher.getTickRates().paper).toBeCloseTo(-JOBS['philosopher']!.consumption.paper!, 5);
    expect(withPhilosopher.getTickRates().clay).toBeCloseTo(-JOBS['philosopher']!.consumption.clay!, 5);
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

    const bare = new GameEngine(createTestWorld({ researchedTechs: ['philosophy'] }));

    expect(engine.getMaxStorage('research') - bare.getMaxStorage('research'))
      .toBe(storageOf('academia', 'research'));
  });

  it('each philosopher adds the same research storage', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
      workers: { philosopher: 2 },
      resources: { paper: 100, clay: 100 },
    }));

    const one = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
      workers: { philosopher: 1 },
      resources: { paper: 100, clay: 100 },
    }));
    const none = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: ['philosophy'],
    }));
    const perPhilosopher = one.getMaxStorage('research') - none.getMaxStorage('research');

    expect(perPhilosopher).toBeGreaterThan(0);
    expect(engine.getMaxStorage('research') - none.getMaxStorage('research')).toBe(2 * perPhilosopher);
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

    const philosopherOnly = new GameEngine(createTestWorld({
      buildings: ['academia', 'library'],
      unlockedBuildings: ['academia', 'library'],
      researchedTechs: ['philosophy', 'writing'],
      workers: { philosopher: 1 },
      resources: { paper: 100, clay: 100 },
    }));
    const librarianOnly = new GameEngine(createTestWorld({
      buildings: ['academia', 'library'],
      unlockedBuildings: ['academia', 'library'],
      researchedTechs: ['philosophy', 'writing'],
      workers: { librarian: 1 },
      resources: { paper: 100, clay: 100 },
    }));
    const neither = new GameEngine(createTestWorld({
      buildings: ['academia', 'library'],
      unlockedBuildings: ['academia', 'library'],
      researchedTechs: ['philosophy', 'writing'],
    }));
    const gain = (e: GameEngine): number => e.getMaxStorage('research') - neither.getMaxStorage('research');

    expect(gain(engine)).toBe(gain(philosopherOnly) + gain(librarianOnly));
  });
});
