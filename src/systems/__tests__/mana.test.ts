import { afterEach, describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { GameRandom } from '../seededRandom.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { getManaCapturePerSecond, getManaBoostFor, isBillLineSatisfied, resolveShamanDistrict } from '../manaSystem.js';
import { getMaxStorageState } from '../engineLogic.js';
import {
  BOOSTABLE_DISTRICTS,
  DEFAULT_ATTUNEMENT_MODE,
  DEFAULT_FALLBACK_DISTRICT,
  JOB_DISTRICT,
  MANA_BOOST_COEF,
  MANA_FIRST_PULSE_TIME,
  MANA_HALF_LIFE,
  MANA_PULL_RATE,
  MANA_PULSE_BASE,
  MANA_PULSE_INTERVAL,
  MANA_PULSE_SPREAD,
  RESOURCE_DISTRICTS,
  SHAMAN_ATTUNEMENT_MODES,
  SHAMAN_NEAR_CAP_FRACTION,
  SHAMAN_STEP_STOCK_MULTIPLE,
  getBuildingDistrict,
  parseBoostableDistrict,
} from '../../data/mana.js';
import { FAITH_BUYS } from '../../data/faithBuys.js';
import { getTechnology } from '../../data/technologies.js';
import { BUILDING_TYPES, getBuildingType } from '../../data/buildings.js';
import { JOBS } from '../../data/jobs.js';
import { MONUMENTS, MONUMENT_STEPS } from '../../data/monuments.js';
import { RESOURCES } from '../../data/resources.js';
import { DEFAULT_SPECIES_ID, SPECIES } from '../../data/species.js';
import type { WorldState } from '../../types/worldState.js';

const TICK_SECONDS = 1 / TICKS_PER_SECOND;
const SEED = 'k3x9m2q7w4zb';

/** The pulse sizes a seed yields, in order, drawn the way the engine draws them. */
const pulsesFor = (seed: string, count: number): number[] => {
  const sizes: number[] = [];
  let current = seed;

  for (let i = 0; i < count; i++) {
    const random = new GameRandom(current);

    sizes.push(MANA_PULSE_BASE * (1 - MANA_PULSE_SPREAD + 2 * MANA_PULSE_SPREAD * random.float()));
    current = random.string();
  }

  return sizes;
};

const decayPerTick = Math.pow(0.5, TICK_SECONDS / MANA_HALF_LIFE);

/** A world with `shamans` staffed shamans and no pulses due for a long while. */
const shamanWorld = (
  shamans: number,
  extra: Parameters<typeof createTestWorld>[0] = {},
  pool = 0,
  pulses = false,
): WorldState => {
  const world = createTestWorld({
    population: Math.max(5, shamans + 2),
    buildings: Array.from({ length: shamans }, () => 'shaman_hut'),
    workers: { shaman: shamans },
    ...extra,
  });

  world.worldManaSeed = SEED;
  world.worldMana = pool;
  world.lastPulseTime = pulses ? 0 : 1e9;

  return world;
};

describe('the world mana pool', () => {
  it('adds a seeded pulse every 60 seconds and decays between them', () => {
    expect.assertions(4);
    const world = createTestWorld();

    world.worldManaSeed = SEED;
    const engine = new GameEngine(world);

    engine.runTicks(MANA_PULSE_INTERVAL * TICKS_PER_SECOND - 1);

    expect(engine.getWorldMana()).toBe(0);

    engine.runTicks(1);

    const [first] = pulsesFor(SEED, 1);

    expect(engine.getWorldMana()).toBeCloseTo(first! * decayPerTick, 8);
    expect(first).toBeGreaterThanOrEqual(MANA_PULSE_BASE * (1 - MANA_PULSE_SPREAD));
    expect(engine.getState().lastPulseTime).toBe(MANA_PULSE_INTERVAL);
  });

  describe('the first pulse of a new world', () => {
    const firstWorld = (skills: string[]): WorldState => {
      const world = createTestWorld({ skills });

      world.worldManaSeed = SEED;

      return world;
    };
    const firstTicks = MANA_FIRST_PULSE_TIME * TICKS_PER_SECOND;

    it('fires at the mark and not before, then the regular grid resumes at 60 seconds', () => {
      expect.assertions(5);
      const engine = new GameEngine(firstWorld(['mana_instinct']));
      const [first, second] = pulsesFor(SEED, 2);

      engine.runTicks(firstTicks - 1);

      expect(engine.getWorldMana()).toBe(0);

      engine.runTicks(1);

      expect(engine.getWorldMana()).toBeCloseTo(first! * decayPerTick, 8);

      const afterFirst = engine.getWorldMana();

      engine.runTicks((MANA_PULSE_INTERVAL - MANA_FIRST_PULSE_TIME) * TICKS_PER_SECOND - 1);

      expect(engine.getState().lastPulseTime).toBe(0);

      engine.runTicks(1);

      expect(engine.getState().lastPulseTime).toBe(MANA_PULSE_INTERVAL);
      expect(engine.getWorldMana()).toBeGreaterThan(afterFirst * 0.5 + second! * 0.9);
    });

    it('does not fire without mana_instinct, and gaining it later does not bring it back', () => {
      expect.assertions(2);
      const engine = new GameEngine(firstWorld([]));

      engine.runTicks(firstTicks + 5);

      expect(engine.getWorldMana()).toBe(0);
      expect(engine.getState().firstManaPulseDone).toBe(true);
    });

    it('fires once on load for a save made before the mark, and never for one made after', () => {
      expect.assertions(3);
      const early = new GameEngine(firstWorld(['mana_instinct']));

      early.runTicks(firstTicks - 10);

      const reloadedEarly = new GameEngine(deserializePayload(serializeState(early.getState())));

      reloadedEarly.runTicks(10);

      expect(reloadedEarly.getWorldMana()).toBeCloseTo(pulsesFor(SEED, 1)[0]! * decayPerTick, 8);

      const late = new GameEngine(firstWorld(['mana_instinct']));

      late.runTicks(firstTicks + 10);

      const seedBefore = late.getState().worldManaSeed;
      const reloadedLate = new GameEngine(deserializePayload(serializeState(late.getState())));

      reloadedLate.runTicks(50);

      expect(reloadedLate.getState().worldManaSeed).toBe(seedBefore);
      expect(reloadedLate.getWorldMana()).toBeLessThan(late.getWorldMana());
    });

    it('does not fire for a save written before the first pulse existed', () => {
      expect.assertions(1);
      const payload = serializeState(createTestWorld({ skills: ['mana_instinct'] }));

      delete payload.firstManaPulseDone;

      const engine = new GameEngine(deserializePayload(payload));

      engine.runTicks(firstTicks + 5);

      expect(engine.getWorldMana()).toBe(0);
    });
  });

  it('steps through every owed pulse in order when a long stretch is caught up', () => {
    expect.assertions(2);
    const world = createTestWorld();

    world.worldManaSeed = SEED;
    world.gameTime = 10 * MANA_PULSE_INTERVAL;
    const engine = new GameEngine(world);

    engine.runTicks(1);

    const total = pulsesFor(SEED, 10).reduce((sum, size) => sum + size, 0);

    expect(engine.getWorldMana()).toBeCloseTo(total * decayPerTick, 8);
    expect(engine.getState().lastPulseTime).toBe(10 * MANA_PULSE_INTERVAL);
  });

  it('gives the same pool and seed whether or not the world is saved and reloaded midway', () => {
    expect.assertions(4);
    const ticks = 6 * MANA_PULSE_INTERVAL * TICKS_PER_SECOND + 37;
    const split = 2 * MANA_PULSE_INTERVAL * TICKS_PER_SECOND + 11;

    const straight = new GameEngine(shamanWorld(1, {}, 0, true));

    straight.runTicks(ticks);

    const before = new GameEngine(shamanWorld(1, {}, 0, true));

    before.runTicks(split);

    const reloaded = new GameEngine(deserializePayload(serializeState(before.getState())));

    reloaded.runTicks(ticks - split);

    expect(reloaded.getWorldMana()).toBeGreaterThan(0);
    expect(reloaded.getWorldMana()).toBeCloseTo(straight.getWorldMana(), 8);
    expect(reloaded.getState().worldManaSeed).toBe(straight.getState().worldManaSeed);
    expect(reloaded.getState().lastPulseTime).toBe(straight.getState().lastPulseTime);
  });

  it('seeds a save written before mana existed, without owing it a backlog of pulses', () => {
    expect.assertions(5);
    const world = createTestWorld({ gameTime: 1234 });
    const payload = serializeState(world);

    delete payload.worldMana;
    delete payload.worldManaSeed;
    delete payload.lastPulseTime;
    delete payload.shamanAttunement;
    delete payload.shamanDistrict;

    const loaded = deserializePayload(payload);

    expect(loaded.worldMana).toBe(0);
    expect(loaded.worldManaSeed).toMatch(/^[a-z0-9]{12}$/);
    expect(loaded.lastPulseTime).toBe(20 * MANA_PULSE_INTERVAL);
    expect(loaded.shamanAttunement).toEqual({
      mode: DEFAULT_ATTUNEMENT_MODE,
      fallbackDistrict: DEFAULT_FALLBACK_DISTRICT,
    });
    expect(loaded.shamanDistrict).toBe(DEFAULT_FALLBACK_DISTRICT);
  });

  it('decays by the half-life when no shaman is pulling', () => {
    expect.assertions(1);
    const world = createTestWorld();

    world.lastPulseTime = 1e9;
    world.worldMana = 100;
    const engine = new GameEngine(world);

    engine.runTicks(MANA_HALF_LIFE * TICKS_PER_SECOND);

    expect(engine.getWorldMana()).toBeCloseTo(50, 6);
  });

  it('lets a staffed shaman pull a share of the pool each tick, then decays the rest', () => {
    expect.assertions(3);
    const engine = new GameEngine(shamanWorld(1, {}, 100));

    const perSecond = getManaCapturePerSecond(engine.getState());

    expect(perSecond).toBeCloseTo(100 * MANA_PULL_RATE, 10);

    engine.runTicks(1);

    expect(engine.getWorldMana()).toBeCloseTo((100 - perSecond * TICK_SECONDS) * decayPerTick, 10);
    expect(engine.getManaCapturePerSecond()).toBeCloseTo(engine.getWorldMana() * MANA_PULL_RATE, 10);
  });

  it('scales the pull by the shaman\'s mana sensitivity', () => {
    expect.assertions(2);
    const elf = SPECIES.find((s) => s.id !== DEFAULT_SPECIES_ID)!;
    const neutral = new GameEngine(shamanWorld(1, {}, 100));
    const gifted = new GameEngine(shamanWorld(1, {
      species: { [elf.id]: { manaSensitivity: 250 } },
      jobSpecies: { shaman: { [elf.id]: 1 } },
    }, 100));

    expect(neutral.getManaCapturePerSecond()).toBeCloseTo(100 * MANA_PULL_RATE, 10);
    expect(gifted.getManaCapturePerSecond()).toBeCloseTo(2.5 * 100 * MANA_PULL_RATE, 10);
  });

  it('pulls nothing without a staffed shaman', () => {
    expect.assertions(2);
    const engine = new GameEngine(shamanWorld(1, { workers: {} }, 100));

    expect(engine.getManaCapturePerSecond()).toBe(0);
    expect(engine.getShamanBoost().boost).toBe(1);
  });

  // In the long run the pool gains `inflow` and loses a fraction `k` per
  // second to the shamans (k = shamans × pull rate) and `λ` to decay
  // (λ = ln 2 / half-life), so the shamans catch k / (k + λ) of the inflow.
  it.each([1, 2, 4, 8])('with %i shaman(s) catches k / (k + λ) of the inflow', (shamans) => {
    expect.assertions(1);
    const seconds = 9000;
    const engine = new GameEngine(shamanWorld(shamans, {}, 0, true));

    let captured = 0;

    for (let tick = 0; tick < seconds * TICKS_PER_SECOND; tick++) {
      captured += engine.getManaCapturePerSecond() * TICK_SECONDS;
      engine.runTicks(1);
    }

    const inflow = pulsesFor(SEED, seconds / MANA_PULSE_INTERVAL).reduce((sum, size) => sum + size, 0);

    const pull = shamans * MANA_PULL_RATE;
    const expected = pull / (pull + Math.LN2 / MANA_HALF_LIFE);

    // Mana still in the pool at the end is inflow the run has yet to settle;
    // the shamans would catch the same share of it.
    captured += engine.getWorldMana() * expected;

    expect(captured / inflow).toBeCloseTo(expected, 2);
  });
});

describe('the unlock chain', () => {
  const withFaith = (skills: string[]): GameEngine => {
    const engine = new GameEngine(createTestWorld({ skills, researchedTechs: [] }));

    engine.getState().prestige.faithPower = 1;

    return engine;
  };

  it('offers Foundation - Shamanist Mana Rituals only with the mana_instinct skill', () => {
    expect.assertions(5);
    expect(FAITH_BUYS.foundation_shamanism.cost).toBe(1);
    expect(FAITH_BUYS.foundation_shamanism.repeatable).toBe(false);

    const without = withFaith([]);

    expect(without.canAffordFaithBuy('foundation_shamanism')).toBe(false);
    expect(without.purchaseFaithBuy('foundation_shamanism')).toBe(false);
    expect(withFaith(['mana_instinct']).canAffordFaithBuy('foundation_shamanism')).toBe(true);
  });

  it('makes the tech researchable only once the Faith buy is owned', () => {
    expect.assertions(6);
    const engine = withFaith(['mana_instinct']);

    engine.getState().resources.research = 100;

    expect(getTechnology('shamanist_mana_rituals')?.researchCost).toBe(10);
    expect(engine.canResearch('shamanist_mana_rituals')).toBe(false);

    expect(engine.purchaseFaithBuy('foundation_shamanism')).toBe(true);
    expect(engine.getState().prestige.faithPower).toBe(0);
    expect(engine.canResearch('shamanist_mana_rituals')).toBe(true);
    expect(engine.canAffordFaithBuy('foundation_shamanism')).toBe(false);
  });

  it('unlocks one Shaman Hut with the tech: 10 wood, +1 housing, one shaman slot', () => {
    expect.assertions(9);
    const engine = withFaith(['mana_instinct']);

    engine.getState().resources.research = 100;
    engine.getState().resources.wood = 100;
    engine.purchaseFaithBuy('foundation_shamanism');

    expect(engine.getState().unlockedBuildings).not.toContain('shaman_hut');
    expect(engine.researchTechnology('shamanist_mana_rituals')).toBe(true);
    expect(engine.getState().resources.research).toBe(90);
    expect(engine.getState().unlockedBuildings).toContain('shaman_hut');

    const housing = engine.getPopulationCapacity();

    expect(getBuildingType('shaman_hut')?.category).toBe('Residential Block');
    expect(engine.addBuilding('shaman_hut')).toBe(true);
    expect(engine.getState().resources.wood).toBe(90);
    expect(engine.getPopulationCapacity()).toBe(housing + 1);
    expect(engine.getState().jobs['shaman']?.capacity).toBe(1);
  });

  it('limits the hut to one copy through the same cap the shed uses', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['shamanist_mana_rituals'],
      unlockedBuildings: ['shaman_hut'],
      resources: { wood: 500 },
    }));

    expect(engine.getBuildingCap('shaman_hut')).toBe(1);
    expect(engine.addBuilding('shaman_hut')).toBe(true);
    expect(engine.addBuilding('shaman_hut')).toBe(false);
  });

  it('gives the shaman its catalog research per tick, on wisdom and intelligence', () => {
    expect.assertions(2);
    expect(JOBS['shaman']?.production.research).toBeGreaterThan(0);

    const world = shamanWorld(1);
    const engine = new GameEngine(world);

    engine.runTicks(1);

    // One neutral shaman on top of the people's own base research.
    const control = new GameEngine(shamanWorld(1, { workers: {} }));

    control.runTicks(1);

    expect(engine.getState().resources.research - control.getState().resources.research)
      .toBeCloseTo(JOBS['shaman']!.production.research!, 8);
  });
});

