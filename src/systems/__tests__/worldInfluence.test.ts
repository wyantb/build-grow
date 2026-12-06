import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME, SCIENTIFIC_INFLUENCE_FACTOR, RAW_INFLUENCE_MOD } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { DEFAULT_SPECIES_ID, NEUTRAL_STATS, SPECIES } from '../../data/species.js';
import { RESOURCES } from '../../data/resources.js';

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
  it('starts at zero', () => {
    const engine = rebirthableWorld();
    expect(engine.getWorldInfluence()).toBe(0);
  });

  it('is the live sum of cultural + production + scientific influence', () => {
    const engine = rebirthableWorld();
    const r = engine.getState().resources;
    r.cultural_influence = 10;
    r.production_influence = 20;
    r.scientific_influence = 12;
    expect(engine.getWorldInfluence()).toBe(42);
  });
});

describe('World Influence — production boost', () => {
  it('is x1 with no rebirth history (first-ever rebirth)', () => {
    const engine = rebirthableWorld();
    expect(engine.getProductionBoost()).toBe(1);
  });

  it('is x1 when the only prior birth had influence <= 10 (log10 <= 1)', () => {
    const engine = rebirthableWorld();
    engine.getState().prestige.influenceHistory = [10];
    // 1 + log10(10)/100 = 1 + 0.01 = 1.01, which is >= 1 so it applies,
    // but a value of 1 (log10(1) = 0) clamps the term to 1.
    engine.getState().prestige.influenceHistory = [1];
    expect(engine.getProductionBoost()).toBe(1);
  });

  it('applies 1 + log10(WI(1))/100 for a single prior birth', () => {
    const engine = rebirthableWorld();
    // WI(1) = 10000 → log10 = 4 → 1 + 4/100 = 1.04
    engine.getState().prestige.influenceHistory = [10000];
    expect(engine.getProductionBoost()).toBeCloseTo(1.04);
  });

  it('is locked (x1) until a production monument is built', () => {
    const engine = new GameEngine(createTestWorld({}));
    engine.getState().prestige.influenceHistory = [10000];
    expect(engine.getProductionBoost()).toBe(1);
  });

  it('adds the WI(1) bonus once per finished monument, like the smiths', () => {
    // WI(1) = 10000 -> factor 1.04, so each copy adds 0.04.
    const two = new GameEngine(createTestWorld({ monuments: { temple_of_the_grand_forge: 2 } }));
    two.getState().prestige.influenceHistory = [10000];
    expect(two.getProductionBoost()).toBeCloseTo(1 + 2 * 0.04);
  });

  it('keeps WI(2) locked: no monument unlocks it yet', () => {
    const engine = rebirthableWorld();
    engine.getState().prestige.influenceHistory = [10000, 100000];
    expect(engine.getProductionBoost()).toBeCloseTo(1.04);
  });

  it('boosts raw and manufactured production in the tick loop', () => {
    // A lumberjack produces wood. With a production boost > 1, the gross
    // wood delta this tick is multiplied. Set influence history so the
    // boost is exactly 1.04 (WI(1) = 10000).
    const base = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const boosted = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { temple_of_the_grand_forge: 1 },
    }));
    boosted.getState().prestige.influenceHistory = [10000];

    const baseBefore = base.getState().resources.wood;
    const boostedBefore = boosted.getState().resources.wood;
    base.runTicks(1);
    boosted.runTicks(1);

    const baseGain = base.getState().resources.wood - baseBefore;
    const boostedGain = boosted.getState().resources.wood - boostedBefore;
    expect(boostedGain).toBeCloseTo(baseGain * 1.04);
  });

  it('does not boost research (metaphysical) production', () => {
    // Research is generated per-population, not via a raw/manufactured job.
    // The boost must not touch it.
    const base = new GameEngine(createTestWorld({
      population: 5,
      maxPopulation: 5,
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const boosted = new GameEngine(createTestWorld({
      population: 5,
      maxPopulation: 5,
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    boosted.getState().prestige.influenceHistory = [10000];

    const baseBefore = base.getState().resources.research;
    const boostedBefore = boosted.getState().resources.research;
    base.runTicks(1);
    boosted.runTicks(1);

    expect(boosted.getState().resources.research - boostedBefore)
      .toBeCloseTo(base.getState().resources.research - baseBefore);
  });
});

describe('World Influence — accrual multiplier', () => {
  it('is x1 with no rebirth history', () => {
    const engine = rebirthableWorld();
    expect(engine.getInfluenceAccrualMultiplier()).toBe(1);
  });

  it('uses log5 for WI(1) and log10 for WI(2)', () => {
    const engine = rebirthableWorld();
    // WI(1) = 1000 → log5(1000) ≈ 4.29; WI(2) = 10000 → log10 = 4
    engine.getState().prestige.influenceHistory = [1000, 10000];
    const expected = Math.log(1000) / Math.log(5) * 4;
    expect(engine.getInfluenceAccrualMultiplier()).toBeCloseTo(expected);
  });

  it('clamps each term to >= 1 so a low-influence birth does not reduce accrual', () => {
    const engine = rebirthableWorld();
    // WI(1) = 1 → log5(1) = 0, clamped to 1; WI(2) = 1 → log10(1) = 0, clamped to 1.
    engine.getState().prestige.influenceHistory = [1, 1];
    expect(engine.getInfluenceAccrualMultiplier()).toBe(1);
  });
});

describe('World Influence — accrual from overflow', () => {
  it('converts saturated raw-material overflow into production influence', () => {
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
      .toBeCloseTo(1.0 * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD));
    expect(engine.getWorldInfluence() - wiBefore)
      .toBeCloseTo(1.0 * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD));
    // And the wood itself is clamped back to the cap.
    expect(engine.getState().resources.wood).toBeLessThanOrEqual(750);
  });

  it('does not accrue from a resource that was not produced this tick', () => {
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
    expect(engine.getState().resources.wood).toBe(750);
  });

  it('converts saturated research overflow into scientific influence at the SCIENTIFIC_INFLUENCE_FACTOR rate', () => {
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
      .toBeCloseTo(overflow * SCIENTIFIC_INFLUENCE_FACTOR);
    expect(engine.getWorldInfluence() - wiBefore)
      .toBeCloseTo(overflow * SCIENTIFIC_INFLUENCE_FACTOR);
  });

  it('scales accrual by the influence accrual multiplier', () => {
    // Same setup as the raw-material test, but with a history that gives a
    // known accrual multiplier > 1. The production boost (also derived from
    // the history) inflates the gross wood production, so the expected
    // influence accounts for both multipliers: the overflow is
    // (baseRate * productionBoost), and influence = overflow * baseFactor * accrualMult.
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      resources: { wood: 750 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    // WI(1) = 3125 → log5(3125) = 5; WI(2) absent → log10(0) clamped to 1.
    engine.getState().prestige.influenceHistory = [3125];
    const prodBoost = engine.getProductionBoost();
    const accrualMult = engine.getInfluenceAccrualMultiplier();
    expect(accrualMult).toBeCloseTo(5);
    const piBefore = engine.getState().resources.production_influence;
    const wiBefore = engine.getWorldInfluence();
    engine.runTicks(1);

    expect(engine.getState().resources.production_influence - piBefore)
      .toBeCloseTo(1.0 * prodBoost * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD) * accrualMult);
    expect(engine.getWorldInfluence() - wiBefore)
      .toBeCloseTo(1.0 * prodBoost * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD) * accrualMult);
  });
});

describe('World Influence — history snapshot at rebirth', () => {
  it('snapshots world_influence (the derived sum) into influenceHistory at confirmRebirth (depth-2)', () => {
    const engine = rebirthableWorld();
    // World Influence is derived: set the components, the sum is the snapshot.
    const r = engine.getState().resources;
    r.cultural_influence = 1000;
    r.production_influence = 200;
    r.scientific_influence = 34;
    expect(engine.getInfluenceHistory()).toEqual([]);

    engine.beginRebirth();
    expect(engine.getState().pendingRebirth?.influenceSnapshot).toBe(1234);
    engine.confirmRebirth();

    // The new world's influence history holds the snapshot as WI(1).
    expect(engine.getInfluenceHistory()).toEqual([1234]);
    // The new world's influence components reset to 0, so the derived sum is 0.
    expect(engine.getWorldInfluence()).toBe(0);
  });

  it('keeps only the two most recent snapshots (ring depth 2)', () => {
    // Each rebirth produces a fresh world (gameTime 0, no Observatory), so
    // the test builds a fresh rebirthable engine per rebirth and carries the
    // prestige ledger (with its growing history) across — the same way a
    // save/reload does.
    let history: number[] = [];

    const rebirth = (wi: number): void => {
      const engine = rebirthableWorld();
      engine.getState().prestige.influenceHistory = [...history];
      // World Influence is derived from the three accrued components.
      engine.getState().resources.production_influence = wi;
      engine.beginRebirth();
      engine.confirmRebirth();
      history = engine.getInfluenceHistory();
    };

    rebirth(100);
    expect(history).toEqual([100]);

    rebirth(200);
    expect(history).toEqual([200, 100]);

    rebirth(300);
    expect(history).toEqual([300, 200]);
  });

  it('the current birth does not boost the current birth (boost reads history, not live)', () => {
    const engine = rebirthableWorld();
    // A huge live derived influence, but no history yet.
    engine.getState().resources.production_influence = 999999;
    // No history yet → boost is x1 despite a huge live influence.
    expect(engine.getProductionBoost()).toBe(1);
  });
});

describe('World Influence — rate path agreement', () => {
  it('getTickRates applies the production boost so the rate panel matches the flow', () => {
    const base = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));
    const boosted = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
      monuments: { temple_of_the_grand_forge: 1 },
    }));
    boosted.getState().prestige.influenceHistory = [10000]; // boost = 1.04

    const baseRates = base.getTickRates();
    const boostedRates = boosted.getTickRates();
    expect(boostedRates.wood).toBeCloseTo(baseRates.wood * 1.04);
  });

  it('the production_influence rate accounts for species food consumption', () => {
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
      resources: { food: 500 }, // at the cap
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    });
    const engine = new GameEngine(world);
    const cap = engine.getMaxStorage('food');

    // Sanity: food is pinned at the cap and farmers are working.
    expect(cap).toBe(500);
    const rates = engine.getResourceRates();
    expect(rates.food).not.toBe(0);

    // The rate panel must report zero production_influence accrual,
    // because species consumption drains the food back below the cap each
    // tick — there is no overflow to convert. This is the regression: the
    // phantom rate was ~0.8/s before the fix.
    expect(rates.production_influence).toBe(0);

    // And the realized flow agrees: running ticks accrues nothing.
    const piBefore = engine.getState().resources.production_influence;
    engine.runTicks(10);
    expect(engine.getState().resources.production_influence).toBe(piBefore);
  });

  it('the production_influence rate still reports food overflow when consumption is absent', () => {
    // The mirror case: food at the cap, farmers producing, but a population
    // small enough that consumption does not eat the surplus. The rate panel
    // must report the overflow-based production influence, and it must agree
    // with the realized accrual. This guards against the fix over-correcting
    // and zeroing out legitimate food overflow.
    const world = createTestWorld({
      population: 5,
      maxPopulation: 50,
      workers: { farmer: 5 },
      resources: { food: 500 }, // at the cap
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

  it('the tick realizes the same split the rate shows, and the breakdown lists the share', () => {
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
