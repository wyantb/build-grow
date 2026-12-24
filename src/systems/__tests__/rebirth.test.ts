import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_LIVES, REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import {
  getBestStatIncrease,
  getRebirthStats,
  prefillComposition,
  rollStatIncrease,
  FOUR_POINT_CHANCE,
  ONE_POINT_CHANCE,
  THREE_POINT_CHANCE,
  TWO_POINT_CHANCE,
} from '../rebirth.js';
import { DEFAULT_SPECIES_ID, NEUTRAL_STATS, SPECIES } from '../../data/species.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { createTestWorld } from './testWorld.js';
import type { Stats } from '../../types/worldState.js';
import { createInitialState } from '../../types/worldState.js';

/**
 * A random number generator that walks a fixed list of rolls.
 *
 * Each call takes the next number in the list, and the last number is used
 * again once the list runs out, so a test can say exactly what the roll
 * should be.
 */
const fixedRandom = (rolls: number[]): (() => number) => {
  let index = 0;

  return () => rolls[Math.min(index++, rolls.length - 1)] ?? 0;
};

/**
 * A random number generator that always gives the same number.
 */
const constantRandom = (value: number): (() => number) => () => value;

/**
 * A roll that lands in the three point band, below the commoner chances and
 * above the four point chance.
 */
const THREE_POINT_ROLL = (FOUR_POINT_CHANCE + THREE_POINT_CHANCE) / 2;

/**
 * A world that satisfies the rebirth gate: an Observatory is built, the
 * world has reached Spring day 14, and the first village is friendly.
 *
 * The species keeps its real base stats (e.g. human strength 80), so the
 * before/after stat assertions match `createInitialState`.
 */
const HUMAN_BASE_STATS = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!.baseStats;

const worldReadyForRebirth = (): GameEngine =>
  new GameEngine(createTestWorld({
    researchedTechs: ['astronomy'],
    buildings: ['observatory'],
    monuments: { temple_of_the_grand_forge: 1 },
    friendlyVillages: 1,
    gameTime: REBIRTH_SPRING_DAY_TIME,
    species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
  }));

/**
 * The stats of the default species in a world.
 */
const defaultStats = (engine: GameEngine): Stats =>
  engine.getState().species[DEFAULT_SPECIES_ID]?.stats ?? NEUTRAL_STATS;

describe('the time travel food gate', () => {
  it('locks time travel while food is at or below zero', () => {
    expect.assertions(3);
    const engine = worldReadyForRebirth();

    engine.getState().resources.food = 100;

    expect(engine.canRebirth()).toBe(true);

    engine.getState().resources.food = 0;

    expect(engine.canRebirth()).toBe(false);
    expect(engine.beginRebirth()).toBe(false);
  });
});

describe('a stat roll', () => {
  it('gives the biggest improvement for the smallest roll', () => {
    expect.assertions(2);
    expect(rollStatIncrease(constantRandom(0))).toBe(4);
    expect(rollStatIncrease(constantRandom(THREE_POINT_ROLL))).toBe(3);
  });

  it('gives no improvement for a roll past the last chance', () => {
    expect.assertions(1);
    expect(rollStatIncrease(constantRandom(0.999999))).toBe(0);
  });

  it('reads the chances in order, from the rarest to the commonest', () => {
    expect.assertions(4);
    // Just inside the three point chance.
    expect(rollStatIncrease(constantRandom(THREE_POINT_CHANCE - 0.0001))).toBe(3);

    // Just past the three point chance, inside the two point chance.
    expect(rollStatIncrease(constantRandom(THREE_POINT_CHANCE + 0.0001))).toBe(2);

    // Just past the two point chance, inside the one point chance.
    expect(rollStatIncrease(constantRandom(THREE_POINT_CHANCE + TWO_POINT_CHANCE + 0.0001))).toBe(1);

    // Just past the one point chance.
    expect(rollStatIncrease(constantRandom(THREE_POINT_CHANCE + TWO_POINT_CHANCE + ONE_POINT_CHANCE + 0.0001))).toBe(0);
  });
});

