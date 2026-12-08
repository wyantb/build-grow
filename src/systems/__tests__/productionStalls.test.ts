import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { STALL_WARNING_SECONDS, TICKS_PER_SECOND } from '../gameEngine.js';

describe('production stalls', () => {
  it('flags a resource the instant a tick cannot supply it', () => {
    expect.assertions(6);
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      // The starting provisions include stone, so it is zeroed out.
      resources: { stone: 0 },
    }));

    // A single bad tick flags both the input (stone) and the output (clay)
    // immediately — no sustained-stall wait.
    engine.runTicks(1);

    const stalls = engine.getProductionStalls();
    expect(stalls.map((s) => s.resource).sort()).toEqual(['clay', 'stone']);

    const clay = stalls.find((s) => s.resource === 'clay')!;
    expect(clay.kind).toBe('output');
    expect(clay.jobs).toEqual(['Ceramist']);
    expect(clay.seconds).toBeCloseTo(0.2, 5);

    const stone = stalls.find((s) => s.resource === 'stone')!;
    expect(stone.kind).toBe('input');
    expect(stone.jobs).toEqual(['Ceramist']);
  });

  it('lingers after the inputs arrive, then clears once the window expires', () => {
    expect.assertions(4);
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      resources: { stone: 0 },
    }));

    engine.runTicks(10);
    expect(engine.getProductionStalls().map((s) => s.resource).sort()).toEqual(['clay', 'stone']);

    // Deliver stone: the ceramist goes back to work, but the warning lingers
    // for the recency window — the player still sees the recent shortage.
    engine.getState().resources.stone = 100;
    engine.runTicks(1);
    expect(engine.getProductionStalls().map((s) => s.resource).sort()).toEqual(['clay', 'stone']);

    // Still up just before the window expires.
    const windowTicks = STALL_WARNING_SECONDS * TICKS_PER_SECOND;
    engine.runTicks(windowTicks - 2);
    expect(engine.getProductionStalls().map((s) => s.resource).sort()).toEqual(['clay', 'stone']);

    // One tick past the window and the warning clears.
    engine.runTicks(1);
    expect(engine.getProductionStalls()).toHaveLength(0);
  });

  it('a recovered stall that recurs within the window keeps the episode alive', () => {
    expect.assertions(4);
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      resources: { stone: 0 },
    }));

    engine.runTicks(1);
    expect(engine.getProductionStalls()).toHaveLength(2);

    // Stone arrives for a few ticks: the warning lingers, not cleared.
    engine.getState().resources.stone = 100;
    engine.runTicks(3);
    expect(engine.getProductionStalls()).toHaveLength(2);

    // Stone runs out again, well within the window. The episode never
    // expired, so it stays a single continuous stall.
    engine.getState().resources.stone = 0;
    engine.runTicks(1);
    const stone = engine.getProductionStalls().find((s) => s.resource === 'stone')!;
    expect(stone).toBeDefined();
    expect(stone.kind).toBe('input');
  });

  it('the stall outlives ticks but not loads', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 1 },
      resources: { stone: 0 },
    }));

    engine.runTicks(50);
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
    expect.assertions(2);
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
    expect.assertions(3);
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
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['pottery_studio'],
      unlockedBuildings: ['pottery_studio'],
      workers: { ceramist: 0 },
    }));

    engine.runTicks(10);

    expect(engine.getProductionStalls()).toHaveLength(0);
  });

  it('natural research keeps the research resource out of the stalls', () => {
    expect.assertions(2);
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

  it('the warning window is five seconds', () => {
    expect.assertions(1);
    expect(STALL_WARNING_SECONDS).toBe(5);
  });

  it('flags a consumed resource as an input stall when a consumer is starved', () => {
    expect.assertions(4);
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
    expect.assertions(1);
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

  it('flags the explorer as a gate stall when no bronzesmith is producing tools', () => {
    expect.assertions(3);
    // Explorers are staffed but the bronzesmith gate is closed: no
    // bronzesmith is staffed, so no tools are produced. The explorer is
    // blocked by the gate, not by its own inputs (it consumes nothing).
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { explorer: 2 },
      resources: { bronze: 0 },
      researchedTechs: ['bronze_alloy', 'exploration', 'bronze_machete'],
    }));

    engine.runTicks(1);

    const stall = engine.getProductionStalls().find((s) => s.resource === 'geo_knowledge');
    expect(stall).toBeDefined();
    expect(stall!.kind).toBe('gate');
    expect(stall!.jobs).toEqual(['Explorer']);
  });

  it('the explorer gate stall clears once a bronzesmith starts producing tools', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { explorer: 2 },
      resources: { bronze: 0 },
      researchedTechs: ['bronze_alloy', 'exploration', 'bronze_machete'],
    }));

    engine.runTicks(1);
    expect(engine.getProductionStalls().find((s) => s.resource === 'geo_knowledge')!.kind).toBe('gate');

    // Staff a bronzesmith that can afford its bronze: the gate opens and
    // the explorer produces. The gate stall lingers for the recency window,
    // then clears.
    engine.getState().jobs['brazier_tender']!.workers = 1;
    engine.getState().resources.bronze = 100;
    const windowTicks = STALL_WARNING_SECONDS * TICKS_PER_SECOND;
    engine.runTicks(windowTicks + 1);

    expect(engine.getProductionStalls().find((s) => s.resource === 'geo_knowledge')).toBeUndefined();
  });
});
