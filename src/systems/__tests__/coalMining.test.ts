import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { JOBS } from '../../data/jobs.js';
import { createTestWorld } from './testWorld.js';

/**
 * The coal chain: the coal_mining tech opens the coal mine, whose coal
 * miners dig coal into the mine's own storage.
 */
describe('the coal mining chain', () => {
  it('a coal miner produces coal', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['coal_mine'],
      unlockedBuildings: ['coal_mine'],
      researchedTechs: ['coal_mining'],
      workers: { coal_miner: 1 },
    }));

    // Neutral stats: the job table's rate.
    expect(engine.getTickRates().coal).toBeCloseTo(JOBS['coal_miner']!.production.coal!, 5);
  });
});