describe('the improvement a population passes on', () => {
  it('takes the best roll, not the last one', () => {
    expect.assertions(1);
    // A three point roll first, then nothing. The best of the two is three.
    const increase = getBestStatIncrease(2, fixedRandom([THREE_POINT_ROLL, 0.99]));

    expect(increase).toBe(3);
  });

  it('is nothing when nobody passes on anything', () => {
    expect.assertions(1);
    expect(getBestStatIncrease(20, constantRandom(0.99))).toBe(0);
  });

  it('is nothing for a population of no one', () => {
    expect.assertions(1);
    expect(getBestStatIncrease(0, constantRandom(0))).toBe(0);
  });

  it('grows with the size of the population', () => {
    expect.assertions(2);
    // A three point roll in every population, but fewer people means fewer
    // chances to get it.
    const one = getBestStatIncrease(1, fixedRandom([0.99, THREE_POINT_ROLL]));
    const many = getBestStatIncrease(20, fixedRandom([0.99, THREE_POINT_ROLL]));

    expect(one).toBe(0);
    expect(many).toBe(3);
  });
});

describe('the stats after a rebirth', () => {
  it('raises each core stat by the best roll of the population', () => {
    expect.assertions(6);
    // Six stats, each rolled twice: once for nothing, once for three points.
    const rolls = Array.from({ length: 6 }, () => [0.99, THREE_POINT_ROLL]).flat();
    const next = getRebirthStats(NEUTRAL_STATS, 2, fixedRandom(rolls));

    expect(next.strength).toBe(103);
    expect(next.dexterity).toBe(103);
    expect(next.constitution).toBe(103);
    expect(next.intelligence).toBe(103);
    expect(next.wisdom).toBe(103);
    expect(next.charisma).toBe(103);
  });

  it('never raises mana sensitivity', () => {
    expect.assertions(2);
    // Every roll gives three points, so every core stat goes up by three.
    const next = getRebirthStats(NEUTRAL_STATS, 5, constantRandom(THREE_POINT_ROLL));

    expect(next.manaSensitivity).toBe(NEUTRAL_STATS.manaSensitivity);
    expect(next.strength).toBe(NEUTRAL_STATS.strength + 3);
  });

  it('never lowers a stat', () => {
    expect.assertions(Object.keys(NEUTRAL_STATS).length);
    const next = getRebirthStats(NEUTRAL_STATS, 50, constantRandom(0.99));

    for (const name of Object.keys(NEUTRAL_STATS) as (keyof Stats)[]) {
      expect(next[name]).toBeGreaterThanOrEqual(NEUTRAL_STATS[name]);
    }
  });
});

describe('the rebirth gate', () => {
  it('is closed without a completed monument', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
    }));

    expect(engine.canRebirth()).toBe(false);
    expect(engine.beginRebirth()).toBe(false);
  });

  it('is closed before Spring day 14', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME - 1,
    }));

    expect(engine.canRebirth()).toBe(false);
    expect(engine.beginRebirth()).toBe(false);
  });

  it('is closed with a monument still under construction', () => {
    expect.assertions(1);
    const world = createTestWorld({ gameTime: REBIRTH_SPRING_DAY_TIME, friendlyVillages: 1 });
    world.monuments['temple_of_the_grand_forge'] = { completed: 0, progress: 99, building: true };
    const engine = new GameEngine(world);

    expect(engine.canRebirth()).toBe(false);
  });

  it('does not need a friendly village', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 0,
      gameTime: REBIRTH_SPRING_DAY_TIME,
    }));

    expect(engine.canRebirth()).toBe(true);
  });

  it('opens once a monument is complete and Spring day 14 is reached', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    expect(engine.canRebirth()).toBe(true);
    expect(engine.beginRebirth()).toBe(true);
  });
});

