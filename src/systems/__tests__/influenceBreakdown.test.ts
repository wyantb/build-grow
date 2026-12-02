import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { DEFAULT_SPECIES_ID, NEUTRAL_STATS } from '../../data/species.js';
import { RESOURCES } from '../../data/resources.js';
import { SCIENTIFIC_INFLUENCE_FACTOR } from '../gameEngine.js';

const tps = 5;

describe('getInfluenceBreakdown — cultural influence', () => {
  it('lists each productionInfluence source valued at grossProduction × baseFactor', () => {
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
  it('returns nothing when a produced resource sits exactly at its cap', () => {
    // A lumberjack producing wood, but wood is exactly at the cap (750):
    // overflow is 0, so no production influence accrues yet.
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      resources: { wood: 750 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    expect(engine.getInfluenceBreakdown('production_influence')).toEqual([]);
  });

  it('values the contribution at the live overflow above the cap', () => {
    // Wood parked above the cap (800 vs 750) with a lumberjack producing it.
    // The breakdown reads the live overflow (50) × baseFactor × tps.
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
    const overflow = 800 - cap;
    expect(entry!.value).toBeCloseTo(overflow * RESOURCES.wood.baseFactor * tps);
  });

  it('excludes a resource that is not being produced this tick', () => {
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
  it('values research overflow at overflow × SCIENTIFIC_INFLUENCE_FACTOR × accrualMult', () => {
    // Research parked above its cap (200) with a population generating it.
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
    const overflow = 250 - cap;
    expect(entry!.value).toBeCloseTo(overflow * SCIENTIFIC_INFLUENCE_FACTOR * tps);
  });

  it('returns nothing when research is not being produced', () => {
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
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      resources: { wood: 800 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    expect(engine.getInfluenceBreakdown('world_influence')).toEqual([]);
  });

  it('returns [] for a non-influence resource', () => {
    const engine = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: NEUTRAL_STATS },
    }));

    expect(engine.getInfluenceBreakdown('wood')).toEqual([]);
  });
});
