import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { RESOURCES } from '../../data/resources.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { getBuildingBaseCost, getBuildingDisplayName, getBuildingType } from '../../data/buildings.js';

/**
 * The Steel Age tier: steel production → the Bessemer Converter and its
 * steelworker, then the steelsmith whose tool boost multiplies with the
 * bronzesmith's and blacksmith's. The steel line sits behind the first
 * finished monument (the Inspiring Faith skill) and ranges from 9500 up
 */
const STEEL_TOOL_TECHS = [
  'steel_hoe',
  'steel_axe',
  'steel_chisel',
  'steel_pick',
  'steel_kiln',
  'steel_mixer',
  'steel_press',
  'steel_machete',
] as const;

describe('the steel tech line', () => {
  it('the steel tool techs cost more research than Steel Production', () => {
    expect.assertions(1);
    const costs = STEEL_TOOL_TECHS.map((id) => TECHNOLOGIES[id].researchCost);
    expect(Math.min(...costs)).toBeGreaterThan(TECHNOLOGIES.steel_production.researchCost);
  });

  it('steel production needs the first monument (Inspiring Faith) and every tool tech sits behind it', () => {
    expect.assertions(9);
    expect(TECHNOLOGIES.steel_production.requiresSkills).toContain('inspiring_faith');
    for (const id of STEEL_TOOL_TECHS) {
      expect(TECHNOLOGIES[id].prereqs, id).toContain('steel_production');
    }
  });
});

describe('steel buildings', () => {
  it('cost concrete and iron ingots and no raw materials', () => {
    expect.assertions(6);
    for (const id of ['bessemer_converter', 'steelsmith']) {
      const type = getBuildingType(id)!;
      expect(Object.keys(type.cost).sort(), id).toEqual(['concrete', 'iron']);
      // Priced against a late save's ~2.13k storage of each.
      for (const amount of Object.values(type.cost)) {
        expect(amount).toBeLessThan(2130);
      }
    }
  });

  it('the furnace is behind steel production; the City Center stores the steel', () => {
    expect.assertions(3);
    const type = getBuildingType('bessemer_converter')!;
    expect(type.requiresTechs).toEqual(['steel_production']);
    expect(type.storageBonus?.steel).toBeUndefined();
    const engine = new GameEngine(createTestWorld({ researchedTechs: ['steel_production'] }));
    expect(engine.getMaxStorage('steel')).toBe(createInitialState().cityCenter.storage.steel);
  });

  it('the steelsmith is revealed by any steel tool tech', () => {
    expect.assertions(1);
    const type = getBuildingType('steelsmith')!;
    expect(type.requiresTechs).toEqual({ or: [...STEEL_TOOL_TECHS] });
  });
});

describe('the steelworker', () => {
  it('consumes iron and coal to produce steel', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['bessemer_converter'],
      unlockedBuildings: ['bessemer_converter'],
      researchedTechs: ['steel_production'],
      workers: { steelworker: 1 },
      resources: { iron: 100, coal: 100 },
    }));

    const rates = engine.getTickRates();
    const job = JOBS['steelworker']!;
    expect(rates.steel).toBeCloseTo(job.production.steel!, 5);
    expect(rates.iron).toBeCloseTo(-job.consumption.iron!, 5);
    expect(rates.coal).toBeCloseTo(-job.consumption.coal!, 5);
  });

  it('produces nothing without coal', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['bessemer_converter'],
      unlockedBuildings: ['bessemer_converter'],
      researchedTechs: ['steel_production'],
      workers: { steelworker: 1 },
      resources: { iron: 100, coal: 0 },
    }));

    expect(engine.getTickRates().steel).toBe(0);
  });

  it('steel is a manufactured resource worth more than the iron and coal it eats', () => {
    expect.assertions(2);
    expect(RESOURCES.steel.category).toBe('manufactured');
    expect(RESOURCES.steel.baseFactor).toBeGreaterThan(RESOURCES.iron.baseFactor);
  });
});