describe('starting a rebirth', () => {
  it('holds the stats before and the stats after', () => {
    expect.assertions(3);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const pending = engine.getPendingRebirth();

    expect(pending).not.toBeNull();
    expect(pending?.before[DEFAULT_SPECIES_ID]?.strength).toBe(80);
    expect(pending?.after[DEFAULT_SPECIES_ID]?.strength).toBeGreaterThanOrEqual(80);
  });

  it('does not roll again when it is already pending', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const first = engine.getPendingRebirth();

    expect(engine.beginRebirth()).toBe(false);
    expect(engine.getPendingRebirth()).toEqual(first);
  });

  it('leaves the world alone until it is confirmed', () => {
    expect.assertions(3);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const state = engine.getState();

    expect(engine.getPopulation()).toBe(5);
    // The observatory that opened the gate is still standing.
    expect(state.buildingCounts['observatory']).toBe(1);
    // No starting hut — the city center provides housing.
    expect(state.buildingCounts['hut']).toBeUndefined();
  });
});

describe('confirming a rebirth', () => {
  it('starts a new world with the same population and no hut', () => {
    expect.assertions(4);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();
    engine.confirmRebirth();

    const state = engine.getState();

    expect(engine.getPopulation()).toBe(createInitialState().population);
    // No starting hut — the city center provides housing.
    expect(state.buildingCounts['hut']).toBeUndefined();
    expect(state.resources.gold).toBe(0);
    expect(state.resources.wood).toBe(createInitialState().resources.wood);
  });

  it('gives the population the stats the rebirth promised', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const promised = engine.getPendingRebirth()?.after[DEFAULT_SPECIES_ID];

    engine.confirmRebirth();

    expect(defaultStats(engine).strength).toBe(promised?.strength);
    expect(defaultStats(engine).manaSensitivity).toBe(5);
  });

  it('leaves no pending rebirth behind', () => {
    expect.assertions(1);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();
    engine.confirmRebirth();

    expect(engine.getPendingRebirth()).toBeNull();
  });

  it('does nothing when no rebirth is pending', () => {
    expect.assertions(1);
    const engine = worldReadyForRebirth();

    expect(engine.confirmRebirth()).toBe(false);
  });

  it('leaves the world with the raised stats when it is unlucky', () => {
    expect.assertions(1);
    // Every roll gives nothing, so the population ends up where it started.
    const engine = new GameEngine(
      createTestWorld({
        researchedTechs: ['astronomy'],
        buildings: ['observatory'],
        monuments: { temple_of_the_grand_forge: 1 },
        friendlyVillages: 1,
        gameTime: REBIRTH_SPRING_DAY_TIME,
        species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
      }),
      () => 0.999999,
    );

    engine.beginRebirth();
    engine.confirmRebirth();

    expect(defaultStats(engine).strength).toBe(80);
  });
});

describe('saving a pending rebirth', () => {
  it('keeps the stats the player was shown', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const pending = engine.getPendingRebirth();

    const loaded = deserializePayload(serializeState(engine.getState()));

    expect(loaded.pendingRebirth?.after[DEFAULT_SPECIES_ID]?.strength)
      .toBe(pending?.after[DEFAULT_SPECIES_ID]?.strength);
    expect(loaded.pendingRebirth?.before[DEFAULT_SPECIES_ID]?.strength).toBe(80);
  });

  it('has no pending rebirth in a world that was not reborn', () => {
    expect.assertions(1);
    const engine = new GameEngine();

    const loaded = deserializePayload(serializeState(engine.getState()));

    expect(loaded.pendingRebirth).toBeUndefined();
  });
});

describe('a pending rebirth that crosses a reload', () => {
  it('gives the player the same numbers after a reload', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const shown = engine.getPendingRebirth();

    // The world is saved and loaded again, the way a reload does it.
    const loaded = deserializePayload(serializeState(engine.getState()));
    const reloaded = new GameEngine(loaded);

    expect(reloaded.getPendingRebirth()?.after[DEFAULT_SPECIES_ID]?.strength)
      .toBe(shown?.after[DEFAULT_SPECIES_ID]?.strength);

    reloaded.confirmRebirth();

    expect(reloaded.getState().species[DEFAULT_SPECIES_ID]?.stats.strength)
      .toBe(shown?.after[DEFAULT_SPECIES_ID]?.strength);
  });

  it('drops a species the catalog does not know about', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const payload = serializeState(engine.getState());

    payload.pendingRebirth!.after['dragon'] = { ...payload.pendingRebirth!.after[DEFAULT_SPECIES_ID]! };
    payload.pendingRebirth!.before['dragon'] = { ...payload.pendingRebirth!.before[DEFAULT_SPECIES_ID]! };

    const loaded = deserializePayload(payload);

    expect(loaded.pendingRebirth?.after['dragon']).toBeUndefined();
    expect(loaded.pendingRebirth?.after[DEFAULT_SPECIES_ID]).toBeDefined();
  });
});

