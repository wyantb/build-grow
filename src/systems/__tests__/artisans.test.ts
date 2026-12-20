import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import type { ResourceEnum } from '../../data/resources.js';

describe('the artisan', () => {
  const job = JOBS['artisan']!;

  it('turns its inputs into curios each tick', () => {
    expect.assertions(1 + Object.keys(job.consumption).length);
    const engine = new GameEngine(createTestWorld({
      buildings: ['artisan_workshop'],
      unlockedBuildings: ['artisan_workshop'],
      researchedTechs: ['artisans', 'drama', 'glassblowing', 'zinc_supply'],
      workers: { artisan: 1 },
      resources: { wood: 100, brass: 100, glass: 100, plays: 100 },
    }));
    const before = { ...engine.getState().resources };
    engine.runTicks(1);
    const after = engine.getState().resources;

    expect(after.curios).toBeCloseTo(job.production.curios!);
    for (const [key, amount] of Object.entries(job.consumption)) {
      const k = key as ResourceEnum;
      expect(before[k] - after[k]).toBeCloseTo(amount, 5);
    }
  });
});
