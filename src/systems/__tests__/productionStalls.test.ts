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
    // Stone is short for the ceramist (input), clay is not made (output).
    expect(stalls.map((s) => s.resource).sort()).toEqual(['clay', 'stone']);

    const clay = stalls.find((s) => s.resource === 'clay')!;
    expect(clay.kind).toBe('output');
    expect(clay.jobs).toEqual(['Ceramist']);
    // 5 ticks at 5 ticks/second = 1 second of waiting.
    expect(clay.seconds).toBeCloseTo(1, 5);

    const stone = stalls.find((s) => s.resource === 'stone')!;
    expect(stone.kind).toBe('input');
    expect(stone.jobs).toEqual(['Ceramist']);
  });

  it('the stall clears once the inputs arrive', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      resources: { stone: 0 },
    }));

    engine.runTicks(10);
    // Stone (input) and clay (output) are both stalled.
    expect(engine.getProductionStalls().map((s) => s.resource).sort()).toEqual(['clay', 'stone']);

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
    // Both stalls track the same elapsed time.
    const stone = engine.getProductionStalls().find((s) => s.resource === 'stone')!;
    expect(stone.seconds).toBeCloseTo(10, 5);

    // A world replacement forgets the old world's waiting.
    engine.loadState(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      resources: { stone: 0 },
    }));

    expect(engine.getProductionStalls()).toHaveLength(0);
  });

  it('a resource another producer still makes is not output-stalled', () => {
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
    // Copper is produced by the miner, so it is never stalled.
    expect(copper).toBeUndefined();
  });

  it('a pure consumer without inputs flags the input as an input stall', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 2 },
      // No paper: the librarian waits, but produces nothing.
    }));

    engine.runTicks(10);

    // The librarian produces nothing, so no output stall. But paper is
    // short for it, so paper is flagged as an input stall.
    const stalls = engine.getProductionStalls();
    expect(stalls.map((s) => s.resource)).toEqual(['paper']);
    expect(stalls[0]!.kind).toBe('input');
    expect(stalls[0]!.jobs).toEqual(['Librarian']);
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
    // Wood is short for the paper maker (input); paper is not made (output).
    // Research is produced by the population, so it is never stalled.
    expect(stalls.map((s) => s.resource).sort()).toEqual(['paper', 'wood']);
    expect(stalls.find((s) => s.resource === 'research')).toBeUndefined();
  });

  it('the warning threshold is five seconds', () => {
    expect(STALL_WARNING_SECONDS).toBe(5);
  });

  it('flags a consumed resource as an input stall when a consumer is starved', () => {
    // A bronze caster with no copper supply: copper is chronically short.
    const engine = new GameEngine(createTestWorld({
      buildings: ['copper_kiln'],
      unlockedBuildings: ['copper_kiln'],
      researchedTechs: ['mining', 'bronze_alloy'],
      workers: { bronze_caster: 1 },
      resources: { copper: 0, tin: 100 },
    }));

    engine.runTicks(30);

    const copper = engine.getProductionStalls().find((s) => s.resource === 'copper');
    expect(copper).toBeDefined();
    expect(copper!.kind).toBe('input');
    expect(copper!.jobs).toEqual(['Bronze Caster']);
    expect(copper!.seconds).toBeGreaterThanOrEqual(5);
  });

  it('an input stall takes priority over an output stall on the same resource', () => {
    // The bronze caster consumes copper and produces bronze. With no
    // copper supply, copper is an input stall; bronze is an output stall.
    // A resource is only ever one kind at a time, and copper (produced by
    // nothing here) is flagged by the input shortage.
    const engine = new GameEngine(createTestWorld({
      buildings: ['copper_kiln'],
      unlockedBuildings: ['copper_kiln'],
      researchedTechs: ['mining', 'bronze_alloy'],
      workers: { bronze_caster: 1 },
      resources: { copper: 0, tin: 100 },
    }));

    engine.runTicks(30);

    const stalls = engine.getProductionStalls();
    const copper = stalls.find((s) => s.resource === 'copper')!;
    expect(copper.kind).toBe('input');
  });
});
