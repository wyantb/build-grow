import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { BUILDING_TYPES } from '../../data/buildings.js';
import { getMonumentType } from '../../data/monuments.js';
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

  it('the coal mine is gated by the coal_mining tech', () => {
    expect.assertions(1);
    const mine = BUILDING_TYPES.find((b) => b.id === 'coal_mine')!;

    expect(mine.requiresTechs).toEqual(['coal_mining']);
  });

  it('the Temple of the Grand Forge stores coal', () => {
    expect.assertions(1);
    const forge = getMonumentType('temple_of_the_grand_forge')!;

    expect(forge.storageBonus?.coal).toBeGreaterThan(0);
  });
});
