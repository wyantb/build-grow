import { describe, expect, it } from 'vitest';
import { serializeState, deserializePayload } from '../saveSystem.js';
import GameEngine, { TICKS_PER_SECOND, REBIRTH_SPRING_DAY_TIME, SCIENTIFIC_INFLUENCE_FACTOR, RAW_INFLUENCE_MOD } from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import { createTestWorld } from './testWorld.js';
import { DEFAULT_SPECIES_ID, NEUTRAL_STATS, SPECIES } from '../../data/species.js';
import { RESOURCES } from '../../data/resources.js';
import { JOBS } from '../../data/jobs.js';
import { INFLUENCE_HISTORY_DEPTH, VILLAGE_INFLUENCE_MULTIPLIER, WI_ACCRUAL_LOG_BASE, WI_TEMPLE_BOOST_DIVISOR, WI_TEMPLE_BOOST_LOG_BASE } from '../../data/monuments.js';
import { devotionBuyKey } from '../../data/faithBuys.js';
import { CAPPED_INFLUENCE_BASE_BONUS } from '../../data/faithBuys.js';
import { isJobTempleBoostable } from '../engineLogic.js';

/** What a capped resource's overflow influence is multiplied by before any Capped Influence buy. */
const CAPPED_BONUS = 1 + CAPPED_INFLUENCE_BASE_BONUS;

/** One temple boost slot's bonus at a WI(1) of 10000 (log10 = 4). */
const STEP_10K = 4 / WI_TEMPLE_BOOST_DIVISOR;

const HUMAN_BASE_STATS = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!.baseStats;

// A world that can rebirth: an Observatory is built, astronomy is researched,
// a village is friendly, and the clock is past the Spring-day-14 gate.
const rebirthableWorld = (): GameEngine =>
  new GameEngine(createTestWorld({
    buildings: ['observatory'],
    monuments: { temple_of_the_grand_forge: 1 },
    researchedTechs: ['astronomy'],
    friendlyVillages: 1,
    gameTime: REBIRTH_SPRING_DAY_TIME,
    species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
  }));

describe('World Influence — derived value', () => {

  it('is the live sum of cultural + production + scientific influence', () => {
    expect.assertions(1);
    const engine = rebirthableWorld();
    const r = engine.getState().resources;
    r.cultural_influence = 10;
    r.production_influence = 20;
    r.scientific_influence = 12;
    expect(engine.getWorldInfluence()).toBe(42);
  });
});

const FORGE = 'temple_of_the_grand_forge';
const PROD = 'production_influence';

// The Forge's slot is 1: accrual log10, production log10. 10000 -> log10 = 4.
// `devotion` is the Monument Devotion level owned; the default unlocks both gates.
const forgeEngine = (copies: number, productionHistory: number[] = [10000], devotion = 2): GameEngine => {
  const engine = new GameEngine(createTestWorld({ monuments: { [FORGE]: copies } }));
  engine.getState().prestige.influenceHistory = { [PROD]: productionHistory };
  engine.getState().prestige.purchases[devotionBuyKey(FORGE)] = devotion;

  return engine;
};