describe('a multi-race rebirth', () => {
  it('grants the chosen species even when they are not in createInitialState', () => {
    expect.assertions(5);
    const engine = worldReadyForRebirth();

    // Seed the pool and add an elf to the species roster so beginRebirth
    // will roll stats for it.
    engine.getState().rebirthPool = { human: 5, elf: 1 };
    engine.getState().species['elf'] = {
      id: 'elf',
      name: 'Elf',
      description: 'Long-lived and quick to learn.',
      stats: { strength: 95, dexterity: 120, constitution: 105, intelligence: 120, wisdom: 120, charisma: 120, manaSensitivity: 100, faithEfficiency: 75 },
      count: 0,
      startingCount: 0,
    };

    engine.beginRebirth();

    // Player chooses 3 humans and 2 elves.
    engine.setComposition({ human: 3, elf: 2 });
    engine.confirmRebirth();

    const state = engine.getState();

    // Both species exist in the new world.
    expect(state.species['human']).toBeDefined();
    expect(state.species['elf']).toBeDefined();
    expect(state.species['human']?.count).toBe(3);
    expect(state.species['elf']?.count).toBe(2);
    expect(engine.getPopulation()).toBe(5);
  });

  it('starts with only the chosen people when the default species is left out', () => {
    expect.assertions(5);
    const engine = worldReadyForRebirth();

    engine.getState().rebirthPool = { human: 5, elf: 5 };
    engine.getState().species['elf'] = {
      id: 'elf',
      name: 'Elf',
      description: 'Long-lived and quick to learn.',
      stats: { strength: 95, dexterity: 120, constitution: 105, intelligence: 120, wisdom: 120, charisma: 120, manaSensitivity: 100, faithEfficiency: 75 },
      count: 0,
      startingCount: 0,
    };

    engine.beginRebirth();

    // Player chooses 5 elves and no humans.
    engine.setComposition({ human: 0, elf: 5 });
    engine.confirmRebirth();

    const state = engine.getState();

    expect(state.species['human']?.count).toBe(0);
    expect(state.species['human']?.startingCount).toBe(0);
    expect(state.species['elf']?.count).toBe(5);
    expect(engine.getPopulation()).toBe(5);
    expect(state.population).toBe(5);
  });

  it('carries the improved stats to a species added from the composition', () => {
    expect.assertions(3);
    const engine = worldReadyForRebirth();

    // Seed the pool so the elf is available.
    engine.getState().rebirthPool = { human: 5, elf: 1 };
    engine.getState().species['elf'] = {
      id: 'elf',
      name: 'Elf',
      description: 'Long-lived and quick to learn.',
      stats: { strength: 95, dexterity: 120, constitution: 105, intelligence: 120, wisdom: 120, charisma: 120, manaSensitivity: 100, faithEfficiency: 75 },
      count: 1,
      startingCount: 0,
    };

    engine.beginRebirth();

    const promisedElfStats = engine.getPendingRebirth()?.after['elf'];

    expect(promisedElfStats).toBeDefined();

    engine.setComposition({ human: 2, elf: 3 });
    engine.confirmRebirth();

    // The elf in the new world has the improved stats.
    const elfEntry = engine.getState().species['elf'];

    expect(elfEntry).toBeDefined();
    expect(elfEntry?.stats.strength).toBe(promisedElfStats!.strength);
  });

  it('survives a save / reload so the elf is available on the next rebirth', () => {
    expect.assertions(6);
    const engine = worldReadyForRebirth();

    // First rebirth: confirm it and verify the pool grows.
    engine.beginRebirth();
    engine.setComposition({ human: 5 });
    engine.confirmRebirth();

    // The new world should have one elf in the pool.
    expect(engine.getRebirthPool()).toEqual({ human: 5, elf: 1 });

    // Simulate a page reload: serialize the world, deserialize it, create a
    // new engine from the loaded state.
    const payload = serializeState(engine.getState());
    expect(payload.rebirthPool).toEqual({ human: 5, elf: 1 });

    const loaded = deserializePayload(payload);
    expect(loaded.rebirthPool).toEqual({ human: 5, elf: 1 });

    const reloaded = new GameEngine(loaded);

    // The loaded engine sees the same pool.
    expect(reloaded.getRebirthPool()).toEqual({ human: 5, elf: 1 });

    // After satisfying the rebirth gate again (observatory built, Spring
    // day 14 reached, a village friendly), beginRebirth should show the
    // elf in the pending stats, which is what the UI's availableRaces memo
    // checks. A fresh world starts with none of these, so set them up.
    // `getState()` returns a shallow copy, so the top-level `gameTime` is
    // set on the copy and loaded back to reach the real state.
    const reloadedState = reloaded.getState();
    reloadedState.monuments['temple_of_the_grand_forge'] = { completed: 1, progress: 0, building: false };
    reloadedState.gameTime = REBIRTH_SPRING_DAY_TIME;
    reloadedState.exploration.villages[0]!.status = 'friendly';
    reloaded.loadState(reloadedState);
    reloaded.beginRebirth();

    const pending = reloaded.getPendingRebirth();

    expect(pending?.before['elf']).toBeDefined();
    expect(pending?.after['elf']).toBeDefined();
  });

  it('populates the species roster so the population is the sum of species', () => {
    expect.assertions(5);
    const engine = worldReadyForRebirth();

    engine.getState().rebirthPool = { human: 4, elf: 1 };
    engine.getState().species['elf'] = {
      id: 'elf',
      name: 'Elf',
      description: 'Long-lived and quick to learn.',
      stats: { strength: 95, dexterity: 120, constitution: 105, intelligence: 120, wisdom: 120, charisma: 120, manaSensitivity: 100, faithEfficiency: 75 },
      count: 0,
      startingCount: 0,
    };

    engine.beginRebirth();
    engine.setComposition({ human: 4, elf: 1 });
    engine.confirmRebirth();

    const state = engine.getState();

    // The population equals the sum of species counts.
    const speciesSum = Object.values(state.species)
      .reduce((s: number, e) => s + e.count, 0);
    expect(engine.getPopulation()).toBe(speciesSum);
    expect(engine.getPopulation()).toBe(5);

    // The elf is in the species roster.
    expect(state.species['elf']?.count).toBe(1);
    expect(state.species['human']?.count).toBe(4);

    // All people are accounted for in jobs.
    const jobTotal = Object.values(state.jobs)
      .reduce((s: number, j) => s + j.workers, 0);
    expect(jobTotal).toBe(5);
  });

  it('derives population from species after a save and reload', () => {
    expect.assertions(3);
    const engine = worldReadyForRebirth();

    engine.getState().rebirthPool = { human: 3, elf: 2 };
    engine.getState().species['elf'] = {
      id: 'elf',
      name: 'Elf',
      description: 'Long-lived and quick to learn.',
      stats: { strength: 95, dexterity: 120, constitution: 105, intelligence: 120, wisdom: 120, charisma: 120, manaSensitivity: 100, faithEfficiency: 75 },
      count: 0,
      startingCount: 0,
    };

    engine.beginRebirth();
    engine.setComposition({ human: 3, elf: 2 });
    engine.confirmRebirth();

    expect(engine.getPopulation()).toBe(5);

    // Save and reload the world.
    const payload = serializeState(engine.getState());
    const loaded = deserializePayload(payload);
    const reloaded = new GameEngine(loaded);

    // Population is still the sum of species counts after reload.
    const speciesSum = Object.values(reloaded.getState().species)
      .reduce((s: number, e) => s + e.count, 0);
    expect(reloaded.getPopulation()).toBe(speciesSum);
    expect(reloaded.getPopulation()).toBe(5);
  });
});