describe('the boostable districts', () => {
  it('hold the buildings of each finer category', () => {
    expect.assertions(6);
    const ids = (category: string) => BUILDING_TYPES.filter((b) => b.category === category).map((b) => b.id).sort();

    expect(ids('Mines')).toEqual(['coal_mine', 'copper_mine', 'iron_mine', 'tin_mine', 'zinc_mine']);
    expect(ids('Quarries')).toEqual(['limestone_quarry', 'quarry', 'sand_quarry']);
    expect(ids('Metalworks')).toEqual(['bessemer_converter', 'blacksmith', 'brazier', 'copper_kiln', 'iron_smelter', 'steelsmith']);
    expect(ids('Steamworks Quarter')).toEqual(['brass_foundry', 'steam_engine_house', 'steam_works']);
    expect(ids('Kilns & Masonry')).toEqual(['concrete_mixer', 'glassworks']);
    expect(ids('Crafts')).toEqual(['paper_mill', 'pottery_studio', 'school_supply_depot']);
  });

  it('read a district straight from the building category', () => {
    expect.assertions(1);
    const mismatched = BUILDING_TYPES
      .filter((b) => getBuildingDistrict(b.id) !== undefined && getBuildingDistrict(b.id) !== b.category)
      .map((b) => b.id);

    expect(mismatched).toEqual([]);
  });

  it('map the districts of older saves onto their successors', () => {
    expect.assertions(4);
    expect(parseBoostableDistrict('Factory District')).toBe('Metalworks');
    expect(parseBoostableDistrict('Outskirts')).toBe('Mines');
    expect(parseBoostableDistrict('Crafts')).toBe('Crafts');
    expect(parseBoostableDistrict('Nowhere')).toBeUndefined();
  });

  it('never put a building in a district that cannot be boosted, or in an unlisted one', () => {
    expect.assertions(2);
    const districts = BUILDING_TYPES.map((b) => getBuildingDistrict(b.id));

    expect(districts.filter((d) => d !== undefined).every((d) => BOOSTABLE_DISTRICTS.includes(d!))).toBe(true);
    expect(['hut', 'shaman_hut', 'market'].map((id) => getBuildingDistrict(id))).toEqual([
      undefined, undefined, undefined,
    ]);
  });

  it('keep the smiths with the casters they boost', () => {
    expect.assertions(3);
    expect(JOB_DISTRICT['blacksmith']).toBe(JOB_DISTRICT['iron_caster']);
    expect(JOB_DISTRICT['steelsmith']).toBe(JOB_DISTRICT['steelworker']);
    expect(JOB_DISTRICT['bronze_caster']).toBe(JOB_DISTRICT['iron_caster']);
  });

  it('separate the metals, the masonry, the crafts, the mines and the quarries', () => {
    expect.assertions(6);
    expect(RESOURCE_DISTRICTS.get('bronze')).toEqual([JOB_DISTRICT['bronze_caster']]);
    expect(RESOURCE_DISTRICTS.get('concrete')).toEqual([JOB_DISTRICT['concrete_mixer_job']]);
    expect(RESOURCE_DISTRICTS.get('glass')).toEqual(RESOURCE_DISTRICTS.get('concrete'));
    expect(RESOURCE_DISTRICTS.get('clay')).toEqual(RESOURCE_DISTRICTS.get('paper'));
    expect(RESOURCE_DISTRICTS.get('copper')).toEqual(RESOURCE_DISTRICTS.get('coal'));
    expect(new Set([
      RESOURCE_DISTRICTS.get('bronze')![0],
      RESOURCE_DISTRICTS.get('concrete')![0],
      RESOURCE_DISTRICTS.get('clay')![0],
      RESOURCE_DISTRICTS.get('copper')![0],
      RESOURCE_DISTRICTS.get('stone')![0],
    ]).size).toBe(5);
  });
});

