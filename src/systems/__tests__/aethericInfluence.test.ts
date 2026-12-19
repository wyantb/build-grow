import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { getAethericInfluenceBases, getManaCaptures } from '../manaSystem.js';
import { getWiPanelRows, getWorldInfluenceState } from '../engineLogic.js';
import { AETHERIC_INFLUENCE_PER_AETHER, MANA_HALF_LIFE } from '../../data/mana.js';
import { VILLAGE_INFLUENCE_MULTIPLIER } from '../../data/monuments.js';
import { JOBS } from '../../data/jobs.js';
import { MONUMENTS } from '../../data/monuments.js';
import type { WorldState } from '../../types/worldState.js';

const TICK_SECONDS = 1 / TICKS_PER_SECOND;
const DECAY_PER_TICK = Math.pow(0.5, TICK_SECONDS / MANA_HALF_LIFE);
const POOL = 5000;
const PULLERS = ['shaman', 'diviner', 'infuser', 'crystallizer'] as const;

/** A world with a charged pool, no pulses due, and the given puller jobs staffed. */
const pullerWorld = (
  workers: Record<string, number>,
  extra: Parameters<typeof createTestWorld>[0] = {},
): WorldState => {
  const world = createTestWorld({ population: 10, workers, ...extra });

  world.worldMana = POOL;
  world.lastPulseTime = 1e9;

  return world;
};

describe('aetheric influence from pulling aether', () => {
  it('pays the base rate for the aether a shaman actually drew this tick', () => {
    expect.assertions(2);
    const engine = new GameEngine(pullerWorld({ shaman: 3 }));
    const poolBefore = engine.getWorldMana();

    engine.runTicks(1);

    // The pool lost exactly what was drawn, then decayed.
    const drawn = poolBefore - engine.getWorldMana() / DECAY_PER_TICK;

    expect(drawn).toBeGreaterThan(0);
    expect(engine.getState().resources.aetheric_influence)
      .toBeCloseTo(drawn * AETHERIC_INFLUENCE_PER_AETHER, 6);
  });

  it('earns nothing when the pool is empty', () => {
    expect.assertions(1);
    const world = pullerWorld({ shaman: 3 });

    world.worldMana = 0;
    const engine = new GameEngine(world);

    engine.runTicks(5);

    expect(engine.getState().resources.aetheric_influence).toBe(0);
  });

  it.each(PULLERS)('credits the %s job with its own capture', (jobId) => {
    expect.assertions(3);
    const world = pullerWorld({ [jobId]: 2 });
    const captured = getManaCaptures(world).get(jobId) ?? 0;
    const bases = getAethericInfluenceBases(world);

    expect(JOBS[jobId]).toBeDefined();
    expect(captured).toBeGreaterThan(0);
    expect(bases.get(jobId)).toBeCloseTo(captured * AETHERIC_INFLUENCE_PER_AETHER, 8);
  });

  it('measures each puller on what it drew after the pullers above it', () => {
    expect.assertions(2);
    const world = pullerWorld({ shaman: 3, diviner: 3 }, { jobOrder: ['shaman', 'diviner'] });
    const bases = getAethericInfluenceBases(world);
    const captures = getManaCaptures(world);

    expect(bases.get('shaman')).toBeCloseTo((captures.get('shaman') ?? 0) * AETHERIC_INFLUENCE_PER_AETHER, 8);
    expect(bases.get('diviner')).toBeCloseTo((captures.get('diviner') ?? 0) * AETHERIC_INFLUENCE_PER_AETHER, 8);
  });

  it('scales the base by the influence accrual multiplier', () => {
    expect.assertions(2);
    const plain = new GameEngine(pullerWorld({ shaman: 3 }, { friendlyVillages: 1 }));
    const boosted = new GameEngine(pullerWorld({ shaman: 3 }, { friendlyVillages: 2 }));

    plain.runTicks(1);
    boosted.runTicks(1);

    expect(boosted.getInfluenceAccrualMultiplier()).toBeCloseTo(VILLAGE_INFLUENCE_MULTIPLIER);
    expect(boosted.getState().resources.aetheric_influence)
      .toBeCloseTo(plain.getState().resources.aetheric_influence * VILLAGE_INFLUENCE_MULTIPLIER, 6);
  });

  it('reports a rate that agrees with the realized flow and its breakdown', () => {
    expect.assertions(3);
    const engine = new GameEngine(pullerWorld({ shaman: 3, diviner: 2 }));
    const perSecond = engine.getResourceRates().aetheric_influence;
    const breakdown = engine.getInfluenceBreakdown('aetheric_influence');

    engine.runTicks(1);

    const realized = engine.getState().resources.aetheric_influence;

    expect(perSecond).toBeCloseTo(realized * TICKS_PER_SECOND, 6);
    expect(breakdown.length).toBeGreaterThan(0);
    expect(breakdown.reduce((sum, entry) => sum + entry.value, 0)).toBeCloseTo(perSecond, 6);
  });
});

describe('aetheric influence as a component of World Influence', () => {
  it('is part of the live World Influence sum', () => {
    expect.assertions(1);
    const world = createTestWorld();

    world.resources.cultural_influence = 1;
    world.resources.production_influence = 2;
    world.resources.scientific_influence = 4;
    world.resources.aetheric_influence = 8;

    expect(getWorldInfluenceState(world)).toBe(15);
  });

  it('adds its rate to the world_influence rate', () => {
    expect.assertions(1);
    const engine = new GameEngine(pullerWorld({ shaman: 3 }));
    const rates = engine.getResourceRates();

    expect(rates.world_influence).toBeCloseTo(
      rates.cultural_influence + rates.production_influence + rates.scientific_influence + rates.aetheric_influence,
      8,
    );
  });

  it('is snapshotted into its own history ring at time travel and listed in the WI rows', () => {
    expect.assertions(3);
    const world = pullerWorld({ shaman: 3 }, {
      monuments: { [MONUMENTS[0]!.id]: 1 },
      gameTime: REBIRTH_SPRING_DAY_TIME,
    });

    world.resources.aetheric_influence = 400;
    const engine = new GameEngine(world);

    engine.beginRebirth();
    expect(engine.getState().pendingRebirth?.influenceSnapshot?.['aetheric_influence']).toBe(400);

    const loaded = createTestWorld();

    loaded.prestige.influenceHistory['aetheric_influence'] = [250];
    const rows = getWiPanelRows(loaded);

    expect(rows[0]?.entries.find((entry) => entry.key === 'aetheric_influence')?.amount).toBe(250);
    expect(rows[0]?.total).toBe(250);
  });
});