describe('job order after a rebirth', () => {
  it('carries the preferred order into the new world', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['lumberjack', 'quarry', 'farm', 'observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
    }));

    // Put quarrier, lumberjack, farmer as the preferred order.
    engine.reorderJob('quarrier', 0);
    engine.reorderJob('lumberjack', 1);
    engine.reorderJob('farmer', 2);

    const beforeOrder = [...engine.getState().jobOrder];

    // Start and confirm a rebirth.
    engine.beginRebirth();
    engine.setComposition({ human: 5 });
    engine.confirmRebirth();

    const afterOrder = engine.getState().jobOrder;

    // The visible jobs kept the same relative order.
    expect(afterOrder.indexOf('quarrier')).toBeLessThan(afterOrder.indexOf('lumberjack'));
    expect(afterOrder.indexOf('lumberjack')).toBeLessThan(afterOrder.indexOf('farmer'));

    // The order is a permutation of the full job list, not just the
    // visible subset.
    expect(afterOrder.length).toBe(beforeOrder.length);
  });

  it('applies later reorderings instead of the old order', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['lumberjack', 'quarry', 'farm', 'observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
    }));

    // Farmer before lumberjack before quarrier.
    engine.reorderJob('farmer', 0);
    engine.reorderJob('lumberjack', 1);
    engine.reorderJob('quarrier', 2);

    engine.beginRebirth();
    engine.setComposition({ human: 5 });
    engine.confirmRebirth();

    // After rebirth, build the same buildings so the jobs are visible again.
    const state = engine.getState();
    state.buildingCounts['lumberjack'] = 1;
    state.buildingCounts['quarry'] = 1;
    state.buildingCounts['farm'] = 1;
    // Build the instances so capacities are recalculated.
    engine.addBuilding('lumberjack');
    engine.addBuilding('quarry');
    engine.addBuilding('farm');

    // Reorder so quarrier is first.
    engine.reorderJob('quarrier', 0);

    const order = engine.getState().jobOrder;
    expect(order.indexOf('quarrier')).toBeLessThan(order.indexOf('farmer'));
    expect(order.indexOf('quarrier')).toBeLessThan(order.indexOf('lumberjack'));
  });
});