describe('the district the shamans boost', () => {
  const forge = MONUMENTS.find((m) => m.id === 'temple_of_the_grand_forge')!;
  const unknown = MONUMENTS.find((m) => m.id === 'monument_of_the_unknown')!;
  const originalCosts = [forge.baseCost, unknown.baseCost];

  afterEach(() => {
    forge.baseCost = originalCosts[0]!;
    unknown.baseCost = originalCosts[1]!;
  });

  /**
   * A world with two monuments being built: the forge's bill is all Cultural
   * District (sculpture), the unknown's all Research District (manuscript), so
   * each district's value is just that bill's value.
   */
  const monumentWorld = (opts: {
    forgeCost: number;
    unknownCost: number;
    forgeProgress?: number;
    unknownProgress?: number;
    forgeOn?: boolean;
    unknownOn?: boolean;
    mode?: string;
    current?: string;
  }): WorldState => {
    forge.baseCost = { sculpture: opts.forgeCost };
    unknown.baseCost = { manuscript: opts.unknownCost };

    const world = createTestWorld();

    world.monuments['temple_of_the_grand_forge'] = {
      completed: 0,
      progress: opts.forgeProgress ?? 1,
      building: opts.forgeOn ?? true,
    };
    world.monuments['monument_of_the_unknown'] = {
      completed: 0,
      progress: opts.unknownProgress ?? 1,
      building: opts.unknownOn ?? true,
    };
    world.shamanAttunement.mode = (opts.mode ?? DEFAULT_ATTUNEMENT_MODE) as WorldState['shamanAttunement']['mode'];
    world.shamanDistrict = (opts.current ?? DEFAULT_FALLBACK_DISTRICT) as WorldState['shamanDistrict'];
    world.lastPulseTime = 1e9;

    return world;
  };

  const settle = (world: WorldState): string => {
    const engine = new GameEngine(world);

    engine.runTicks(1);

    return engine.getShamanBoost().district;
  };

  it('offers every district except the Residential Block, Storage and Commercial Core', () => {
    expect.assertions(5);
    expect(new Set(BOOSTABLE_DISTRICTS).size).toBe(BOOSTABLE_DISTRICTS.length);
    expect(BOOSTABLE_DISTRICTS).not.toContain('Residential Block');
    expect(BOOSTABLE_DISTRICTS).not.toContain('Storage');
    expect(BOOSTABLE_DISTRICTS).not.toContain('Commercial Core');
    expect(SHAMAN_ATTUNEMENT_MODES.map((m) => m.id)).toHaveLength(5);
  });

  it('boosts the fallback district, Factory by default, when no monument is being built', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld());

    engine.runTicks(1);

    expect(engine.getShamanAttunement().fallbackDistrict).toBe(DEFAULT_FALLBACK_DISTRICT);
    expect(engine.getShamanBoost().district).toBe(DEFAULT_FALLBACK_DISTRICT);

    engine.setShamanAttunement({ fallbackDistrict: 'Quarries' });

    expect(engine.getShamanBoost().district).toBe('Quarries');
  });

  it('ignores a monument with no step paid, or switched off in the UI', () => {
    expect.assertions(2);
    expect(settle(monumentWorld({ forgeCost: 10, unknownCost: 100, forgeProgress: 0, unknownProgress: 0 })))
      .toBe(DEFAULT_FALLBACK_DISTRICT);
    expect(settle(monumentWorld({ forgeCost: 10, unknownCost: 100, unknownOn: false })))
      .toBe('Cultural District');
  });

  it('follows all monuments being built by remaining cost (the default)', () => {
    expect.assertions(2);
    // Cultural 10 × 110 = 1100 against Research 100 × 33 = 3300.
    expect(settle(monumentWorld({ forgeCost: 10, unknownCost: 100 }))).toBe('Research District');
    // Mostly built unknown: its remaining bill shrinks below the forge's.
    expect(settle(monumentWorld({ forgeCost: 10, unknownCost: 100, unknownProgress: 90 })))
      .toBe('Cultural District');
  });

  it('follows the cheapest or the most expensive monument by total cost', () => {
    expect.assertions(2);
    const base = { forgeCost: 10, unknownCost: 100, forgeProgress: 1, unknownProgress: 90 };

    expect(settle(monumentWorld({ ...base, mode: 'cheapest_total' }))).toBe('Cultural District');
    expect(settle(monumentWorld({ ...base, mode: 'priciest_total' }))).toBe('Research District');
  });

  it('follows the cheapest or the most expensive monument by remaining cost', () => {
    expect.assertions(2);
    // Forge remaining 99% of 1100; unknown remaining 10% of 3300.
    const base = { forgeCost: 10, unknownCost: 100, forgeProgress: 1, unknownProgress: 90 };

    expect(settle(monumentWorld({ ...base, mode: 'cheapest_remaining' }))).toBe('Research District');
    expect(settle(monumentWorld({ ...base, mode: 'priciest_remaining' }))).toBe('Cultural District');
  });

  it('breaks a tie between monuments in favor of the earliest in the catalog', () => {
    expect.assertions(2);
    // Sculpture 30 × 110 = 3300 = manuscript 100 × 33.
    const base = { forgeCost: 30, unknownCost: 100 };

    expect(settle(monumentWorld({ ...base, mode: 'cheapest_total' }))).toBe('Cultural District');
    expect(settle(monumentWorld({ ...base, mode: 'priciest_total' }))).toBe('Cultural District');
  });

  describe('resources that no longer need the shamans', () => {
    /**
     * The forge's bill is wood (Rural Countryside), the unknown's stone
     * (Quarries): both have a storage cap in the test world. The forge's wood
     * leads unless the rule drops it.
     */
    const FORGE_COST = 200;
    const UNKNOWN_COST = 100;

    const bills = (opts: Parameters<typeof monumentWorld>[0]): WorldState => {
      const world = monumentWorld(opts);

      forge.baseCost = { wood: opts.forgeCost };
      unknown.baseCost = { stone: opts.unknownCost };

      return world;
    };

    const capOf = (world: WorldState, resource: 'wood' | 'stone'): number =>
      getMaxStorageState(world, resource);

    it('drops a resource at the near-cap fraction with two steps in stock from the ranking', () => {
      expect.assertions(4);
      const world = bills({ forgeCost: FORGE_COST, unknownCost: UNKNOWN_COST });
      const cap = capOf(world, 'wood');
      const step = FORGE_COST / MONUMENT_STEPS;

      expect(cap * SHAMAN_NEAR_CAP_FRACTION).toBeGreaterThanOrEqual(SHAMAN_STEP_STOCK_MULTIPLE * step);
      expect(resolveShamanDistrict(world)).toBe('Rural Countryside');

      world.resources.wood = cap * SHAMAN_NEAR_CAP_FRACTION;

      expect(isBillLineSatisfied(world, 'wood', FORGE_COST)).toBe(true);
      expect(resolveShamanDistrict(world)).toBe('Quarries');
    });

    it('keeps a resource below the near-cap fraction in the ranking', () => {
      expect.assertions(2);
      const world = bills({ forgeCost: FORGE_COST, unknownCost: UNKNOWN_COST });

      world.resources.wood = capOf(world, 'wood') * SHAMAN_NEAR_CAP_FRACTION * 0.99;

      expect(isBillLineSatisfied(world, 'wood', FORGE_COST)).toBe(false);
      expect(resolveShamanDistrict(world)).toBe('Rural Countryside');
    });

    it('keeps a near-cap resource whose stock covers fewer than the required steps', () => {
      expect.assertions(2);
      const world = bills({ forgeCost: FORGE_COST, unknownCost: UNKNOWN_COST });
      const stock = capOf(world, 'wood') * SHAMAN_NEAR_CAP_FRACTION;
      // One step costs more than half the stock, so the stock covers under two.
      const copyAmount = stock * MONUMENT_STEPS;

      world.resources.wood = stock;

      expect(isBillLineSatisfied(world, 'wood', copyAmount)).toBe(false);
      expect(stock / (copyAmount / MONUMENT_STEPS)).toBeLessThan(SHAMAN_STEP_STOCK_MULTIPLE);
    });

    it('drops a resource at its cap even when the stock covers fewer than two steps', () => {
      expect.assertions(2);
      const world = bills({ forgeCost: FORGE_COST, unknownCost: UNKNOWN_COST });
      const cap = capOf(world, 'wood');
      const copyAmount = cap * MONUMENT_STEPS * SHAMAN_STEP_STOCK_MULTIPLE;

      world.resources.wood = cap;

      expect(isBillLineSatisfied(world, 'wood', copyAmount)).toBe(true);
      expect(resolveShamanDistrict(world)).toBe('Quarries');
    });

    it('never drops an uncapped resource', () => {
      expect.assertions(2);
      const world = bills({ forgeCost: FORGE_COST, unknownCost: UNKNOWN_COST });

      world.resources.geo_knowledge = 1e12;

      expect(RESOURCES.geo_knowledge.capped).toBe(false);
      expect(isBillLineSatisfied(world, 'geo_knowledge', 1)).toBe(false);
    });

    it('also steers which monument the cheapest and most expensive modes pick', () => {
      expect.assertions(2);
      const world = bills({ forgeCost: FORGE_COST, unknownCost: UNKNOWN_COST, mode: 'priciest_total' });

      expect(resolveShamanDistrict(world)).toBe('Rural Countryside');

      world.resources.wood = capOf(world, 'wood');

      expect(resolveShamanDistrict(world)).toBe('Quarries');
    });

    it('falls back to the fallback district when every line is satisfied', () => {
      expect.assertions(1);
      const world = bills({ forgeCost: FORGE_COST, unknownCost: UNKNOWN_COST, current: 'Rural Countryside' });

      world.resources.wood = capOf(world, 'wood');
      world.resources.stone = capOf(world, 'stone');

      expect(resolveShamanDistrict(world)).toBe(world.shamanAttunement.fallbackDistrict);
    });

    it('reads the remaining bill with the same rule', () => {
      expect.assertions(2);
      const world = bills({
        forgeCost: FORGE_COST, unknownCost: UNKNOWN_COST, mode: 'all_remaining', unknownProgress: 50,
      });

      expect(resolveShamanDistrict(world)).toBe('Rural Countryside');

      world.resources.wood = capOf(world, 'wood') * SHAMAN_NEAR_CAP_FRACTION;

      expect(resolveShamanDistrict(world)).toBe('Quarries');
    });
  });

  it('leaves influence lines out of a bill', () => {
    expect.assertions(1);
    const world = monumentWorld({ forgeCost: 10, unknownCost: 100 });

    forge.baseCost = { sculpture: 10, production_influence: 1e9 };

    expect(resolveShamanDistrict(world)).toBe('Research District');
  });

  it('holds the boost on the current district until a rival leads it by 10%', () => {
    expect.assertions(3);
    // Cultural remaining 1089. Research 5% ahead (35 × 33 × .99) does not move
    // the boost off Cultural; 20% ahead (40 × 33 × .99) does.
    expect(settle(monumentWorld({ forgeCost: 10, unknownCost: 35, current: 'Cultural District' })))
      .toBe('Cultural District');
    expect(settle(monumentWorld({ forgeCost: 10, unknownCost: 40, current: 'Cultural District' })))
      .toBe('Research District');
    // The same 5% lead is enough when the current district is further behind.
    expect(settle(monumentWorld({ forgeCost: 10, unknownCost: 35, current: 'Research District' })))
      .toBe('Research District');
  });

  it('keeps the attunement settings on the world, through a save, and ignores unknown values', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld());

    engine.setShamanAttunement({ mode: 'priciest_total', fallbackDistrict: 'Cultural District' });

    const loaded = deserializePayload(serializeState(engine.getState()));

    expect(loaded.shamanAttunement).toEqual({ mode: 'priciest_total', fallbackDistrict: 'Cultural District' });

    engine.setShamanAttunement({ mode: 'not-a-mode' as never, fallbackDistrict: 'Storage' as never });

    expect(engine.getShamanAttunement()).toEqual({ mode: 'priciest_total', fallbackDistrict: 'Cultural District' });
  });

  it('carries the settings into a rebirth, with an empty pool', () => {
    expect.assertions(4);
    const world = createTestWorld({
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      researchedTechs: ['astronomy'],
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
    });

    world.worldMana = 80;

    const engine = new GameEngine(world);

    engine.setShamanAttunement({ mode: 'cheapest_total', fallbackDistrict: 'Quarries' });

    expect(engine.beginRebirth()).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);
    expect(engine.getShamanAttunement()).toEqual({ mode: 'cheapest_total', fallbackDistrict: 'Quarries' });
    expect(engine.getWorldMana()).toBe(0);
  });
});

