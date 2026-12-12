import { describe, expect, it } from 'vitest';
import GameEngine, { TICKS_PER_SECOND, RAW_INFLUENCE_MOD } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { DEFAULT_SPECIES_ID, NEUTRAL_STATS } from '../../data/species.js';
import { RESOURCES } from '../../data/resources.js';
import {
  CAPPED_INFLUENCE_BASE_BONUS,
  CAPPED_INFLUENCE_LEVEL_BONUS,
  devotionBuyKey,
  FAITH_BUYS,
} from '../../data/faithBuys.js';

const SKILL = 'faith_production_knowledge';

const woodWorld = (opts: { buy: boolean; levels?: number; capped?: boolean }): GameEngine => {
  const engine = new GameEngine(createTestWorld({
    workers: { lumberjack: 1 },
    species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
  }));
  const purchases = engine.getState().prestige.purchases;
  if (opts.buy) {purchases['production_influence'] = 1;}
  if (opts.levels) {purchases['capped_influence'] = opts.levels;}
  engine.getState().resources.wood = opts.capped ? engine.getMaxStorage('wood') : 0;

  return engine;
};

/** One tick's gain of production influence and of wood. */
const tickGains = (engine: GameEngine): { influence: number; wood: number } => {
  const before = { ...engine.getState().resources };
  engine.runTicks(1);
  const after = engine.getState().resources;

  return { influence: after.production_influence - before.production_influence, wood: after.wood - before.wood };
};

const woodFactor = RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD;

describe('Production Influence faith buy', () => {
  it('needs the faith production knowledge skill to be offered', () => {
    expect.assertions(3);
    const without = new GameEngine(createTestWorld({}));
    without.getState().prestige.faithPower = 100;
    expect(without.canAffordFaithBuy('production_influence')).toBe(false);
    const engine = new GameEngine(createTestWorld({ skills: [SKILL] }));
    engine.getState().prestige.faithPower = 100;
    expect(engine.canAffordFaithBuy('production_influence')).toBe(true);
    expect(engine.purchaseFaithBuy('production_influence')).toBe(true);
  });

  it('opens the capped levels, which end at their last cost', () => {
    expect.assertions(8);
    const engine = new GameEngine(createTestWorld({ skills: [SKILL] }));
    const levelCosts = FAITH_BUYS.capped_influence.levelCosts!;
    engine.getState().prestige.faithPower = 1000;
    expect(engine.canAffordFaithBuy('capped_influence')).toBe(true);
    for (const cost of levelCosts) {
      const before = engine.getState().prestige.faithPower;
      expect(engine.purchaseFaithBuy('capped_influence')).toBe(true);
      expect(before - engine.getState().prestige.faithPower).toBe(cost);
    }
    expect(engine.purchaseFaithBuy('capped_influence')).toBe(false);
  });
});

