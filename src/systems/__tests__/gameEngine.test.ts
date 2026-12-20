import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { CAPPED_RESOURCES, RESOURCES } from '../../data/resources.js';
import { JOBS } from '../../data/jobs.js';
import { SPECIES, DEFAULT_SPECIES_ID } from '../../data/species.js';
import { TICKS_PER_SECOND } from '../ticks.js';

const human = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!;
const EAT = human.foodConsumption;
const FARM = JOBS['farmer']!.production.food!;
const IDLE = JOBS['unemployed']!.production.food!;

describe('GameEngine resource rates', () => {
  it('reports the net per-tick and per-second food rate for one farmer', () => {
    expect.assertions(2);
    // 4 population: 3 unemployed, 1 farmer.
    // Every person eats their species' consumption; the farmer and the
    // unemployed produce their job rates at neutral stats.
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 3 },
      buildings: ['farm'],
    }));
    engine.assignWorkers('farmer', 1);

    const net = FARM + 3 * IDLE - 4 * EAT;

    expect(engine.getTickRates().food).toBeCloseTo(net, 10);
    expect(engine.getResourceRates().food).toBeCloseTo(net * TICKS_PER_SECOND, 10);
  });

  it('nets unemployed workers to species consumption', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 4 },
    }));

    const net = 4 * IDLE - 4 * EAT;

    expect(engine.getTickRates().food).toBeCloseTo(net, 10);
    expect(engine.getResourceRates().food).toBeCloseTo(net * TICKS_PER_SECOND, 10);
  });

  it('multiplies the per-tick rate by the tick frequency to get the per-second rate', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 3 },
      buildings: ['farm'],
    }));
    engine.assignWorkers('farmer', 1);

    const tickRate = engine.getTickRates().food;
    const perSecond = engine.getResourceRates().food;

    expect(perSecond).toBeCloseTo(tickRate * TICKS_PER_SECOND, 10);
  });

  it('keeps the rate stable when a one-off cost is paid', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 3 },
      buildings: ['farm'],
    }));
    engine.assignWorkers('farmer', 1);

    const rateBefore = engine.getResourceRates().food;

    // Buying a building spends wood. That one-off spend must not show up
    // in the food rate, which is derived from the job table.
    engine.addBuilding('hut');

    expect(engine.getResourceRates().food).toBeCloseTo(rateBefore, 10);
  });

  it('reports species consumption and research when no job is staffed', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({ population: 4 }));

    expect(engine.getResourceRates().food).toBeCloseTo(-4 * EAT * TICKS_PER_SECOND, 10);
    expect(engine.getResourceRates().research).toBeCloseTo(4 * human.baseResearch * TICKS_PER_SECOND, 10);
  });
});

describe('GameEngine research accumulation', () => {
  it('accumulates research over a batch of ticks', () => {
    expect.assertions(3);
    let seed = 46;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) & 0xffffffff;

      return seed / 0xffffffff;
    };

    // 5 population, well-fed so nobody starves.
    const engine = new GameEngine(createTestWorld({
      population: 5,
      workers: { unemployed: 5 },
      buildings: ['farm'],
      resources: { food: 1000 },
    }), rng);

    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getTickRates().research).toBeCloseTo(5 * human.baseResearch, 10);

    engine.runTicks(50);

    // 5 humans * base research * 50 ticks
    expect(engine.getState().resources.research).toBeCloseTo(5 * human.baseResearch * 50, 6);
  });
});

