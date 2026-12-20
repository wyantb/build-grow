import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import {
  BIRTH_CHANCE_BONUS,
  GROWTH_INTERVAL_SECONDS,
  GROWTH_INTERVAL_TICKS,
  MEDICINE_GROWTH_INTERVAL_TICKS,
  MEDICINE_RESEARCH_MULTIPLIER,
  MAX_BIRTH_CHANCE,
  MIN_BIRTH_CHANCE,
  POPULATION_PER_BONUS,
  POPULATION_PER_HUT,
  getBirthChance,
  getMeanGrowthSeconds,
  getPopulationCapacity,
} from '../population.js';
import { getGameState, resetGameState } from '../../hooks/useGameState.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { MONUMENT_HOUSING } from '../../data/monuments.js';
import { createInitialState } from '../../types/worldState.js';
import { createTestWorld } from './testWorld.js';
import type { Resource } from '../../types/worldState.js';

/**
 * A roll that always succeeds, so a birth happens on every check.
 */
const alwaysBirths = () => 0;

/**
 * A roll that never succeeds, so no birth ever happens.
 */
const neverBirths = () => 1;

describe('population capacity', () => {
  it('houses two people in a hut', () => {
    expect.assertions(3);
    expect(POPULATION_PER_HUT).toBe(2);
    expect(getPopulationCapacity(1)).toBe(2);
    expect(getPopulationCapacity(3)).toBe(6);
  });

  it('houses nobody without a hut', () => {
    expect.assertions(1);
    expect(getPopulationCapacity(0)).toBe(0);
  });

  it('starts a new game at full capacity, housed by the city center', () => {
    expect.assertions(5);
    const engine = new GameEngine();

    // No starting hut — the city center provides the housing.
    expect(engine.getState().buildingCounts['hut']).toBeUndefined();
    expect(engine.getState().buildings['hut-0']).toBeUndefined();
    expect(engine.getState().cityCenter.housing).toBe(createInitialState().cityCenter.housing);
    expect(engine.getPopulationCapacity()).toBe(engine.getState().cityCenter.housing);
    expect(engine.getPopulation()).toBe(engine.getPopulationCapacity());
  });

  it('counts a new hut from the moment it is paid for', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 5,
      resources: { wood: 100 },
    }));

    engine.addBuilding('hut');

    expect(engine.getState().buildings['hut-0']).toBeDefined();
    expect(engine.getPopulationCapacity()).toBe(
      5 + POPULATION_PER_HUT,
    );
  });
});

describe('population growth', () => {
  it('does not grow past the capacity of the huts', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 7,
      buildings: ['hut'],
    }), alwaysBirths);

    // City center (5) + one hut (2) = 7. Full, so no birth can happen.
    engine.runTicks(GROWTH_INTERVAL_TICKS * 10);

    expect(engine.getPopulation()).toBe(7);
  });

  it('grows when there is room in the huts', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      buildings: ['hut'],
    }), alwaysBirths);

    engine.runTicks(GROWTH_INTERVAL_TICKS);

    // City center (5) + one hut (2) = 7 capacity.
    expect(engine.getPopulation()).toBe(7);
  });

  it('stalls while there is no food and resumes when there is some', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      buildings: ['hut'],
      resources: { food: 0 },
    }), alwaysBirths);

    engine.runTicks(GROWTH_INTERVAL_TICKS);

    expect(engine.getPopulation()).toBe(6);

    engine.getState().resources.food = 1000;
    engine.runTicks(GROWTH_INTERVAL_TICKS);

    expect(engine.getPopulation()).toBe(7);
  });

  it('lets buildings be built while the food stock is negative, unless they cost food', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      resources: { food: -27_000, wood: 1000, stone: 1000 },
    }));

    expect(engine.addBuilding('hut')).toBe(true);
    expect(engine.getBuildableBuildingCount()).toBeGreaterThan(0);
    expect(engine.addBuilding('hut', { food: 15 } as Resource)).toBe(false);
  });

  it('grows by one person per check, not by more', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 8,
      buildings: ['hut', 'hut'],
    }), alwaysBirths);

    engine.runTicks(GROWTH_INTERVAL_TICKS);

    // City center (5) + two huts (4) = 9 capacity. Grows from 8 to 9.
    expect(engine.getPopulation()).toBe(9);
  });

  it('only rolls on the growth interval', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      buildings: ['hut'],
    }), alwaysBirths);

    // One tick short of the interval, so no roll has happened yet.
    engine.runTicks(GROWTH_INTERVAL_TICKS - 1);

    expect(engine.getPopulation()).toBe(6);

    engine.runTicks(1);

    expect(engine.getPopulation()).toBe(7);
  });

  it('never grows when the roll fails', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      buildings: ['hut'],
    }), neverBirths);

    engine.runTicks(GROWTH_INTERVAL_TICKS * 20);

    expect(engine.getPopulation()).toBe(6);
  });

  it('puts a new person in the default job', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      workers: { unemployed: 6 },
      buildings: ['hut'],
    }), alwaysBirths);

    engine.runTicks(GROWTH_INTERVAL_TICKS);

    expect(engine.getPopulation()).toBe(7);
    expect(engine.getState().jobs['unemployed']?.workers).toBe(7);
  });

  it('does not run the roll before the first interval', () => {
    expect.assertions(2);
    let rolls = 0;

    const engine = new GameEngine(createTestWorld({
      population: 6,
      buildings: ['hut'],
    }), () => {
      rolls++;

      return 0;
    });

    engine.runTicks(GROWTH_INTERVAL_TICKS - 1);

    expect(rolls).toBe(0);

    engine.runTicks(1);

    // The engine calls the random function twice: once to decide if a birth
    // happens, and once to pick the species of the newborn.
    expect(rolls).toBe(2);
  });
});