describe('Temple boost', () => {
  /** A Forge world with one lumberjack, the history and the Devotion level given. */
  const lumberWorld = (copies: number, devotion = 1, history: number[] = [10000]): GameEngine => {
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      buildings: ['lumberjack'],
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { [FORGE]: copies },
    }));
    engine.getState().prestige.purchases[devotionBuyKey(FORGE)] = devotion;
    engine.getState().prestige.influenceHistory = { [PROD]: history };

    return engine;
  };

  it('has no slots without Devotion level 1 or without a finished copy', () => {
    expect.assertions(3);
    expect(lumberWorld(2, 0).getTempleBoostSlots()).toEqual([]);
    expect(lumberWorld(0, 1).getTempleBoostSlots()).toEqual([]);
    expect(lumberWorld(0, 1).getTempleBoostSlots()).toEqual([]);
  });

  it('shows the Temple Boost column once a Devotion that unlocks it is owned, built or not', () => {
    expect.assertions(2);
    expect(lumberWorld(0, 1).hasAnyTempleBoostDevotion()).toBe(true);
    expect(lumberWorld(1, 0).hasAnyTempleBoostDevotion()).toBe(false);
  });

  it('gives one slot per finished copy, from the first, at 1 + log10(WI)/WI_TEMPLE_BOOST_DIVISOR', () => {
    expect.assertions(2);
    const slots = lumberWorld(2).getTempleBoostSlots();
    expect(slots.map((slot) => [slot.slot, slot.jobId])).toEqual([[0, null], [1, null]]);
    expect(slots[0]?.factor).toBeCloseTo(1 + STEP_10K);
  });

  it('multiplies only the assigned job, in the tick and the rate panel', () => {
    expect.assertions(4);
    const base = lumberWorld(1);
    const boosted = lumberWorld(1);
    expect(boosted.setTempleBoost(FORGE, 0, 'lumberjack')).toBe(true);
    expect(boosted.getJobTempleBoost('lumberjack')).toBeCloseTo(1 + STEP_10K);
    expect(boosted.getTickRates().wood).toBeCloseTo(base.getTickRates().wood * (1 + STEP_10K));

    const baseBefore = base.getState().resources.wood;
    const boostedBefore = boosted.getState().resources.wood;
    base.runTicks(1);
    boosted.runTicks(1);
    expect(boosted.getState().resources.wood - boostedBefore)
      .toBeCloseTo((base.getState().resources.wood - baseBefore) * (1 + STEP_10K));
  });

  it('is x1 with no history that far back', () => {
    expect.assertions(1);
    expect(lumberWorld(1, 1, []).getTempleBoostSlots()[0]?.factor).toBe(1);
  });

  it('holds one slot per job: assigning a second moves the first back to unassigned', () => {
    expect.assertions(3);
    const engine = lumberWorld(2);
    engine.setTempleBoost(FORGE, 0, 'lumberjack');
    engine.setTempleBoost(FORGE, 1, 'lumberjack');
    expect(engine.getTempleBoostSlots().map((slot) => slot.jobId)).toEqual([null, 'lumberjack']);
    expect(engine.getJobTempleBoost('lumberjack')).toBeCloseTo(1 + STEP_10K);
    expect(engine.getUnassignedTempleBoostCount()).toBe(1);
  });

  it('counts only usable, unassigned slots as available', () => {
    expect.assertions(4);
    expect(lumberWorld(0, 1).getUnassignedTempleBoostCount()).toBe(0);
    expect(lumberWorld(1, 0).getUnassignedTempleBoostCount()).toBe(0);
    const engine = lumberWorld(2);
    expect(engine.getUnassignedTempleBoostCount()).toBe(2);
    engine.setTempleBoost(FORGE, 0, 'lumberjack');
    expect(engine.getUnassignedTempleBoostCount()).toBe(1);
  });

  it('counts a slot held by a job with no row this loop as available, and keeps its assignment', () => {
    expect.assertions(4);
    const engine = lumberWorld(1);
    engine.getState().prestige.templeBoostTargets = { [FORGE]: ['steam_fitter'] };
    expect(engine.getTempleBoostSlots()[0]?.locked).toBe(true);
    expect(engine.getUnassignedTempleBoostCount()).toBe(1);
    expect(engine.getTempleBoostSlots()[0]?.jobId).toBe('steam_fitter');
    engine.setTempleBoost(FORGE, 0, 'lumberjack');
    expect(engine.getUnassignedTempleBoostCount()).toBe(0);
  });

  it('counts a job as temple boosted only while it holds a slot in effect', () => {
    expect.assertions(4);
    const engine = lumberWorld(1);
    expect(engine.isJobTempleBoosted('lumberjack')).toBe(false);
    engine.setTempleBoost(FORGE, 0, 'lumberjack');
    expect(engine.isJobTempleBoosted('lumberjack')).toBe(true);
    expect(engine.isJobTempleBoosted('quarrier')).toBe(false);
    engine.setTempleBoost(FORGE, 0, null);
    expect(engine.isJobTempleBoosted('lumberjack')).toBe(false);
  });

  it('can be unassigned', () => {
    expect.assertions(2);
    const engine = lumberWorld(1);
    engine.setTempleBoost(FORGE, 0, 'lumberjack');
    expect(engine.setTempleBoost(FORGE, 0, null)).toBe(true);
    expect(engine.getJobTempleBoost('lumberjack')).toBe(1);
  });

  it('refuses a pure booster job and a slot that does not exist', () => {
    expect.assertions(3);
    const engine = lumberWorld(1);
    expect(isJobTempleBoostable('librarian')).toBe(false);
    expect(engine.setTempleBoost(FORGE, 0, 'librarian')).toBe(false);
    expect(engine.setTempleBoost(FORGE, 1, 'lumberjack')).toBe(false);
  });

  it('refuses both infusers, and ignores a saved slot on them', () => {
    expect.assertions(8);
    const engine = lumberWorld(2);
    const infusers = ['infuser', 'steel_infuser'];
    for (const jobId of infusers) {
      expect(isJobTempleBoostable(jobId)).toBe(false);
      expect(engine.setTempleBoost(FORGE, 0, jobId)).toBe(false);
    }
    engine.getState().prestige.templeBoostTargets[FORGE] = infusers;
    for (const jobId of infusers) {
      expect(engine.getJobTempleBoost(jobId)).toBe(1);
    }
    expect(engine.getTempleBoostSlots().map((slot) => slot.jobId)).toEqual([null, null]);
    expect(engine.getUnassignedTempleBoostCount()).toBe(2);
  });

  it('refuses the shaman and the crystallizer, and ignores a saved slot on them', () => {
    expect.assertions(8);
    const engine = lumberWorld(2);
    for (const jobId of ['shaman', 'crystallizer']) {
      expect(isJobTempleBoostable(jobId)).toBe(false);
      expect(engine.setTempleBoost(FORGE, 0, jobId)).toBe(false);
    }
    engine.getState().prestige.templeBoostTargets[FORGE] = ['shaman', 'crystallizer'];
    expect(engine.getJobTempleBoost('shaman')).toBe(1);
    expect(engine.getJobTempleBoost('crystallizer')).toBe(1);
    expect(engine.getTempleBoostSlots().map((slot) => slot.jobId)).toEqual([null, null]);
    expect(engine.getUnassignedTempleBoostCount()).toBe(2);
  });

  it('stops boosting when the Devotion level is missing', () => {
    expect.assertions(1);
    const engine = lumberWorld(1);
    engine.setTempleBoost(FORGE, 0, 'lumberjack');
    engine.getState().prestige.purchases[devotionBuyKey(FORGE)] = 0;
    expect(engine.getJobTempleBoost('lumberjack')).toBe(1);
  });

  it('keeps its assignment through a rebirth and the save payload, so a rebuilt copy boosts the same job', () => {
    expect.assertions(3);
    const engine = rebirthableWorld();
    engine.getState().prestige.purchases[devotionBuyKey(FORGE)] = 1;
    expect(engine.setTempleBoost(FORGE, 0, 'lumberjack')).toBe(true);

    engine.beginRebirth();
    engine.confirmRebirth();
    expect(engine.getState().prestige.templeBoostTargets).toEqual({ [FORGE]: ['lumberjack'] });

    const loaded = deserializePayload(serializeState(engine.getState()));
    loaded.monuments[FORGE] = { completed: 1, progress: 0, building: false };
    expect(new GameEngine(loaded).getTempleBoostSlots().map((slot) => slot.jobId)).toEqual(['lumberjack']);
  });
});

