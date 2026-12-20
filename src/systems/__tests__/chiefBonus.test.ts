import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { SPECIES, DEFAULT_SPECIES_ID } from '../../data/species.js';

const NATURAL = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!.baseResearch;
const PHILOSOPHER_RESEARCH = JOBS['philosopher']!.production.research!;

describe('chief research', () => {
  it('one chief doubles total natural research', () => {
    expect.assertions(3);
    const totalPop = 5;

    // Baseline: all 5 are farmers, no chief
    const baseline = new GameEngine(createTestWorld({
      population: totalPop,
      buildings: ['farm'],
      workers: { farmer: totalPop },
    }));

    const baselineRates = baseline.getTickRates();
    expect(baselineRates.research).toBeCloseTo(5 * NATURAL, 4);

    // With chief: 4 farmers + 1 chief (neutral stats, factor = 1)
    const withChief = new GameEngine(createTestWorld({
      population: totalPop,
      buildings: ['farm', 'estate'],
      workers: { farmer: 4, chief: 1 },
    }));

    const chiefRates = withChief.getTickRates();
    // Chief bonus equals the natural research at neutral stats: double the total.
    expect(chiefRates.research).toBeCloseTo(2 * 5 * NATURAL, 4);

    // Verify tick() applies the same bonus
    baseline.runTicks(1);
    withChief.runTicks(1);

    const baselineAfter = baseline.getState().resources.research;
    const chiefAfter = withChief.getState().resources.research;

    expect(chiefAfter).toBeCloseTo(baselineAfter * 2, 4);
  });

  it('chief research scales with wisdom (primary) and charisma (secondary)', () => {
    expect.assertions(1);
    const totalPop = 5;

    // 4 farmers + 1 chief with high stats
    const withStatChief = new GameEngine(createTestWorld({
      population: totalPop,
      buildings: ['farm', 'estate'],
      workers: { farmer: 4, chief: 1 },
      species: { human: { wisdom: 150, charisma: 120 } },
    }));

    const rates = withStatChief.getTickRates();
    // Chief factor: wisdom 150/100=1.5 (full) * charisma 120/100=1.2 (half weight => 1+(0.2)*0.5=1.1)
    // Chief bonus: natural * chief factor. Total: natural + chief bonus.
    expect(rates.research).toBeCloseTo(5 * NATURAL * (1 + 1.5 * 1.1), 4);
  });

  it('does not amplify the philosopher direct research output', () => {
    expect.assertions(2);
    // The chief adds research equal to the natural population research only.
    // A philosopher's direct production must not feed the chief's
    // bonus, so the rate is natural + chief(natural) + philosopher, with no
    // extra chief-on-philosopher term.
    const totalPop = 3;

    const withChief = new GameEngine(createTestWorld({
      population: totalPop,
      buildings: ['farm', 'estate', 'academia'],
      unlockedBuildings: ['farm', 'estate', 'academia'],
      workers: { farmer: 1, chief: 1, philosopher: 1 },
      resources: { paper: 100, clay: 100 },
    }));

    const rates = withChief.getTickRates();
    // Natural + chief (neutral stats, equal to natural) + philosopher. If the
    // chief wrongly amplified the philosopher, the total would be higher.
    const expected = 2 * 3 * NATURAL + PHILOSOPHER_RESEARCH;
    expect(rates.research).toBeCloseTo(expected, 4);

    // Verify the tick applies the same.
    withChief.runTicks(1);
    expect(withChief.getState().resources.research).toBeCloseTo(expected, 4);
  });
});
