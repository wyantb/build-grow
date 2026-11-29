import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { STALL_WARNING_SECONDS } from '../gameEngine.js';

describe('production stalls', () => {
  it('a producer that cannot afford its inputs stalls its output resource', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      // The starting provisions include stone, so it is zeroed out.
      resources: { stone: 0 },
    }));

    engine.runTicks(5);

    const stalls = engine.getProductionStalls();
    expect(stalls).toHaveLength(1);
    expect(stalls[0]!.resource).toBe('clay');
    expect(stalls[0]!.jobs).toEqual(['Ceramist']);
    // 5 ticks at 5 ticks/second = 1 second of waiting.
    expect(stalls[0]!.seconds).toBeCloseTo(1, 5);
  });

  it('the stall clears once the inputs arrive', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      resources: { stone: 0 },
    }));

    engine.runTicks(10);
    expect(engine.getProductionStalls()).toHaveLength(1);

    // Deliver stone: the ceramist goes back to work.
    engine.getState().resources.stone = 100;
    engine.runTicks(1);

    expect(engine.getProductionStalls()).toHaveLength(0);
  });

  it('the stall outlives ticks but not loads', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      resources: { stone: 0 },
    }));

    engine.runTicks(50);
    expect(engine.getProductionStalls()[0]!.seconds).toBeCloseTo(10, 5);

    // A world replacement forgets the old world's waiting.
    engine.loadState(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      resources: { stone: 0 },
    }));

    expect(engine.getProductionStalls()).toHaveLength(0);
  });

  it('a resource another producer still makes is not stalled', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio', 'copper_mine'],
      unlockedBuildings: ['pottery_studio', 'copper_mine'],
      workers: { ceramist: 1, copper_miner: 1 },
      // Stone for the miner but not the ceramist (0.6 needed).
      resources: { stone: 0.4 },
    }));

    engine.runTicks(1);

    const clay = engine.getProductionStalls().find((s) => s.resource === 'clay');
    const copper = engine.getProductionStalls().find((s) => s.resource === 'copper');
    expect(clay).toBeDefined();
    expect(copper).toBeUndefined();
  });

  it('a pure consumer without inputs stalls no resource', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 2 },
      // No paper: the librarian waits, but produces nothing.
    }));

    engine.runTicks(10);

    expect(engine.getProductionStalls()).toHaveLength(0);
  });

  it('an unstaffed job stalls nothing', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 0 },
    }));

    engine.runTicks(10);

    expect(engine.getProductionStalls()).toHaveLength(0);
  });

  it('natural research keeps the research resource out of the stalls', () => {
    const engine = new GameEngine(createTestWorld({
      population: 5,
      buildings: ['paper_mill'],
      unlockedBuildings: ['paper_mill'],
      researchedTechs: ['writing'],
      workers: { paper_maker: 1 },
      // The starting provisions include wood, so it is zeroed out.
      resources: { wood: 0 },
    }));

    engine.runTicks(10);

    const stalls = engine.getProductionStalls();
    expect(stalls.map((s) => s.resource)).toEqual(['paper']);
  });

  it('the warning threshold is five seconds', () => {
    expect(STALL_WARNING_SECONDS).toBe(5);
  });
});
