import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import { createTestWorld } from './testWorld.js';
import { RESOURCES } from '../../data/resources.js';

/**
 * Discourse is the second output of the Academia: a philosopher produces
 * research as before, and now also records discourse — the raw material
 * the Scriptorium will bind into manuscripts. It is capped and tech-gated
 * behind philosophy, with a small city-center base storage. See
 * game_design/resources.md and game_design/jobs.md.
 */
describe('discourse', () => {
  it('is a capped, philosophy-gated manufactured resource', () => {
    expect.assertions(4);
    const r = RESOURCES.discourse;
    expect(r.capped).toBe(true);
    expect(r.category).toBe('manufactured');
    expect(r.unlocksTech).toBe('philosophy');
    expect(r.production).toBe('philosopher');
  });

  it('has no storage before philosophy is researched', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: [],
    }));

    expect(engine.getMaxStorage('discourse' as never)).toBe(0);
  });

  it('gains city-center base storage once philosophy is researched', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['writing', 'drama', 'philosophy'],
    }));

    expect(engine.getMaxStorage('discourse' as never))
      .toBe(createInitialState().cityCenter.storage.discourse);
  });

  it('is produced by a philosopher alongside research', () => {
    expect.assertions(2);
    // Compare two engines that differ only in whether a philosopher is
    // staffed, so the philosopher's marginal contribution is isolated
    // from the city center's base research income.
    const techs = ['writing', 'drama', 'philosophy', 'clay_making'];
    const withPhilosopher = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: techs,
      workers: { philosopher: 1 },
      resources: { paper: 100, clay: 100 },
    }));

    const withoutPhilosopher = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      researchedTechs: techs,
      workers: {},
      resources: { paper: 100, clay: 100 },
    }));

    const withRates = withPhilosopher.getTickRates();
    const withoutRates = withoutPhilosopher.getTickRates();

    // The philosopher adds research (already covered by ironAge tests) and
    // discourse is its new marginal output.
    expect(withRates.discourse - withoutRates.discourse).toBeCloseTo(0.2, 5);
    expect(withRates.research).toBeGreaterThan(withoutRates.research);
  });

  it('accumulates over ticks up to its cap', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['academia'],
      unlockedBuildings: ['academia'],
      // clay_making so clay has storage and is not clamped to zero.
      researchedTechs: ['writing', 'drama', 'philosophy', 'clay_making'],
      workers: { philosopher: 1 },
      resources: { paper: 100, clay: 100 },
    }));

    const before = engine.getState().resources.discourse;
    engine.runTicks(10);
    const after = engine.getState().resources.discourse;

    // 0.2/tick × 10 ticks = 2 discourse gained, well under the 100 cap.
    expect(after - before).toBeCloseTo(2, 5);
  });
});
