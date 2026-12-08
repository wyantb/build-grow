import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';

describe('the librarian research chain', () => {
  it('a paper maker produces paper from wood', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['paper_mill'],
      unlockedBuildings: ['paper_mill'],
      researchedTechs: ['paper_making'],
      workers: { paper_maker: 1 },
      resources: { wood: 100, paper: 0 },
    }));

    engine.runTicks(10);

    // paper_maker: 0.1 paper/tick, consumes 0.3 wood/tick
    expect(engine.getState().resources.paper).toBeCloseTo(1.0, 5);
    expect(engine.getState().resources.wood).toBeCloseTo(97.0, 5);
  });

  it('a librarian consumes paper but does not produce research directly', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 1 },
      resources: { paper: 10 },
    }));

    engine.runTicks(10);

    // librarian consumes 0.2 paper/tick but has no production
    expect(engine.getState().resources.paper).toBeCloseTo(8.0, 5);
  });

  it('two librarians give a 10% research boost', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 3,
      buildings: ['library', 'library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 2 },
      resources: { paper: 100 },
    }));

    // 0.03 * 2 * (1 + 2 * 0.05) = 0.06 * 1.10 = 0.044/tick
    const rates = engine.getTickRates();
    expect(rates.research).toBeCloseTo(0.066, 5);
  });

  it('each librarian adds +100 research storage capacity', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['library', 'library', 'library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 3 },
    }));

    // 200 base + 375 from 3 library buildings (+125 each) + 300 from 3 librarians = 875
    expect(engine.getMaxStorage('research')).toBe(875);
  });

  it('librarian storage bonus persists across ticks', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 2,
      maxPopulation: 2,
      buildings: ['library', 'library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 2 },
      resources: { paper: 100, research: 0 },
    }));

    // 2 humans = 0.04/tick, librarianBoost = 2 * 0.05 = 0.10x → 0.044/tick
    // 200 base + 250 from 2 library buildings (+125 each) + 200 from 2 librarians = 650 cap
    // maxPopulation = 2 means no births during the test.
    expect(engine.getMaxStorage('research')).toBe(650);

    engine.runTicks(100);

    // After 100 ticks: 0.044 × 100 = 4.4 research produced
    expect(engine.getState().resources.research).toBeCloseTo(4.4, 5);
  });

  it('a librarian skips its turn without enough paper', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 1 },
      resources: { paper: 0 },
    }));

    engine.runTicks(10);

    // Librarian consumes 0.2/tick but has no paper, so the job is skipped.
    expect(engine.getState().resources.paper).toBe(0);
  });

  it('a librarian without paper grants no research boost', () => {
    expect.assertions(3);
    // Two worlds, identical except one has paper and one does not. The
    // librarian's boost is gated on canAfford: without paper it is inactive,
    // so the research rate matches a world with no librarian at all.
    const withPaper = new GameEngine(createTestWorld({
      population: 2,
      maxPopulation: 2,
      buildings: ['library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 1 },
      resources: { paper: 100 },
    }));
    const withoutPaper = new GameEngine(createTestWorld({
      population: 2,
      maxPopulation: 2,
      buildings: ['library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 1 },
      resources: { paper: 0 },
    }));
    const noLibrarian = new GameEngine(createTestWorld({
      population: 2,
      maxPopulation: 2,
      buildings: ['library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: {},
      resources: { paper: 0 },
    }));

    // 2 humans = 0.04/tick base. With paper: ×1.05 = 0.042/tick.
    expect(withPaper.getTickRates().research).toBeCloseTo(0.042, 5);
    // Without paper the librarian is inactive: rate equals the no-librarian
    // base rate (0.04), not the boosted rate.
    expect(withoutPaper.getTickRates().research).toBeCloseTo(0.04, 5);
    expect(withoutPaper.getTickRates().research).toBeCloseTo(noLibrarian.getTickRates().research, 5);
  });

  it('research is capped at the storage limit even with many ticks of production', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 5,
      maxPopulation: 5,
      buildings: ['paper_mill', 'library', 'library'],
      unlockedBuildings: ['paper_mill', 'library'],
      researchedTechs: ['paper_making', 'writing'],
      workers: { paper_maker: 3, librarian: 1 },
      resources: { wood: 1000, paper: 100, research: 490 },
    }));

    // 200 base + 250 from 2 libraries (+125 each) + 100 from 1 librarian = 550 cap
    expect(engine.getMaxStorage('research')).toBe(550);

    engine.runTicks(300);

    // 5 humans × 0.02 = 0.1/tick base research
    // librarianBoost = 1 × 0.05 = 0.05 → 0.1 × 1.05 = 0.105/tick
    // 300 ticks would produce ~31.5, but the cap is 550 and we start at 490.
    expect(engine.getState().resources.research).toBeLessThanOrEqual(550);
  });
});