describe('prestige ledger across a rebirth', () => {
  it('carries faithPower, purchases, influenceHistory, and rebirthCount onto the new world', () => {
    expect.assertions(4);
    const engine = worldReadyForRebirth();
    const prestige = engine.getState().prestige;
    prestige.faithPower = 7;
    prestige.purchases = { foundation_storage: 1, hoarding: 3 };
    prestige.influenceHistory = { production_influence: [1234, 5678] };
    prestige.rebirthCount = 2;

    engine.beginRebirth();
    engine.confirmRebirth();

    const after = engine.getState().prestige;
    // Faith Power earned this rebirth (1 friendly village) is banked.
    expect(after.faithPower).toBe(8);
    expect(after.purchases).toEqual({ foundation_storage: 1, hoarding: 3 });
    expect(after.influenceHistory['production_influence']).toEqual([1234, 5678]);
    // The rebirth count ticks up.
    expect(after.rebirthCount).toBe(3);
  });

  it('starts a fresh world with zeroed prestige', () => {
    expect.assertions(4);
    const engine = new GameEngine();
    const prestige = engine.getState().prestige;
    expect(prestige.faithPower).toBe(0);
    expect(prestige.purchases).toEqual({});
    expect(prestige.influenceHistory).toEqual({});
    expect(prestige.rebirthCount).toBe(0);
  });

  it('survives a save and load round-trip', () => {
    expect.assertions(4);
    const engine = worldReadyForRebirth();
    const prestige = engine.getState().prestige;
    prestige.faithPower = 4;
    prestige.purchases = { yield: 2 };
    prestige.influenceHistory = { production_influence: [99] };
    prestige.rebirthCount = 1;

    const payload = serializeState(engine.getState());
    const loaded = deserializePayload(payload);

    expect(loaded.prestige.faithPower).toBe(4);
    expect(loaded.prestige.purchases).toEqual({ yield: 2 });
    expect(loaded.prestige.influenceHistory).toEqual({ production_influence: [99] });
    expect(loaded.prestige.rebirthCount).toBe(1);
  });

  it('loads an old save (no prestige field) with zeroed prestige', () => {
    expect.assertions(4);
    const engine = worldReadyForRebirth();
    const payload = serializeState(engine.getState());
    // Simulate a v2 save written before prestige existed.
    const { prestige: _omit, ...legacy } = payload as typeof payload & { prestige?: unknown };
    void _omit;
    const loaded = deserializePayload(legacy);
    expect(loaded.prestige.faithPower).toBe(0);
    expect(loaded.prestige.purchases).toEqual({});
    expect(loaded.prestige.influenceHistory).toEqual({});
    expect(loaded.prestige.rebirthCount).toBe(0);
  });
});