describe('World Influence — accrual multiplier', () => {
  it('is x1 with no rebirth history', () => {
    expect.assertions(1);
    expect(rebirthableWorld().getInfluenceAccrualMultiplier()).toBe(1);
  });

  it('is locked (x1) until the first copy is finished', () => {
    expect.assertions(1);
    expect(forgeEngine(0).getInfluenceAccrualMultiplier()).toBe(1);
  });

  it('the first copy grants log10 of the latest production snapshot', () => {
    expect.assertions(1);
    // WI = 1000 -> log10 = 3
    expect(forgeEngine(1, [1000]).getInfluenceAccrualMultiplier()).toBeCloseTo(3);
  });

  it('does not grow with more copies', () => {
    expect.assertions(1);
    expect(forgeEngine(3, [1000]).getInfluenceAccrualMultiplier()).toBeCloseTo(3);
  });

  it('reads only its own type but applies to every type: other snapshots do not matter', () => {
    expect.assertions(1);
    const engine = forgeEngine(1, [1000]);
    engine.getState().prestige.influenceHistory = { [PROD]: [1000], scientific_influence: [1e9] };
    expect(engine.getInfluenceAccrualMultiplier()).toBeCloseTo(3);
  });

  it('clamps to >= 1 so a low-influence birth does not reduce accrual', () => {
    expect.assertions(1);
    expect(forgeEngine(1, [1]).getInfluenceAccrualMultiplier()).toBe(1);
  });
});

