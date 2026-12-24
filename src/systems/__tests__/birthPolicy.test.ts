import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { GROWTH_INTERVAL_TICKS } from '../population.js';
import { pickPreservedBirthSpecies } from '../rebirth.js';
import { BIRTH_POLICY_MIN_SPECIES, FAITH_BUYS, lineageOptionId } from '../../data/faithBuys.js';
import { getChooseableSpeciesState } from '../engineLogic.js';
import { createTestWorld } from './testWorld.js';

const BUY = 'birth_policy_preserved';
const START = { human: 1, elf: 3, gnome: 1 };
const alwaysBirths = () => 0;

/** An engine with room to grow, the given starting mix, and the buy owned or not. */
const makeEngine = (start: Record<string, number>, owned: boolean, friendlyVillages = 4): GameEngine => {
  const total = Object.values(start).reduce((a, b) => a + b, 0);
  const state = createTestWorld({
    population: total, maxPopulation: 1000, gameTime: REBIRTH_SPRING_DAY_TIME, friendlyVillages,
  });
  for (const [id, count] of Object.entries(start)) {
    state.species[id]!.count = count;
    state.species[id]!.startingCount = count;
  }
  if (owned) {
    state.prestige.purchases[BUY] = 1;
  }

  return new GameEngine(state, alwaysBirths);
};

const counts = (engine: GameEngine): Record<string, number> => Object.fromEntries(
  Object.entries(engine.getState().species).map(([id, entry]) => [id, entry.count]),
);

describe('Birth Policy: Preserved', () => {
  it('keeps the starting ratio at every multiple of the starting population', () => {
    expect.assertions(8);
    const engine = makeEngine(START, true);
    for (let multiple = 2; multiple <= 9; multiple++) {
      engine.runTicks(GROWTH_INTERVAL_TICKS * 5);
      const now = counts(engine);
      expect(now).toMatchObject({ human: multiple, elf: multiple * 3, gnome: multiple });
    }
  });

  it('only adds people: no one dies and no species shrinks, on every birth', () => {
    expect.assertions(81);
    const engine = makeEngine(START, true);
    let before = counts(engine);
    for (let birth = 1; birth <= 40; birth++) {
      engine.runTicks(GROWTH_INTERVAL_TICKS);
      const after = counts(engine);
      const grew = Object.keys(after).filter((id) => after[id]! > before[id]!);
      const shrank = Object.keys(after).filter((id) => after[id]! < before[id]!);
      expect(shrank).toEqual([]);
      expect(grew.length).toBe(1);
      before = after;
    }
    expect(engine.getPopulation()).toBe(45);
  });

  it('picks without drawing from the random source', () => {
    expect.assertions(1);
    const picks = new Set<string | undefined>();
    for (let i = 0; i < 20; i++) {
      picks.add(pickPreservedBirthSpecies({ human: 1, elf: 3, gnome: 1 }, START));
    }
    expect(picks.size).toBe(1);
  });

  it('preserves other mixes, such as 2/1', () => {
    expect.assertions(1);
    const engine = makeEngine({ human: 2, elf: 1, gnome: 0 }, true);
    engine.runTicks(GROWTH_INTERVAL_TICKS * 3 * 4);
    expect(counts(engine)).toMatchObject({ human: 10, elf: 5, gnome: 0 });
  });

  it('ignores species that did not start with anyone', () => {
    expect.assertions(1);
    expect(pickPreservedBirthSpecies({ human: 5 }, { human: 5, gnome: 0 })).toBe('human');
  });

  it('is offered once three species are chooseable, before any are alive, and not on the Upgrades tab', () => {
    expect.assertions(7);
    const two = makeEngine({ human: 3, elf: 2, gnome: 0 }, false, 3);
    expect(two.isFaithBuyOffered(BUY)).toBe(false);
    expect(two.getFaithTabOptions().lineage).not.toContain(BUY);
    const three = makeEngine(START, false);
    const dnaOnly = makeEngine({ human: 5, elf: 0, gnome: 0 }, false);
    expect(dnaOnly.isFaithBuyOffered(BUY)).toBe(true);
    expect(getChooseableSpeciesState(dnaOnly.getState()).sort()).toEqual(['elf', 'gnome', 'human']);
    expect(BIRTH_POLICY_MIN_SPECIES).toBe(3);
    expect(three.getFaithTabOptions().lineage.slice(0, 2)).toEqual([BUY, lineageOptionId('strength')]);
    expect(three.getFaithTabOptions().upgrades).not.toContain(BUY);
  });

  it('can be bought once, for its cost, and only when offered', () => {
    expect.assertions(5);
    const locked = makeEngine({ human: 3, elf: 2, gnome: 0 }, false, 3);
    locked.getState().prestige.faithPower = 1000;
    expect(locked.purchaseFaithBuy(BUY)).toBe(false);
    const engine = makeEngine(START, false);
    engine.getState().prestige.faithPower = FAITH_BUYS[BUY].cost + 1;
    expect(engine.purchaseFaithBuy(BUY)).toBe(true);
    expect(engine.getState().prestige.faithPower).toBe(1);
    expect(engine.purchaseFaithBuy(BUY)).toBe(false);
    expect(engine.getFaithTabOptions().lineage).not.toContain(BUY);
  });
});

describe('Birth species draw', () => {
  it('weights newborns by the starting mix, not the current counts', () => {
    expect.assertions(2);
    const state = createTestWorld({ population: 3, maxPopulation: 1000 });
    state.species['human']!.count = 1;
    state.species['human']!.startingCount = 1;
    state.species['elf']!.count = 20;
    state.species['elf']!.startingCount = 1;
    state.species['gnome']!.count = 0;
    state.species['gnome']!.startingCount = 0;
    // Draws alternate: the birth roll always succeeds, and the species draw
    // lands past the first half of the starting weights.
    let draws = 0;
    const engine = new GameEngine(state, () => (draws++ % 2 === 0 ? 0 : 0.99));
    engine.runTicks(GROWTH_INTERVAL_TICKS * 3);
    const after = counts(engine);
    expect(after['gnome']).toBe(0);
    expect(after['elf']).toBeGreaterThan(20);
  });
});