describe('Medicine', () => {
  it('rolls for births every four seconds instead of five', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 6,
      buildings: ['hut'],
      researchedTechs: ['medicine'],
    }), alwaysBirths);

    engine.runTicks(MEDICINE_GROWTH_INTERVAL_TICKS - 1);

    expect(engine.getPopulation()).toBe(6);

    engine.runTicks(1);

    expect(engine.getPopulation()).toBe(7);
  });

  it('raises each person\'s research by 10%', () => {
    expect.assertions(1);
    const plain = new GameEngine(createTestWorld({ population: 5 }), neverBirths);
    const healed = new GameEngine(
      createTestWorld({ population: 5, researchedTechs: ['medicine'] }),
      neverBirths,
    );
    const before = [plain.getState().resources.research, healed.getState().resources.research];

    plain.runTicks(1);
    healed.runTicks(1);

    const plainGain = plain.getState().resources.research - before[0]!;
    const healedGain = healed.getState().resources.research - before[1]!;

    expect(healedGain / plainGain).toBeCloseTo(MEDICINE_RESEARCH_MULTIPLIER, 6);
  });
});

const P = POPULATION_PER_BONUS;
// The population at which the stepped rate reaches its maximum.
const CAP_POPULATION = P * Math.round((MAX_BIRTH_CHANCE - MIN_BIRTH_CHANCE) / BIRTH_CHANCE_BONUS);