describe('World Influence — cap bonus', () => {
  const woodWorld = (copies: number, history?: number[], devotion = 2): GameEngine => {
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { [FORGE]: copies },
    }));
    engine.getState().prestige.purchases[devotionBuyKey(FORGE)] = devotion;
    if (history) {engine.getState().prestige.influenceHistory = { [PROD]: history };}
    engine.getState().resources.wood = engine.getMaxStorage('wood');

    return engine;
  };
  const woodOverflowInfluence = RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD * CAPPED_BONUS;
  const perTickBonus = (engine: GameEngine, copies: number): number =>
    copies * Math.log10(engine.getMaxStorage('wood')) / TICKS_PER_SECOND;

  const gain = (engine: GameEngine): number => {
    const before = engine.getState().resources.production_influence;
    engine.runTicks(1);

    return engine.getState().resources.production_influence - before;
  };

  it('is locked behind the third finished copy', () => {
    expect.assertions(2);
    expect(gain(woodWorld(1))).toBeCloseTo(woodOverflowInfluence);
    expect(gain(woodWorld(2))).toBeCloseTo(woodOverflowInfluence);
  });

  it('is locked behind Forge Devotion level 2, however many copies stand', () => {
    expect.assertions(2);
    expect(gain(woodWorld(4, undefined, 0))).toBeCloseTo(woodOverflowInfluence);
    expect(gain(woodWorld(4, undefined, 1))).toBeCloseTo(woodOverflowInfluence);
  });

  it('the third copy adds copies x log10(cap) per second for a capped resource', () => {
    expect.assertions(1);
    const engine = woodWorld(3);
    expect(gain(engine)).toBeCloseTo(woodOverflowInfluence + perTickBonus(engine, 3));
  });

  it('grows with the copy count', () => {
    expect.assertions(1);
    const engine = woodWorld(4);
    expect(gain(engine)).toBeCloseTo(woodOverflowInfluence + perTickBonus(engine, 4));
  });

  it('needs no rebirth history', () => {
    expect.assertions(2);
    expect(forgeEngine(3, []).getInfluenceAccrualMultiplier()).toBe(1);
    const engine = woodWorld(3);
    expect(gain(engine)).toBeGreaterThan(woodOverflowInfluence);
  });

  it('stacks multiplicatively with the accrual multiplier', () => {
    expect.assertions(2);
    const engine = woodWorld(3, [100000]); // accrual x5
    expect(engine.getInfluenceAccrualMultiplier()).toBeCloseTo(5);
    const expected = (woodOverflowInfluence + perTickBonus(engine, 3)) * 5;
    expect(gain(engine)).toBeCloseTo(expected);
  });

  it('pays nothing for a resource that is not capped', () => {
    expect.assertions(1);
    const engine = woodWorld(3);
    engine.getState().resources.wood = 0;
    expect(gain(engine)).toBe(0);
  });

  it('only counts copies of a monument that reads the influence it feeds', () => {
    expect.assertions(1);
    // The Forge reads production influence, so research (scientific) is untouched.
    const engine = new GameEngine(createTestWorld({
      population: 5,
      maxPopulation: 5,
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { [FORGE]: 3 },
    }));
    engine.getState().prestige.purchases[devotionBuyKey(FORGE)] = 2;
    engine.getState().resources.research = engine.getMaxStorage('research');
    const siBefore = engine.getState().resources.scientific_influence;
    engine.runTicks(1);

    const human = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!;
    expect(engine.getState().resources.scientific_influence - siBefore)
      .toBeCloseTo(human.baseResearch * 5 * SCIENTIFIC_INFLUENCE_FACTOR * CAPPED_BONUS);
  });

  it('the rate panel agrees with the realized flow', () => {
    expect.assertions(1);
    const engine = woodWorld(3, [100000]);
    const perSecond = engine.getResourceRates().production_influence;
    const realized = gain(engine) * TICKS_PER_SECOND;
    expect(perSecond).toBeCloseTo(realized);
  });
});

describe('World Influence — village multiplier', () => {
  const villageEngine = (friendlyVillages: number): GameEngine =>
    new GameEngine(createTestWorld({ population: 4, friendlyVillages }));

  it('is x1 with no friendly village or only the first', () => {
    expect.assertions(2);
    expect(villageEngine(0).getInfluenceAccrualMultiplier()).toBe(1);
    expect(villageEngine(1).getInfluenceAccrualMultiplier()).toBe(1);
  });

  it('compounds by VILLAGE_INFLUENCE_MULTIPLIER for each friendly village after the first', () => {
    expect.assertions(2);
    expect(villageEngine(2).getInfluenceAccrualMultiplier()).toBeCloseTo(VILLAGE_INFLUENCE_MULTIPLIER);
    expect(villageEngine(3).getInfluenceAccrualMultiplier()).toBeCloseTo(VILLAGE_INFLUENCE_MULTIPLIER ** 2);
  });

  it('stacks multiplicatively with the monuments\' accrual factors', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({ population: 4, friendlyVillages: 2, monuments: { [FORGE]: 1 } }));
    engine.getState().prestige.influenceHistory = { [PROD]: [1000] }; // x3
    expect(engine.getInfluenceAccrualMultiplier()).toBeCloseTo(3 * VILLAGE_INFLUENCE_MULTIPLIER);
  });
});

describe('World Influence — each monument reads its own loop back', () => {
  const UNKNOWN = 'monument_of_the_unknown';
  const SCI = 'scientific_influence';

  it('the Unknown reads WI(2), the loop before the latest', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({ population: 4, monuments: { [UNKNOWN]: 1 } }));
    engine.getState().prestige.influenceHistory = { [SCI]: [1e9, 1000] };
    const effect = engine.getWiSlotEffects().find((e) => e.monumentId === UNKNOWN);
    expect(effect?.wi).toBe(1000);
    expect(engine.getInfluenceAccrualMultiplier()).toBeCloseTo(3);
  });

  it('the Unknown grants nothing with only one loop of history', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({ population: 4, monuments: { [UNKNOWN]: 1 } }));
    engine.getState().prestige.influenceHistory = { [SCI]: [1e9] };
    expect(engine.getInfluenceAccrualMultiplier()).toBe(1);
  });
});