describe('GameEngine batch ticking', () => {
  it('applies the same food growth over a batch of ticks as over a single tick loop', () => {
    expect.assertions(2);
    let seed = 46;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) & 0xffffffff;

      return seed / 0xffffffff;
    };

    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 3 },
      buildings: ['farm'],
      resources: { food: 3 },
    }), rng);
    engine.assignWorkers('farmer', 1);

    const foodBefore = engine.getState().resources.food;
    const tickRate = engine.getTickRates().food;

    engine.runTicks(100);

    const foodAfter = engine.getState().resources.food;

    // 100 ticks at the same net rate.
    expect(foodAfter - foodBefore).toBeCloseTo(tickRate * 100, 6);
    expect(engine.getState().tick).toBe(100);
  });

  it('matches the single-tick path tick for tick', () => {
    expect.assertions(2);
    // Both engines get independent RNGs seeded identically so they see the
    // same birth rolls.
    const makeRng = () => {
      let seed = 46;

      return () => {
        seed = (seed * 1664525 + 1013904223) & 0xffffffff;

        return seed / 0xffffffff;
      };
    };
    const build = () => {
      const engine = new GameEngine(createTestWorld({
        population: 4,
        workers: { unemployed: 3 },
        buildings: ['farm'],
      }), makeRng());
      engine.assignWorkers('farmer', 1);

      return engine;
    };

    const batched = build();
    const stepped = build();

    batched.runTicks(100);
    const batchedFood = batched.getState().resources.food;

    for (let i = 0; i < 100; i++) {
      stepped.update(200);
    }
    const steppedFood = stepped.getState().resources.food;

    expect(batchedFood).toBeCloseTo(steppedFood, 10);
    expect(batched.getState().gameTime).toBeCloseTo(stepped.getState().gameTime, 10);
  });

  it('advances game time by the number of ticks processed', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({ population: 4, workers: { unemployed: 4 } }));

    engine.runTicks(100);

    // 100 ticks at 200ms each = 20 seconds of game time.
    expect(engine.getState().gameTime).toBeCloseTo(20, 6);
  });

  it('notifies subscribers once for a batch, not once per tick', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({ population: 4, workers: { unemployed: 4 } }));

    let notifications = 0;
    const unsubscribe = engine.subscribe(() => {
      notifications++;
    });

    engine.runTicks(100);
    expect(notifications).toBe(1);

    engine.update(200);
    expect(notifications).toBe(2);

    unsubscribe();
    engine.runTicks(100);
    expect(notifications).toBe(2);
  });

  it('ignores a non-positive or non-finite tick count', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({ population: 4, workers: { unemployed: 4 } }));

    engine.runTicks(0);
    engine.runTicks(-5);
    engine.runTicks(Number.NaN);
    engine.runTicks(Number.POSITIVE_INFINITY);

    expect(engine.getState().tick).toBe(0);
    expect(engine.getState().gameTime).toBe(0);
  });

  it('builds a building the moment it is paid for', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 4 },
      resources: { wood: 100 },
    }));

    engine.addBuilding('hut');

    expect(engine.getState().buildings['hut-0']).toBeDefined();
    expect(engine.getState().buildingCounts['hut']).toBe(1);
  });

  it('applies a building effect straight away', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 4 },
      resources: { wood: 100, stone: 100 },
    }));

    expect(engine.getState().jobs['lumberjack']?.capacity).toBe(0);

    engine.addBuilding('lumberjack');

    expect(engine.getState().jobs['lumberjack']?.capacity).toBe(1);
  });
});

describe('debugAddResources', () => {
  it('fills every capped resource up to its current storage cap', () => {
    expect.assertions(11);
    // No techs researched, so tech-gated resources (clay, copper, tin, bronze,
    // iron_ore, iron, paper, plays) have a cap of 0 and are left untouched.
    // The ungated capped resources — wood, stone, food, research — fill to
    // their city-center base caps (750/750/500/200).
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 4 },
      resources: { wood: 0, stone: 0, food: 0, research: 0 },
    }));

    engine.debugAddResources();

    const resources = engine.getState().resources;
    for (const key of CAPPED_RESOURCES) {
      const cap = engine.getMaxStorage(key);
      if (cap > 0) {
        expect(resources[key]).toBe(cap);
      }
    }

    // Spot-check the ungated caps were actually applied.
    for (const key of ['wood', 'stone', 'food', 'research'] as const) {
      expect(resources[key]).toBeGreaterThan(0);
    }
  });

  it('does not overfill or reduce a resource already above its cap', () => {
    expect.assertions(2);
    // Food starts above its cap; the fill sets it back down to the cap,
    // since the cheat writes the cap directly rather than adding to it.
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 4 },
      resources: { food: 1e9, wood: 0 },
    }));

    engine.debugAddResources();

    expect(engine.getState().resources.food).toBe(engine.getMaxStorage('food'));
    expect(engine.getState().resources.wood).toBe(engine.getMaxStorage('wood'));
  });

  it('leaves uncapped resources untouched (except the debug gold grant)', () => {
    expect.assertions(3);
    // geo_knowledge and cultural_influence are uncapped, so the fill
    // loop never touches them. Gold is uncapped too, but the debug
    // shortcut also grants gold so the player can spend.
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 4 },
      resources: { gold: 42, geo_knowledge: 7, cultural_influence: 3 },
    }));

    engine.debugAddResources();

    expect(engine.getState().resources.gold).toBeGreaterThan(42);
    expect(engine.getState().resources.geo_knowledge).toBe(7);
    expect(engine.getState().resources.cultural_influence).toBe(3);
  });

  it('fills tech-gated capped resources once their gate tech is researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 4,
      workers: { unemployed: 4 },
      resources: { bronze: 0, clay: 0 },
      researchedTechs: ['bronze_alloy', 'clay_making'],
    }));

    engine.debugAddResources();

    expect(engine.getState().resources.bronze).toBe(engine.getMaxStorage('bronze'));
    expect(engine.getState().resources.clay).toBe(engine.getMaxStorage('clay'));
  });
});

describe('CAPPED_RESOURCES catalog consistency', () => {
  it('lists exactly the resources whose catalog entry has capped: true', () => {
    expect.assertions(1);
    const expected = (Object.entries(RESOURCES) as [string, { capped: boolean }][])
      .filter(([, r]) => r.capped)
      .map(([key]) => key);

    expect([...CAPPED_RESOURCES]).toEqual(expected);
  });
});