describe('the lives a village starts with', () => {
  const rebirthWith = (count: number, startingCount: number): GameEngine => {
    // Every roll is the best possible, so any roll at all improves a stat.
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }), constantRandom(0));
    const human = engine.getState().species[DEFAULT_SPECIES_ID]!;

    human.count = count;
    human.startingCount = startingCount;
    engine.beginRebirth();

    return engine;
  };

  it('do not roll for a better stat', () => {
    expect.assertions(1);
    const pending = rebirthWith(5, 5).getState().pendingRebirth!;

    expect(pending.after[DEFAULT_SPECIES_ID]).toEqual(pending.before[DEFAULT_SPECIES_ID]);
  });

  it('leave the people the village bred to roll', () => {
    expect.assertions(1);
    const pending = rebirthWith(6, 5).getState().pendingRebirth!;

    expect(pending.after[DEFAULT_SPECIES_ID]!.strength)
      .toBeGreaterThan(pending.before[DEFAULT_SPECIES_ID]!.strength);
  });

  it('default for an old save to the lives a village starts with', () => {
    expect.assertions(1);
    const payload = serializeState(createTestWorld({}));
    delete payload.species![DEFAULT_SPECIES_ID]!.startingCount;
    payload.species![DEFAULT_SPECIES_ID]!.count = 8;

    const loaded = deserializePayload(payload);

    expect(loaded.species[DEFAULT_SPECIES_ID]?.startingCount).toBe(5);
  });
});

describe('the first village friendlyBoost', () => {

  it('puts an elf in the pool and on the rebirth screen when the village is friendly', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    expect(engine.getRebirthPool()['elf']).toBe(1);
    expect(engine.getPendingRebirth()?.after['elf']).toBeDefined();
  });

  it('gives banked lives of any species a place in the default composition', () => {
    expect.assertions(3);
    const world = createTestWorld({
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 0,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    });
    world.rebirthPool = { [DEFAULT_SPECIES_ID]: REBIRTH_LIVES, gnome: 2 };
    const engine = new GameEngine(world);

    engine.beginRebirth();

    const composition = engine.getPendingRebirth()?.composition ?? {};
    expect(composition['gnome']).toBe(2);
    expect(composition[DEFAULT_SPECIES_ID]).toBe(REBIRTH_LIVES - 2);
    expect(engine.getPendingRebirth()?.after['gnome']).toBeDefined();
  });

  it('keeps the elf out of the pool while the village is not friendly', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 0,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }));

    engine.beginRebirth();

    expect(engine.getRebirthPool()['elf'] ?? 0).toBe(0);
    expect(engine.getPendingRebirth()?.composition['elf']).toBeUndefined();
  });
});

describe('the pause in the time travel view', () => {
  it('pauses the game when time travel begins', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    expect(engine.getSettings().paused).toBe(false);

    engine.beginRebirth();

    expect(engine.getSettings().paused).toBe(true);
  });

  it('refuses to resume while a rebirth is pending', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();
    engine.setPaused(false);

    expect(engine.getSettings().paused).toBe(true);

    engine.confirmRebirth();
    engine.setPaused(false);

    expect(engine.getSettings().paused).toBe(false);
  });
});