describe('the steelsmith tool boost', () => {
  const pickTargets = JOBS['steelsmith']!.boosts!.byTech!['steel_pick'] as Record<string, number>;
  const pickRate = pickTargets['iron_miner']!;
  const minerRate = JOBS['iron_miner']!.production.iron_ore!;

  const mine = (steel: number, researchedTechs: string[], extra: { blacksmith?: number } = {}) =>
    new GameEngine(createTestWorld({
      buildings: ['steelsmith', 'blacksmith', 'iron_mine'],
      unlockedBuildings: ['steelsmith', 'blacksmith', 'iron_mine'],
      researchedTechs,
      workers: { iron_miner: 1, steelsmith: 1, ...extra },
      resources: { steel, iron: 100 },
    }));

  it('boosts a tool job when the matching tech is researched', () => {
    expect.assertions(1);
    const engine = mine(100, ['steel_pick', 'iron_mining']);
    expect(engine.getTickRates().iron_ore).toBeCloseTo(minerRate * (1 + pickRate), 5);
  });

  it('a steelsmith with no steel grants no boost', () => {
    expect.assertions(1);
    const engine = mine(0, ['steel_pick', 'iron_mining']);
    expect(engine.getTickRates().iron_ore).toBeCloseTo(minerRate, 5);
  });

  it('multiplies with the blacksmith rather than adding', () => {
    expect.assertions(1);
    const engine = mine(100, ['steel_pick', 'iron_pick', 'iron_mining'], { blacksmith: 1 });
    const ironPerWorker = JOBS['blacksmith']!.boosts!.perWorker;
    expect(engine.getTickRates().iron_ore).toBeCloseTo(minerRate * (1 + pickRate) * (1 + ironPerWorker), 5);
  });
});

describe('the Optimized Coal Efforts boost', () => {
  const coalTargets = JOBS['steelsmith']!.boosts!.byTech!['optimized_coal'] as Record<string, number>;
  const coalRate = coalTargets['coal_miner']!;
  const minerRate = JOBS['coal_miner']!.production.coal!;

  const mine = (steel: number, researchedTechs: string[]) =>
    new GameEngine(createTestWorld({
      buildings: ['steelsmith', 'coal_mine'],
      unlockedBuildings: ['steelsmith', 'coal_mine'],
      researchedTechs,
      workers: { coal_miner: 1, steelsmith: 1 },
      resources: { steel, coal: 100 },
    }));

  it('sits in the Steam Age behind Professional Explorers and Steam-Driven Steelmaking', () => {
    expect.assertions(3);
    const tech = TECHNOLOGIES['optimized_coal'];
    expect(tech.period).toBe('steam_age');
    expect(tech.prereqs).toContain('professional_explorers');
    expect(tech.prereqs).toContain('steam_steel');
  });

  it('is a small boost to the coal miner only', () => {
    expect.assertions(3);
    expect(Object.keys(coalTargets)).toEqual(['coal_miner']);
    expect(coalRate).toBeGreaterThan(0);
    expect(coalRate).toBeLessThan(JOBS['steelsmith']!.boosts!.perWorker);
  });

  it('boosts coal mining once researched, if the steelsmith has steel', () => {
    expect.assertions(2);
    const boosted = mine(100, ['coal_mining', 'optimized_coal']).getTickRates().coal;
    const dry = mine(0, ['coal_mining', 'optimized_coal']).getTickRates().coal;
    expect(boosted).toBeCloseTo(minerRate * (1 + coalRate), 5);
    expect(dry).toBeCloseTo(minerRate, 5);
  });
});

describe('urban rowhomes', () => {
  const world = (researchedTechs: string[]) => new GameEngine(createTestWorld({
    buildings: ['hut', 'hut'],
    researchedTechs,
  }));
  const hutHousing = (engine: GameEngine) =>
    engine.getHousingBreakdown().find((e) => /^(Hut|Rowhome) /.test(e.label))!.value;
  const hutCost = (researchedTechs: string[]) =>
    getBuildingBaseCost(getBuildingType('hut')!, new Set(researchedTechs));

  it('each hut houses one more person once researched', () => {
    expect.assertions(1);
    expect(hutHousing(world(['urban_rowhomes']))).toBe(hutHousing(world([])) + 2);
  });

  it('renames the hut to Rowhome once researched', () => {
    expect.assertions(2);
    const hut = getBuildingType('hut')!;
    expect(getBuildingDisplayName(hut, new Set())).toBe('Hut');
    expect(getBuildingDisplayName(hut, new Set(['urban_rowhomes']))).toBe('Rowhome');
  });

  it('adds 5 clay to the hut base cost once researched', () => {
    expect.assertions(2);
    expect(hutCost([]).clay).toBeUndefined();
    expect(hutCost(['urban_rowhomes']).clay).toBe(5);
  });
});
