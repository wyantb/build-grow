import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { DEFAULT_SPECIES_ID, NEUTRAL_STATS, SPECIES } from '../../data/species.js';
import { RESOURCES } from '../../data/resources.js';
import { JOBS } from '../../data/jobs.js';
import { SCIENTIFIC_INFLUENCE_FACTOR, RAW_INFLUENCE_MOD } from '../gameEngine.js';
import { CAPPED_INFLUENCE_BASE_BONUS } from '../../data/faithBuys.js';

/** What a capped resource's overflow influence is multiplied by before any Capped Influence buy. */
const CAPPED_BONUS = 1 + CAPPED_INFLUENCE_BASE_BONUS;

const tps = 5;

describe('getInfluenceBreakdown — cultural influence', () => {
  it('lists each productionInfluence source valued at grossProduction × baseFactor', () => {
    expect.assertions(4);
    // A playwright produces plays (0.15/tick, neutral stats). Plays carry
    // the productionInfluence flag → cultural_influence at 1 per baseFactor.
    // Stock paper so the playwright can afford its 0.2 paper/tick.
    const engine = new GameEngine(createTestWorld({
      workers: { playwright: 1 },
      resources: { paper: 1000 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    const breakdown = engine.getInfluenceBreakdown('cultural_influence');
    expect(breakdown).toHaveLength(1);
    const entry = breakdown[0];
    expect(entry).toBeDefined();
    expect(entry!.label).toBe(RESOURCES.plays.name);
    // 0.15 plays/tick × 6.5 baseFactor × 5 tps = 4.875 /s
    expect(entry!.value).toBeCloseTo(0.15 * RESOURCES.plays.baseFactor * tps);
  });

  it('returns nothing when the producing job cannot afford its consumption', () => {
    expect.assertions(1);
    // Playwright with no paper: stalled, so no plays produced, no influence.
    const engine = new GameEngine(createTestWorld({
      workers: { playwright: 1 },
      resources: { paper: 0 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    expect(engine.getInfluenceBreakdown('cultural_influence')).toEqual([]);
  });
});

describe('getInfluenceBreakdown — production influence', () => {
  it('returns an entry when a produced resource sits exactly at its cap', () => {
    expect.assertions(3);
    // A lumberjack producing wood, with wood exactly at the cap (750). The
    // tick accrues influence from the production that overflows the cap, so
    // the breakdown projects the post-production stock (750 + 1.0) and
    // reports the 1.0-unit overflow — it does not read the live (clamped)
    // stock, which would show zero.
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      resources: { wood: 750 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    const breakdown = engine.getInfluenceBreakdown('production_influence');
    expect(breakdown).toHaveLength(1);
    expect(breakdown[0]).toBeDefined();
    // 1.0 wood/tick overflows × baseFactor ÷ RAW_INFLUENCE_MOD × 5 tps
    expect(breakdown[0]!.value).toBeCloseTo(1.0 * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD) * CAPPED_BONUS * tps);
  });

  it('values the contribution at the projected post-production overflow', () => {
    expect.assertions(3);
    // Wood parked above the cap (800 vs 750) with a lumberjack producing it.
    // The breakdown projects the post-production stock: the live overflow
    // (50) plus this tick's production (1.0), × baseFactor × tps.
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      resources: { wood: 800 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    const breakdown = engine.getInfluenceBreakdown('production_influence');
    expect(breakdown).toHaveLength(1);
    const entry = breakdown[0];
    expect(entry).toBeDefined();
    const cap = engine.getMaxStorage('wood');
    const overflow = 800 - cap + 1.0; // live overflow + this tick's production
    expect(entry!.value).toBeCloseTo(overflow * (RESOURCES.wood.baseFactor / RAW_INFLUENCE_MOD) * CAPPED_BONUS * tps);
  });

  it('excludes a resource that is not being produced this tick', () => {
    expect.assertions(1);
    // Wood above the cap, but no lumberjack working → not in producedAny.
    const engine = new GameEngine(createTestWorld({
      workers: {},
      resources: { wood: 800 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    expect(engine.getInfluenceBreakdown('production_influence')).toEqual([]);
  });
});

describe('getInfluenceBreakdown — scientific influence', () => {
  it('values research overflow at the projected post-production overflow', () => {
    expect.assertions(4);
    // Research parked above its cap (200) with a population generating it.
    // The breakdown projects the post-production stock: the live overflow
    // (50) plus this tick's natural research (5 × baseResearch), × factor × tps.
    const engine = new GameEngine(createTestWorld({
      population: 5,
      maxPopulation: 5,
      resources: { research: 250 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    const breakdown = engine.getInfluenceBreakdown('scientific_influence');
    expect(breakdown).toHaveLength(1);
    const entry = breakdown[0];
    expect(entry).toBeDefined();
    expect(entry!.label).toBe('Research');
    const cap = engine.getMaxStorage('research');
    const human = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!;
    const overflow = 250 - cap + human.baseResearch * 5; // live + this tick's production
    expect(entry!.value).toBeCloseTo(overflow * SCIENTIFIC_INFLUENCE_FACTOR * CAPPED_BONUS * tps);
  });

  it('returns nothing when research is not being produced', () => {
    expect.assertions(1);
    // No population → no research generation → not in producedAny.
    const engine = new GameEngine(createTestWorld({
      population: 0,
      maxPopulation: 0,
      resources: { research: 250 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    expect(engine.getInfluenceBreakdown('scientific_influence')).toEqual([]);
  });
});

describe('getInfluenceBreakdown — derived world_influence returns nothing', () => {
  it('returns [] for world_influence (derived, not accrued)', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      resources: { wood: 800 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    expect(engine.getInfluenceBreakdown('world_influence')).toEqual([]);
  });

  it('returns [] for a non-influence resource', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    expect(engine.getInfluenceBreakdown('wood')).toEqual([]);
  });
});

describe('breakdown of a job that directly produces influence', () => {
  it('shows the accrual multiplier in the Producing line and not again under Contributions', () => {
    expect.assertions(4);
    // One Forge copy reads production_influence history (1000 -> log10 = 3,
    // the accrual factor); the dramaturge produces cultural_influence directly.
    const world = createTestWorld({
      workers: { dramaturge: 1 },
      resources: { plays: 100, manuscript: 100 },
      monuments: { temple_of_the_grand_forge: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    });
    world.prestige.influenceHistory['production_influence'] = [1000];
    const engine = new GameEngine(world);

    const dramaturgeJob = JOBS['dramaturge']!;
    const multiplier = engine.getInfluenceAccrualMultiplier();
    const producing = engine.getResourceBreakdown('cultural_influence').producers;
    const dramaturge = producing.find((entry) => entry.label === dramaturgeJob.name);
    expect(multiplier).toBeGreaterThan(1);
    expect(dramaturge!.value).toBeCloseTo((dramaturgeJob.production.cultural_influence ?? 0) * multiplier * tps);
    // The Producing line carries the whole direct rate, so the panel's rate
    // equals it and the dramaturge is not listed a second time.
    expect(engine.getTickRates().cultural_influence * tps).toBeCloseTo(dramaturge!.value);
    expect(engine.getInfluenceBreakdown('cultural_influence').some((entry) => entry.label === dramaturgeJob.name)).toBe(false);
  });
});