describe('World Influence — slot effects', () => {
  it('reports each slot with its log bases, unlocks and terms', () => {
    expect.assertions(4);
    const [effect] = forgeEngine(3, [10000]).getWiSlotEffects();
    expect(effect).toMatchObject({
      monumentId: FORGE,
      influenceType: PROD,
      copies: 3,
      devotionLevel: 2,
      wi: 10000,
      accrualBase: 10,
      accrualUnlocked: true,
      capBonusUnlocked: true,
      capBonusCopies: 3,
      templeBoostBase: 10,
      templeBoostUnlocked: true,
      templeBoostSlots: 3,
    });
    expect(effect?.accrualFactor).toBeCloseTo(4);
    expect(effect?.templeBoostFactor).toBeCloseTo(1 + STEP_10K);
    expect(effect?.templeBoostSlots).toBe(3);
  });

  it('uses log10 for both effects', () => {
    expect.assertions(2);
    expect(WI_ACCRUAL_LOG_BASE).toBe(10);
    expect(WI_TEMPLE_BOOST_LOG_BASE).toBe(10);
  });
});

describe('World Influence — accrual from overflow', () => {
  it('converts saturated raw-material overflow into production influence', () => {
    expect.assertions(3);
    // A lumberjack producing wood past the wood cap accrues production
    // influence: overflow * wood.baseFactor * accrualMult. With no history
    // the accrual multiplier is x1. World Influence (the derived sum) rises
    // by the same amount.
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      resources: { wood: 750 }, // at the cap
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const piBefore = engine.getState().resources.production_influence;
    const wiBefore = engine.getWorldInfluence();
    engine.runTicks(1);

    // Lumberjack produces 1.0 wood/tick (neutral stats). All of it overflows
    // the 750 cap, so influence = 1.0 * 0.45 = 0.45.
    expect(engine.getState().resources.production_influence - piBefore)
      .toBeCloseTo(1.0 * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD) * CAPPED_BONUS);
    expect(engine.getWorldInfluence() - wiBefore)
      .toBeCloseTo(1.0 * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD) * CAPPED_BONUS);
    // And the wood itself is clamped back to the cap.
    expect(engine.getState().resources.wood).toBeLessThanOrEqual(750);
  });

  it('does not accrue from a resource that was not produced this tick', () => {
    expect.assertions(3);
    // Wood sitting above a lowered cap, but no lumberjack working: no
    // production, so no influence accrues (the excess is just clamped away).
    const engine = new GameEngine(createTestWorld({
      workers: {},
      resources: { wood: 800 }, // above the 750 cap, but nothing produces it
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const piBefore = engine.getState().resources.production_influence;
    const wiBefore = engine.getWorldInfluence();
    engine.runTicks(1);

    expect(engine.getState().resources.production_influence).toBe(piBefore);
    expect(engine.getWorldInfluence()).toBe(wiBefore);
    expect(engine.getState().resources.wood).toBe(engine.getMaxStorage('wood'));
  });

  it('converts saturated research overflow into scientific influence at the SCIENTIFIC_INFLUENCE_FACTOR rate', () => {
    expect.assertions(2);
    // Research is generated per-person. Park the research store at its cap
    // (200) with a population that generates research this tick; the
    // overflow becomes scientific influence at SCIENTIFIC_INFLUENCE_FACTOR per unit.
    const engine = new GameEngine(createTestWorld({
      population: 5,
      maxPopulation: 5,
      resources: { research: 200 }, // at the cap
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const siBefore = engine.getState().resources.scientific_influence;
    const wiBefore = engine.getWorldInfluence();
    engine.runTicks(1);

    // Each human generates baseResearch per tick; all of it overflows the
    // 200 cap, so influence += overflow * SCIENTIFIC_INFLUENCE_FACTOR.
    const human = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!;
    const overflow = human.baseResearch * 5;
    expect(engine.getState().resources.scientific_influence - siBefore)
      .toBeCloseTo(overflow * SCIENTIFIC_INFLUENCE_FACTOR * CAPPED_BONUS);
    expect(engine.getWorldInfluence() - wiBefore)
      .toBeCloseTo(overflow * SCIENTIFIC_INFLUENCE_FACTOR * CAPPED_BONUS);
  });

  it('scales production-influence accrual by the Forge\'s accrual multiplier', () => {
    expect.assertions(4);
    // One Forge copy: accrual x log10(WI). No temple boost is assigned, so
    // the overflow is the plain wood rate.
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      resources: { wood: 750 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { [FORGE]: 1 },
    }));
    engine.getState().prestige.influenceHistory = { [PROD]: [100000] }; // log10 = 5
    // The monument adds storage, so park wood at the engine's own cap.
    engine.getState().resources.wood = engine.getMaxStorage('wood');
    const accrualMult = engine.getInfluenceAccrualMultiplier();
    expect(accrualMult).toBeCloseTo(5);
    expect(engine.getJobTempleBoost('lumberjack')).toBe(1);
    const piBefore = engine.getState().resources.production_influence;
    const wiBefore = engine.getWorldInfluence();
    engine.runTicks(1);

    const expected = 1.0 * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD) * CAPPED_BONUS * accrualMult;
    expect(engine.getState().resources.production_influence - piBefore).toBeCloseTo(expected);
    expect(engine.getWorldInfluence() - wiBefore).toBeCloseTo(expected);
  });

  it('scales scientific accrual too: the effect is universal', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      population: 5,
      maxPopulation: 5,
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { [FORGE]: 1 },
    }));
    engine.getState().prestige.influenceHistory = { [PROD]: [100000] }; // x5
    engine.getState().resources.research = engine.getMaxStorage('research');
    const siBefore = engine.getState().resources.scientific_influence;
    engine.runTicks(1);

    const human = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!;
    expect(engine.getState().resources.scientific_influence - siBefore)
      .toBeCloseTo(human.baseResearch * 5 * SCIENTIFIC_INFLUENCE_FACTOR * CAPPED_BONUS * 5);
  });
});