describe('Production influence co-generation', () => {
  it('without the buy, an uncapped resource pays no influence', () => {
    expect.assertions(1);
    expect(tickGains(woodWorld({ buy: false })).influence).toBe(0);
  });

  it('with the buy, production pays influence alongside the resource', () => {
    expect.assertions(2);
    const gains = tickGains(woodWorld({ buy: true }));
    expect(gains.wood).toBeGreaterThan(0);
    expect(gains.influence).toBeCloseTo(gains.wood * woodFactor);
  });

  it('a capped resource pays its production influence times the capped multiplier, and no overflow on top', () => {
    expect.assertions(1);
    const produced = tickGains(woodWorld({ buy: true })).wood;
    const gains = tickGains(woodWorld({ buy: true, capped: true }));
    expect(gains.influence).toBeCloseTo(produced * woodFactor * (1 + CAPPED_INFLUENCE_BASE_BONUS));
  });

  it('overflow pays the base capped bonus from the start, without the buy', () => {
    expect.assertions(1);
    const produced = tickGains(woodWorld({ buy: false })).wood;
    const gains = tickGains(woodWorld({ buy: false, capped: true }));
    expect(gains.influence).toBeCloseTo(produced * woodFactor * (1 + CAPPED_INFLUENCE_BASE_BONUS));
  });

  it('each Capped Influence level raises the capped multiplier', () => {
    expect.assertions(3);
    const produced = tickGains(woodWorld({ buy: true })).wood;
    for (const levels of [1, 2, 3]) {
      const gains = tickGains(woodWorld({ buy: true, levels, capped: true }));
      expect(gains.influence).toBeCloseTo(
        produced * woodFactor * (1 + CAPPED_INFLUENCE_BASE_BONUS + levels * CAPPED_INFLUENCE_LEVEL_BONUS),
      );
    }
  });

  it('Capped Influence levels raise the overflow multiplier without the buy too', () => {
    expect.assertions(1);
    const produced = tickGains(woodWorld({ buy: false })).wood;
    const gains = tickGains(woodWorld({ buy: false, levels: 3, capped: true }));
    expect(gains.influence).toBeCloseTo(
      produced * woodFactor * (1 + CAPPED_INFLUENCE_BASE_BONUS + 3 * CAPPED_INFLUENCE_LEVEL_BONUS),
    );
  });

  it('the rate panel agrees with the realized flow', () => {
    expect.assertions(1);
    const engine = woodWorld({ buy: true, levels: 1, capped: true });
    const perSecond = engine.getResourceRates().production_influence;
    expect(perSecond).toBeCloseTo(tickGains(engine).influence * TICKS_PER_SECOND);
  });
});

/** A world with one playwright and a theatre, plays at their cap or empty. */
const playsWorld = (opts: { levels?: number; capped: boolean }): GameEngine => {
  const engine = new GameEngine(createTestWorld({
    workers: { playwright: 1 },
    buildings: ['theatre'],
    researchedTechs: [RESOURCES.plays.unlocksTech],
    resources: { paper: 1000 },
    species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
  }));
  if (opts.levels) {engine.getState().prestige.purchases['capped_influence'] = opts.levels;}
  engine.getState().resources.plays = opts.capped ? engine.getMaxStorage('plays') : 0;

  return engine;
};

const culturalGain = (engine: GameEngine): number => {
  const before = engine.getState().resources.cultural_influence;
  engine.runTicks(1);

  return engine.getState().resources.cultural_influence - before;
};

describe('Capped co-producing sources', () => {
  it('plays at their cap pay cultural influence times the capped multiplier', () => {
    expect.assertions(2);
    const uncapped = culturalGain(playsWorld({ capped: false }));
    expect(uncapped).toBeGreaterThan(0);
    expect(culturalGain(playsWorld({ capped: true }))).toBeCloseTo(uncapped * (1 + CAPPED_INFLUENCE_BASE_BONUS));
  });

  it('Capped Influence levels raise the multiplier on capped plays', () => {
    expect.assertions(1);
    const uncapped = culturalGain(playsWorld({ capped: false }));
    expect(culturalGain(playsWorld({ levels: 3, capped: true }))).toBeCloseTo(
      uncapped * (1 + CAPPED_INFLUENCE_BASE_BONUS + 3 * CAPPED_INFLUENCE_LEVEL_BONUS),
    );
  });

  it('the rate panel agrees with the realized flow for capped plays', () => {
    expect.assertions(1);
    const engine = playsWorld({ levels: 1, capped: true });
    const perSecond = engine.getResourceRates().cultural_influence;
    expect(perSecond).toBeCloseTo(culturalGain(engine) * TICKS_PER_SECOND);
  });
});