describe('the district boost', () => {
  const lumberjackAndQuarrier = (shamans: number, pool: number, district: string): GameEngine => {
    const world = shamanWorld(shamans, {
      population: 6,
      buildings: [...Array.from({ length: shamans }, () => 'shaman_hut'), 'lumberjack', 'quarry'],
      workers: { shaman: shamans, lumberjack: 1, quarrier: 1 },
    });

    world.worldMana = pool;
    world.shamanAttunement.fallbackDistrict = district as WorldState['shamanDistrict'];
    world.shamanDistrict = district as WorldState['shamanDistrict'];

    return new GameEngine(world);
  };

  const gained = (engine: GameEngine, resource: 'wood' | 'stone'): number => {
    const before = engine.getState().resources[resource];

    engine.runTicks(1);

    return engine.getState().resources[resource] - before;
  };

  it('is 1 + the coefficient times log10(1 + captured per second)', () => {
    expect.assertions(3);
    expect(getManaBoostFor(0)).toBe(1);
    expect(getManaBoostFor(9)).toBeCloseTo(1 + MANA_BOOST_COEF, 10);
    expect(getManaBoostFor(99)).toBeCloseTo(1 + 2 * MANA_BOOST_COEF, 10);
  });

  it('multiplies only the jobs whose building is in the boosted district', () => {
    expect.assertions(5);
    const control = lumberjackAndQuarrier(0, 0, 'Rural Countryside');
    const boosted = lumberjackAndQuarrier(1, 200, 'Rural Countryside');

    const expected = getManaBoostFor(200 * MANA_PULL_RATE);

    expect(expected).toBeGreaterThan(1);
    expect(boosted.getShamanBoost()).toEqual({ district: 'Rural Countryside', boost: expected });

    const wood = gained(boosted, 'wood');
    const stone = gained(boosted, 'stone');

    expect(wood / gained(control, 'wood')).toBeCloseTo(expected, 8);
    expect(stone / gained(control, 'stone')).toBeCloseTo(1, 8);
    expect(boosted.getTickRates().wood).toBeGreaterThan(0);
  });

  it('boosts whichever district is selected, and keeps the rate panel in step with the tick', () => {
    expect.assertions(3);
    const control = lumberjackAndQuarrier(0, 0, 'Quarries');
    const boosted = lumberjackAndQuarrier(1, 200, 'Quarries');
    const expected = getManaBoostFor(200 * MANA_PULL_RATE);

    const controlRate = control.getTickRates();
    const boostedRate = boosted.getTickRates();

    expect(boostedRate.stone / controlRate.stone).toBeCloseTo(expected, 8);
    expect(boostedRate.wood / controlRate.wood).toBeCloseTo(1, 8);
    expect(gained(boosted, 'stone') / gained(control, 'stone')).toBeCloseTo(expected, 8);
  });

  it('is x1 with an empty pool, never a stall', () => {
    expect.assertions(2);
    const engine = lumberjackAndQuarrier(1, 0, 'Rural Countryside');

    expect(engine.getShamanBoost().boost).toBe(1);
    expect(gained(engine, 'wood')).toBeGreaterThan(0);
  });
});