describe('World Influence — history snapshot at rebirth', () => {
  it('snapshots each influence into its own ring at confirmRebirth', () => {
    expect.assertions(4);
    const engine = rebirthableWorld();
    const r = engine.getState().resources;
    r.cultural_influence = 1000;
    r.production_influence = 200;
    r.scientific_influence = 34;
    r.aetheric_influence = 5;
    expect(engine.getInfluenceHistory()).toEqual({});

    engine.beginRebirth();
    expect(engine.getState().pendingRebirth?.influenceSnapshot).toEqual({
      cultural_influence: 1000,
      production_influence: 200,
      scientific_influence: 34,
      aetheric_influence: 5,
    });
    engine.confirmRebirth();

    expect(engine.getInfluenceHistory()).toEqual({
      cultural_influence: [1000],
      production_influence: [200],
      scientific_influence: [34],
      aetheric_influence: [5],
    });
    // The new world's influence components reset to 0, so the derived sum is 0.
    expect(engine.getWorldInfluence()).toBe(0);
  });

  it('keeps the most recent snapshots per type, INFLUENCE_HISTORY_DEPTH deep', () => {
    expect.assertions(2);
    // Each rebirth produces a fresh world, so the test builds a fresh
    // rebirthable engine per rebirth and carries the ledger across, the
    // same way a save/reload does.
    let history: Record<string, number[]> = {};

    const rebirth = (wi: number): void => {
      const engine = rebirthableWorld();
      engine.getState().prestige.influenceHistory = history;
      engine.getState().resources.production_influence = wi;
      engine.beginRebirth();
      engine.confirmRebirth();
      history = engine.getInfluenceHistory();
    };

    rebirth(100);
    expect(history[PROD]).toEqual([100]);

    // One loop more than the ring holds: the oldest (100) falls off.
    const later = Array.from({ length: INFLUENCE_HISTORY_DEPTH }, (_, i) => 200 + (i * 100));
    for (const wi of later) {rebirth(wi);}
    expect(history[PROD]).toEqual([...later].reverse());
  });

  it('the current birth does not boost the current birth (boost reads history, not live)', () => {
    expect.assertions(1);
    const engine = rebirthableWorld();
    // A huge live derived influence, but no history yet.
    engine.getState().resources.production_influence = 999999;
    // No history yet → accrual is x1 despite a huge live influence.
    expect(engine.getInfluenceAccrualMultiplier()).toBe(1);
  });
});