describe('Capped multiplier with the monuments\' third-copy cap bonus', () => {
  const FORGE = 'temple_of_the_grand_forge';
  const UNKNOWN = 'monument_of_the_unknown';

  /** Wood world with three Forge copies and Forge Devotion 2, so the cap bonus is unlocked. */
  const forgeWoodWorld = (opts: { buy: boolean; levels?: number; capped: boolean }): GameEngine => {
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { [FORGE]: 3 },
    }));
    const purchases = engine.getState().prestige.purchases;
    purchases[devotionBuyKey(FORGE)] = 2;
    if (opts.buy) {purchases['production_influence'] = 1;}
    if (opts.levels) {purchases['capped_influence'] = opts.levels;}
    engine.getState().resources.wood = opts.capped ? engine.getMaxStorage('wood') : 0;

    return engine;
  };
  const woodCapBonus = (engine: GameEngine): number =>
    3 * Math.log10(engine.getMaxStorage('wood')) / TICKS_PER_SECOND;

  it('without the buy, capped overflow takes the multiplier and the cap bonus adds on top', () => {
    expect.assertions(1);
    const produced = tickGains(forgeWoodWorld({ buy: false, capped: false })).wood;
    const engine = forgeWoodWorld({ buy: false, levels: 2, capped: true });
    const mult = 1 + CAPPED_INFLUENCE_BASE_BONUS + 2 * CAPPED_INFLUENCE_LEVEL_BONUS;
    expect(tickGains(engine).influence).toBeCloseTo(produced * woodFactor * mult + woodCapBonus(engine));
  });

  it('with the buy, capped production takes the multiplier and the cap bonus once, with no overflow on top', () => {
    expect.assertions(1);
    const produced = tickGains(forgeWoodWorld({ buy: true, capped: false })).wood;
    const engine = forgeWoodWorld({ buy: true, levels: 3, capped: true });
    const mult = 1 + CAPPED_INFLUENCE_BASE_BONUS + 3 * CAPPED_INFLUENCE_LEVEL_BONUS;
    expect(tickGains(engine).influence).toBeCloseTo(produced * woodFactor * mult + woodCapBonus(engine));
  });

  it('with the buy, an uncapped resource earns neither the multiplier nor the cap bonus', () => {
    expect.assertions(2);
    const gains = tickGains(forgeWoodWorld({ buy: true, levels: 3, capped: false }));
    expect(gains.wood).toBeGreaterThan(0);
    expect(gains.influence).toBeCloseTo(gains.wood * woodFactor);
  });

  it('with the buy, the rate panel agrees with the realized flow', () => {
    expect.assertions(1);
    const engine = forgeWoodWorld({ buy: true, levels: 1, capped: true });
    const perSecond = engine.getResourceRates().production_influence;
    expect(perSecond).toBeCloseTo(tickGains(engine).influence * TICKS_PER_SECOND);
  });

  /** A philosopher world with three Temple of the Unknown copies and Scientific Devotion 2. */
  const discourseWorld = (capped: boolean): GameEngine => {
    const engine = new GameEngine(createTestWorld({
      workers: { philosopher: 1 },
      buildings: ['academia'],
      researchedTechs: [RESOURCES.discourse.unlocksTech],
      resources: { paper: 1000, clay: 1000 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { [UNKNOWN]: 3 },
    }));
    engine.getState().prestige.purchases[devotionBuyKey(UNKNOWN)] = 2;
    engine.getState().resources.discourse = capped ? engine.getMaxStorage('discourse') : 0;

    return engine;
  };
  const influenceGains = (engine: GameEngine): { cultural: number; scientific: number } => {
    const before = { ...engine.getState().resources };
    engine.runTicks(1);
    const after = engine.getState().resources;

    return {
      cultural: after.cultural_influence - before.cultural_influence,
      scientific: after.scientific_influence - before.scientific_influence,
    };
  };

  it('capped discourse takes the multiplier on both shares, and the cap bonus only on the share its monument reads', () => {
    expect.assertions(3);
    const uncapped = influenceGains(discourseWorld(false));
    expect(uncapped.scientific).toBeGreaterThan(0);
    const engine = discourseWorld(true);
    const capBonus = 3 * Math.log10(engine.getMaxStorage('discourse')) / TICKS_PER_SECOND;
    const capped = influenceGains(engine);
    const mult = 1 + CAPPED_INFLUENCE_BASE_BONUS;
    // No monument reads cultural influence, so its share takes the multiplier alone.
    expect(capped.cultural).toBeCloseTo(uncapped.cultural * mult);
    expect(capped.scientific).toBeCloseTo(uncapped.scientific * mult + capBonus);
  });
});