describe('remembering the last allocation', () => {
  const ORDER = SPECIES.map((species) => species.id);
  const OTHER = ORDER.find((id) => id !== DEFAULT_SPECIES_ID)!;
  const rememberedWorld = (remembered: Record<string, number>, pool: Record<string, number>) => {
    const world = createTestWorld({
      monuments: { temple_of_the_grand_forge: 1 },
      friendlyVillages: 0,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    });
    world.rebirthPool = { [DEFAULT_SPECIES_ID]: REBIRTH_LIVES, ...pool };
    world.prestige.lastComposition = { ...remembered };

    return new GameEngine(world);
  };

  it('records the composition a loop starts with', () => {
    expect.assertions(1);

    const engine = rememberedWorld({}, { [OTHER]: 2 });
    engine.beginRebirth();
    engine.setComposition({ [DEFAULT_SPECIES_ID]: REBIRTH_LIVES - 2, [OTHER]: 2 });
    engine.confirmRebirth();

    expect(engine.getState().prestige.lastComposition).toEqual({ [DEFAULT_SPECIES_ID]: REBIRTH_LIVES - 2, [OTHER]: 2 });
  });

  it('prefills the pending composition from the remembered one', () => {
    expect.assertions(2);

    const engine = rememberedWorld({ [DEFAULT_SPECIES_ID]: REBIRTH_LIVES - 2, [OTHER]: 2 }, { [OTHER]: 3 });
    engine.beginRebirth();
    const composition = engine.getPendingRebirth()!.composition;

    expect(composition[OTHER]).toBe(2);
    expect(composition[DEFAULT_SPECIES_ID]).toBe(REBIRTH_LIVES - 2);
  });

  it('keeps fewer lives of a species the pool now offers fewer of, and leaves the rest unplaced', () => {
    expect.assertions(2);

    const engine = rememberedWorld({ [DEFAULT_SPECIES_ID]: REBIRTH_LIVES - 3, [OTHER]: 3 }, { [OTHER]: 1 });
    engine.beginRebirth();
    const composition = engine.getPendingRebirth()!.composition;

    expect(composition[OTHER]).toBe(1);
    expect(Object.values(composition).reduce((sum, lives) => sum + lives, 0)).toBe(REBIRTH_LIVES - 2);
  });

  it('drops a species that is no longer in the pool', () => {
    expect.assertions(2);

    const engine = rememberedWorld({ [DEFAULT_SPECIES_ID]: REBIRTH_LIVES - 2, [OTHER]: 2 }, {});
    engine.beginRebirth();
    const composition = engine.getPendingRebirth()!.composition;

    expect(composition[OTHER]).toBeUndefined();
    expect(composition[DEFAULT_SPECIES_ID]).toBe(REBIRTH_LIVES - 2);
  });

  it('never places more lives than the total, and does not fill the remainder', () => {
    expect.assertions(2);

    const placed = prefillComposition({ [DEFAULT_SPECIES_ID]: 4, [OTHER]: 4 }, { [DEFAULT_SPECIES_ID]: 9, [OTHER]: 9 }, 5, ORDER);
    expect(Object.values(placed).reduce((sum, lives) => sum + lives, 0)).toBe(5);

    const fewer = prefillComposition({ [DEFAULT_SPECIES_ID]: 2 }, { [DEFAULT_SPECIES_ID]: 9 }, 5, ORDER);
    expect(fewer).toEqual({ [DEFAULT_SPECIES_ID]: 2 });
  });

  it('round-trips the remembered composition through a save', () => {
    expect.assertions(1);

    const world = createTestWorld({});
    world.prestige.lastComposition = { [DEFAULT_SPECIES_ID]: 3, [OTHER]: 2 };
    const loaded = deserializePayload(JSON.parse(JSON.stringify(serializeState(world))));

    expect(loaded.prestige.lastComposition).toEqual({ [DEFAULT_SPECIES_ID]: 3, [OTHER]: 2 });
  });
});