describe('World Influence — rate path agreement', () => {
  it('the production_influence rate accounts for species food consumption', () => {
    expect.assertions(4);
    // Food is at its cap and farmers produce it, so without species
    // consumption the rate panel would project a food overflow and report
    // production influence accruing. But a large population eats the
    // surplus: the tick subtracts species food consumption before measuring
    // overflow, so nothing actually accrues. The rate panel must agree —
    // before the fix it ignored species consumption and reported a phantom
    // positive production_influence rate.
    const world = createTestWorld({
      population: 40,
      maxPopulation: 100,
      workers: { farmer: 5 },
      resources: { food: createInitialState().cityCenter.storage.food }, // at the cap
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    });
    const engine = new GameEngine(world);
    const cap = engine.getMaxStorage('food');

    // Sanity: food is pinned at the cap and farmers are working.
    expect(engine.getState().resources.food).toBe(cap);
    const rates = engine.getResourceRates();
    expect(rates.food).not.toBe(0);

    // The rate panel must report zero production_influence accrual,
    // because species consumption drains the food back below the cap each
    // tick — there is no overflow to convert, so no phantom rate is reported.
    expect(rates.production_influence).toBe(0);

    // And the realized flow agrees: running ticks accrues nothing.
    const piBefore = engine.getState().resources.production_influence;
    engine.runTicks(10);
    expect(engine.getState().resources.production_influence).toBe(piBefore);
  });

  it('the production_influence rate still reports food overflow when consumption is absent', () => {
    expect.assertions(2);
    // The mirror case: food at the cap, farmers producing, but a population
    // small enough that consumption does not eat the surplus. The rate panel
    // must report the overflow-based production influence, and it must agree
    // with the realized accrual. This guards against the fix over-correcting
    // and zeroing out legitimate food overflow.
    const world = createTestWorld({
      population: 5,
      maxPopulation: 50,
      workers: { farmer: 5 },
      resources: { food: createInitialState().cityCenter.storage.food }, // at the cap
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    });
    const engine = new GameEngine(world);

    const rates = engine.getResourceRates();
    // 5 farmers (neutral) produce food past the cap; the small population
    // eats only 0.125/tick of it, so the net overflow is positive and the
    // rate panel reports production influence > 0.
    expect(rates.production_influence).toBeGreaterThan(0);

    // The reported per-second rate must match the realized per-tick accrual
    // (rate/s = per-tick × tps), so the column and the flow agree.
    const piBefore = engine.getState().resources.production_influence;
    engine.runTicks(10);
    const realizedPerTick = (engine.getState().resources.production_influence - piBefore) / 10;
    expect(rates.production_influence).toBeCloseTo(realizedPerTick * 5, 5);
  });
});

describe('World Influence — no double dipping on co-produced influence', () => {
  it('plays overflow yields no production influence (it already pays cultural influence)', () => {
    expect.assertions(4);
    const world = createTestWorld({
      population: 4,
      workers: { playwright: 2 },
      resources: { paper: 1000, plays: 1e6, bronze: 100 },
      researchedTechs: ['drama'],
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    });
    const engine = new GameEngine(world);
    const cap = engine.getMaxStorage('plays');
    engine.getState().resources.plays = cap;
    engine.getState().resources.production_influence = 0;

    engine.runTicks(3);

    expect(engine.getState().resources.cultural_influence).toBeGreaterThan(0);
    expect(engine.getState().resources.production_influence).toBe(0);
    // The rate panel agrees with the tick.
    expect(engine.getResourceRates().production_influence).toBe(0);
    expect(engine.getInfluenceBreakdown('production_influence').some((e) => e.label === 'Plays')).toBe(false);
  });
});

