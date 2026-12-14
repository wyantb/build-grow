import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import {
  SINGLE_YIELD_MAX_LEVEL,
  SINGLE_YIELD_RESOURCES,
  SINGLE_YIELD_STEP_BONUS,
  faithPurchaseDescription,
  faithPurchaseName,
  isRepeatableFaithPurchase,
  singleYieldBuyKey,
  singleYieldCost,
  singleYieldMultiplier,
} from '../../data/faithBuys.js';
import { RESOURCES } from '../../data/resources.js';
import { DEFAULT_SPECIES_ID, SPECIES } from '../../data/species.js';
import { createTestWorld } from './testWorld.js';

const HUMAN_BASE_STATS = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!.baseStats;

const worldWithFaith = (faith: number, discovered: string[] = []): GameEngine => {
  const engine = new GameEngine(createTestWorld({
    workers: { lumberjack: 1 },
    species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
  }));
  engine.getState().prestige.faithPower = faith;
  engine.getState().prestige.discoveredTechnologies = discovered;

  return engine;
};

const totalCost = (): number => {
  let total = 0;
  for (let level = 0; level < SINGLE_YIELD_MAX_LEVEL; level++) {total += singleYieldCost(level);}

  return total;
};

describe('Single Yield multiplier', () => {
  it('adds the step bonus per level and doubles the whole boost at the top level', () => {
    expect.assertions(SINGLE_YIELD_MAX_LEVEL + 1);
    expect(singleYieldMultiplier(0)).toBe(1);
    for (let level = 1; level < SINGLE_YIELD_MAX_LEVEL; level++) {
      expect(singleYieldMultiplier(level)).toBeCloseTo(1 + level * SINGLE_YIELD_STEP_BONUS);
    }
    expect(singleYieldMultiplier(SINGLE_YIELD_MAX_LEVEL))
      .toBeCloseTo(1 + 2 * SINGLE_YIELD_MAX_LEVEL * SINGLE_YIELD_STEP_BONUS);
  });

  it('prices every level the same, and a maxed resource at nothing', () => {
    expect.assertions(2);
    const levels = Array.from({ length: SINGLE_YIELD_MAX_LEVEL }, (_, level) => level);
    expect(levels.every((level) => singleYieldCost(level) === singleYieldCost(0))).toBe(true);
    expect(singleYieldCost(SINGLE_YIELD_MAX_LEVEL)).toBe(0);
  });
});

describe('Single Yield buys', () => {
  it('buys levels in order, deducting each cost and recording the ledger key', () => {
    expect.assertions(4);
    const engine = worldWithFaith(totalCost());
    for (let i = 0; i < SINGLE_YIELD_MAX_LEVEL; i++) {
      engine.purchaseSingleYield('wood');
    }
    expect(engine.getSingleYieldLevel('wood')).toBe(SINGLE_YIELD_MAX_LEVEL);
    expect(engine.getState().prestige.faithPower).toBe(0);
    expect(engine.getState().prestige.purchases[singleYieldBuyKey('wood')]).toBe(SINGLE_YIELD_MAX_LEVEL);
    expect(engine.getSingleYieldLevel('stone')).toBe(0);
  });

  it('refuses a buy past the max level, without spending', () => {
    expect.assertions(3);
    const engine = worldWithFaith(totalCost() + 100);
    for (let i = 0; i < SINGLE_YIELD_MAX_LEVEL; i++) {engine.purchaseSingleYield('wood');}
    expect(engine.canAffordSingleYield('wood')).toBe(false);
    expect(engine.purchaseSingleYield('wood')).toBe(false);
    expect(engine.getState().prestige.faithPower).toBe(100);
  });

  it('refuses an unaffordable buy and a resource that is not raw', () => {
    expect.assertions(4);
    const poor = worldWithFaith(singleYieldCost(0) - 1);
    expect(poor.canAffordSingleYield('wood')).toBe(false);
    expect(poor.purchaseSingleYield('wood')).toBe(false);
    const rich = worldWithFaith(1000);
    expect(rich.purchaseSingleYield('bronze')).toBe(false);
    expect(rich.getState().prestige.faithPower).toBe(1000);
  });

  it('has a name, a description and a count shown from the first buy', () => {
    expect.assertions(3);
    const key = singleYieldBuyKey('wood');
    expect(faithPurchaseName(key)).toContain(RESOURCES.wood.name);
    expect(faithPurchaseDescription(key, 1)).not.toBe('');
    expect(isRepeatableFaithPurchase(key)).toBe(true);
  });
});

describe('Single Yield discovery', () => {
  it('lists only raw resources, and only those ever discovered', () => {
    expect.assertions(3);
    const gated = SINGLE_YIELD_RESOURCES.find((r) => RESOURCES[r].unlocksTech);
    expect(gated).toBeDefined();
    const none = worldWithFaith(0, []).getSingleYieldDiscoveredResources();
    expect(none).not.toContain(gated);
    const all = worldWithFaith(0, [RESOURCES[gated!].unlocksTech!]).getSingleYieldDiscoveredResources();
    expect(all).toContain(gated);
  });

  it('lists techless raw resources from the start, and never a non-raw one', () => {
    expect.assertions(2);
    const listed = worldWithFaith(0, []).getSingleYieldDiscoveredResources();
    const techless = SINGLE_YIELD_RESOURCES.filter((r) => !RESOURCES[r].unlocksTech && !('revealedByTech' in RESOURCES[r]));
    expect(techless.every((r) => listed.includes(r))).toBe(true);
    expect(listed.every((r) => RESOURCES[r].category === 'rawMaterial')).toBe(true);
  });
});

describe('Single Yield production', () => {
  it('boosts only the chosen resource in the realized tick flow', () => {
    expect.assertions(2);
    const base = worldWithFaith(0);
    const boosted = worldWithFaith(0);
    boosted.getState().prestige.purchases[singleYieldBuyKey('wood')] = SINGLE_YIELD_MAX_LEVEL;
    const baseBefore = base.getState().resources.wood;
    const boostedBefore = boosted.getState().resources.wood;
    base.runTicks(1);
    boosted.runTicks(1);
    const baseGain = base.getState().resources.wood - baseBefore;
    const boostedGain = boosted.getState().resources.wood - boostedBefore;
    expect(boostedGain).toBeCloseTo(baseGain * singleYieldMultiplier(SINGLE_YIELD_MAX_LEVEL), 5);
    expect(boosted.getState().resources.stone).toBe(base.getState().resources.stone);
  });

  it('stacks multiplicatively with Yield', () => {
    expect.assertions(1);
    const base = worldWithFaith(0);
    const boosted = worldWithFaith(0);
    boosted.getState().prestige.purchases['yield'] = 2;
    boosted.getState().prestige.purchases[singleYieldBuyKey('wood')] = 1;
    const before = base.getTickRates().wood;
    expect(boosted.getTickRates().wood)
      .toBeCloseTo(before * 1.1 * singleYieldMultiplier(1));
  });
});