describe('the growth rate', () => {
  it('the mean wait is the interval over the chance', () => {
    expect.assertions(2);
    expect(getMeanGrowthSeconds(5)).toBeCloseTo(GROWTH_INTERVAL_SECONDS / getBirthChance(5), 10);
    expect(getMeanGrowthSeconds(5 * P)).toBeCloseTo(GROWTH_INTERVAL_SECONDS / getBirthChance(5 * P), 10);
  });

  it('grows faster as the population grows', () => {
    expect.assertions(3);
    // The rate is flat inside a step, so it only rises at a step boundary.
    expect(getBirthChance(P)).toBeGreaterThan(getBirthChance(P - 1));
    expect(getBirthChance(2 * P)).toBeGreaterThan(getBirthChance(2 * P - 1));
    expect(getBirthChance(2 * P + 1)).toBeGreaterThan(getBirthChance(P - 1));
  });

  it('stays at the minimum until the population reaches a step', () => {
    expect.assertions(4);
    expect(getBirthChance(1)).toBeCloseTo(MIN_BIRTH_CHANCE, 10);
    expect(getBirthChance(5)).toBeCloseTo(MIN_BIRTH_CHANCE, 10);
    expect(getBirthChance(P - 1)).toBeCloseTo(MIN_BIRTH_CHANCE, 10);

    // The first person of the next step is the first one that earns a bonus.
    expect(getBirthChance(P)).toBeCloseTo(MIN_BIRTH_CHANCE + BIRTH_CHANCE_BONUS, 10);
  });

  it('adds one bonus for every step of people', () => {
    expect.assertions(4);
    for (const steps of [1, 2, 3, 10]) {
      expect(getBirthChance(steps * P))
        .toBeCloseTo(MIN_BIRTH_CHANCE + steps * BIRTH_CHANCE_BONUS, 10);
    }
  });

  it('holds the rate steady between two steps', () => {
    expect.assertions(2);
    expect(getBirthChance(P)).toBe(getBirthChance(2 * P - 1));
    expect(getBirthChance(2 * P)).toBe(getBirthChance(3 * P - 1));
  });

  it('caps at one birth per interval', () => {
    expect.assertions(5);
    expect(MAX_BIRTH_CHANCE).toBe(1);
    expect(getBirthChance(CAP_POPULATION)).toBe(1);
    expect(getBirthChance(CAP_POPULATION + 1)).toBe(1);
    expect(getBirthChance(100 * CAP_POPULATION)).toBe(1);
    expect(getMeanGrowthSeconds(100 * CAP_POPULATION)).toBeCloseTo(GROWTH_INTERVAL_SECONDS, 10);
  });

  it('reaches the cap at the population the bonus fills it', () => {
    expect.assertions(3);
    // The minimum plus enough bonuses reaches the maximum.
    expect(CAP_POPULATION).toBeGreaterThan(0);
    expect(getBirthChance(CAP_POPULATION - 1)).toBeLessThan(MAX_BIRTH_CHANCE);
    expect(getBirthChance(CAP_POPULATION)).toBe(MAX_BIRTH_CHANCE);
  });

  it('grows no slower as the population shrinks', () => {
    expect.assertions(2);
    expect(getBirthChance(1)).toBeGreaterThanOrEqual(0);
    expect(getBirthChance(0)).toBe(0);
  });

  it('never grows faster than one person per interval', () => {
    expect.assertions(5);
    for (const population of [1, P, 10 * P, CAP_POPULATION, 100 * CAP_POPULATION]) {
      expect(getBirthChance(population)).toBeLessThanOrEqual(MAX_BIRTH_CHANCE);
    }
  });
});

describe('the store', () => {
  it('reports the capacity of the huts to the resources panel', () => {
    expect.assertions(2);
    resetGameState();

    const gameState = getGameState();

    // A new world has city center housing (5) and no huts, so the population fills it exactly.
    expect(gameState.getPopulation()).toBe(5);
    expect(gameState.getPopulationCapacity()).toBe(5);

    resetGameState();
  });

  it('grows the capacity when a hut is finished', () => {
    expect.assertions(1);
    resetGameState();

    const gameState = getGameState();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(10);
    gameState.mirrorEngineState();

    // City center (5) + one hut (2) = 7.
    expect(gameState.getPopulationCapacity()).toBe(7);

    resetGameState();
  });
});

describe('population through a save', () => {
  it('keeps the population and the capacity through a round trip', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      population: 9,
      buildings: ['hut', 'hut'],
    }));

    const restored = deserializePayload(serializeState(engine.getState()));

    expect(restored.population).toBe(9);
    expect(restored.buildingCounts['hut']).toBe(2);
    expect(getPopulationCapacity(restored.buildingCounts['hut'] ?? 0)).toBe(4);
  });

  it('does not give a saved world the hut a new game starts with', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 3,
    }));

    const restored = deserializePayload(serializeState(engine.getState()));

    expect(restored.buildingCounts['hut']).toBeUndefined();
    expect(getPopulationCapacity(restored.buildingCounts['hut'] ?? 0)).toBe(0);
  });
});

describe('housing breakdown', () => {
  it('lists every housing source and sums to the population cap', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['hut', 'hut', 'insula', 'insula', 'insula', 'farm'],
      researchedTechs: ['farm_houses'],
    }));
    const breakdown = engine.getHousingBreakdown();

    expect(breakdown.length).toBe(4);
    expect(breakdown.reduce((sum, e) => sum + e.value, 0)).toBe(engine.getPopulationCapacity());
  });

  it('houses MONUMENT_HOUSING people per finished monument copy', () => {
    expect.assertions(3);
    const before = new GameEngine(createTestWorld({})).getPopulationCapacity();
    const engine = new GameEngine(createTestWorld({
      monuments: { temple_of_the_grand_forge: 2 },
    }));
    const monumentEntries = engine.getHousingBreakdown()
      .filter((e) => e.label.startsWith('Temple of the Grand Forge'));

    expect(monumentEntries).toHaveLength(1);
    expect(monumentEntries[0]!.value).toBe(2 * MONUMENT_HOUSING);
    expect(engine.getPopulationCapacity()).toBe(before + 2 * MONUMENT_HOUSING);
  });
});