describe('World Influence — discourse and manuscript co-production', () => {
  it('discourse splits its influence half cultural, half scientific', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      workers: { philosopher: 1 },
      resources: { paper: 1000, clay: 1000, discourse: 0 },
      researchedTechs: ['philosophy', 'clay_making'],
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const rates = engine.getResourceRates();
    const perSecond = rates.discourse;
    expect(perSecond).toBeGreaterThan(0);

    const influence = perSecond * RESOURCES.discourse.baseFactor;
    expect(rates.cultural_influence).toBeCloseTo(influence * 0.5);
    expect(rates.scientific_influence).toBeCloseTo(influence * 0.5);
  });

  it('manuscript feeds scientific influence only', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      workers: { scribe: 1 },
      resources: { paper: 1000, discourse: 1000, manuscript: 0 },
      researchedTechs: ['manuscript_binding', 'philosophy'],
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const rates = engine.getResourceRates();
    expect(rates.manuscript).toBeGreaterThan(0);
    expect(rates.scientific_influence).toBeCloseTo(rates.manuscript * RESOURCES.manuscript.baseFactor);
    expect(rates.cultural_influence).toBe(0);
  });

  it('the accrual multiplier scales cultural and scientific co-production, rate, tick and breakdown', () => {
    expect.assertions(6);
    const make = (monuments: Record<string, number>): GameEngine => {
      const engine = new GameEngine(createTestWorld({
        workers: { philosopher: 1 },
        resources: { paper: 1000, clay: 1000 },
        researchedTechs: ['philosophy', 'clay_making'],
        monuments,
        species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      }));
      engine.getState().prestige.influenceHistory = { production_influence: [10000] };

      return engine;
    };
    const base = make({});
    const boosted = make({ temple_of_the_grand_forge: 1 });
    const mult = boosted.getInfluenceAccrualMultiplier();
    expect(mult).toBeCloseTo(4);

    const baseRates = base.getResourceRates();
    const boostedRates = boosted.getResourceRates();
    expect(boostedRates.cultural_influence).toBeCloseTo(baseRates.cultural_influence * mult);
    expect(boostedRates.scientific_influence).toBeCloseTo(baseRates.scientific_influence * mult);

    boosted.runTicks(1);
    expect(boosted.getState().resources.cultural_influence).toBeCloseTo(boostedRates.cultural_influence / 5);
    const entry = boosted.getInfluenceBreakdown('cultural_influence')[0];
    expect(entry).toBeDefined();
    expect(entry?.value).toBeCloseTo(boostedRates.cultural_influence);
  });

  it('breakdown entries sum to the displayed rates from net output, with discourse halved', () => {
    expect.assertions(6);
    const engine = new GameEngine(createTestWorld({
      workers: { playwright: 2, dramaturge: 1, philosopher: 1 },
      resources: { paper: 1000, clay: 1000, manuscript: 1000, plays: 1000 },
      researchedTechs: ['philosophy', 'clay_making'],
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    // Zero the dramaturge's direct output: the breakdown lists co-production
    // only, so the rate then consists of co-production alone.
    const dramaturge = engine.getState().jobs['dramaturge'];
    if (dramaturge) {dramaturge.production.cultural_influence = 0;}
    expect(engine.getInfluenceBreakdown('cultural_influence').length).toBeGreaterThan(0);
    const rates = engine.getResourceRates();
    const sum = (id: 'cultural_influence' | 'scientific_influence'): number =>
      engine.getInfluenceBreakdown(id).reduce((acc, e) => acc + e.value, 0);
    expect(rates.cultural_influence).toBeGreaterThan(0);
    expect(sum('cultural_influence')).toBeCloseTo(rates.cultural_influence);
    const sci = engine.getInfluenceBreakdown('scientific_influence');
    expect(sum('scientific_influence')).toBeCloseTo(rates.scientific_influence);
    const discCultural = engine.getInfluenceBreakdown('cultural_influence').find((e) => e.label === RESOURCES.discourse.name);
    const discScientific = sci.find((e) => e.label === RESOURCES.discourse.name);
    expect(discCultural?.value).toBeCloseTo(discScientific?.value ?? -1);
    expect(discCultural?.value).toBeCloseTo(0.5 * rates.discourse * RESOURCES.discourse.baseFactor);
  });

  it('direct job production of influence takes the accrual multiplier in tick, rate and breakdown', () => {
    expect.assertions(5);
    const make = (monuments: Record<string, number>): GameEngine => {
      const engine = new GameEngine(createTestWorld({
        workers: { dramaturge: 1 },
        resources: { plays: 1000, manuscript: 1000 },
        monuments,
        species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      }));
      engine.getState().prestige.influenceHistory = { production_influence: [10000] };

      return engine;
    };
    const base = make({});
    const boosted = make({ temple_of_the_grand_forge: 1 });
    const mult = boosted.getInfluenceAccrualMultiplier();
    expect(mult).toBeGreaterThan(1);
    const baseRate = base.getResourceRates().cultural_influence;
    const rate = boosted.getResourceRates().cultural_influence;
    expect(rate).toBeCloseTo(baseRate * mult);
    // The Producing list carries the direct job's output, multiplier included;
    // Contributions lists only co-produced and overflow sources.
    const entry = boosted.getResourceBreakdown('cultural_influence').producers
      .find((e) => e.label === JOBS['dramaturge']!.name);
    boosted.runTicks(1);
    expect(boosted.getState().resources.cultural_influence).toBeCloseTo(rate / 5);
    expect(entry).toBeDefined();
    expect(entry?.value).toBeCloseTo(rate);
  });

  it('the tick realizes the same split the rate shows, and the breakdown lists the share', () => {
    expect.assertions(4);
    const engine = new GameEngine(createTestWorld({
      workers: { philosopher: 1 },
      resources: { paper: 1000, clay: 1000 },
      researchedTechs: ['philosophy', 'clay_making'],
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const rates = engine.getResourceRates();
    engine.runTicks(1);
    const r = engine.getState().resources;
    expect(r.cultural_influence).toBeCloseTo(rates.cultural_influence / 5);
    expect(r.scientific_influence).toBeCloseTo(rates.scientific_influence / 5);
    expect(engine.getInfluenceBreakdown('scientific_influence').some((e) => e.label === RESOURCES.discourse.name)).toBe(true);
    expect(engine.getInfluenceBreakdown('cultural_influence').some((e) => e.label === RESOURCES.discourse.name)).toBe(true);
  });

  it('discourse and manuscript overflow yield no production influence', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      workers: { scribe: 1 },
      resources: { paper: 1000, discourse: 1000, manuscript: 0 },
      researchedTechs: ['manuscript_binding', 'philosophy'],
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    engine.getState().resources.manuscript = engine.getMaxStorage('manuscript');
    engine.getState().resources.discourse = engine.getMaxStorage('discourse');
    engine.getState().resources.production_influence = 0;
    engine.runTicks(2);
    expect(engine.getState().resources.production_influence).toBe(0);
  });
});
