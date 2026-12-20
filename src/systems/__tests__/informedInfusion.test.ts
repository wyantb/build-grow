import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getAetherEfficiencyState, getManaCaptures } from '../manaSystem.js';
import { getJobWarnings } from '../jobWarnings.js';
import { getBuildingCap, getBuildingDisplayName, getBuildingScaledCost, getBuildingType } from '../../data/buildings.js';
import { FAITH_BUYS } from '../../data/faithBuys.js';
import { JOBS } from '../../data/jobs.js';
import { RESOURCES } from '../../data/resources.js';
import type { CappedResource } from '../../data/resources.js';
import { SKILLS } from '../../data/skills.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { createInitialVillages } from '../../data/villages.js';
import { createInitialState } from '../../types/worldState.js';
import type { WorldState } from '../../types/worldState.js';

/** Infusion world: a chamber, a hall, a lattice and a rich pool so efficiency is full. */
const infusionWorld = (workers: Record<string, number>, extra: Partial<Parameters<typeof createTestWorld>[0]> = {}): WorldState => {
  const world = createTestWorld({
    population: 20,
    buildings: ['infusion_chamber', 'steel_infusion_hall', 'infusion_lattice'],
    researchedTechs: ['aether_infusion', 'steel_infuser', 'influenced_infusions'],
    skills: ['mana_knowledge'],
    workers,
    resources: { oil: 100, steel: 100 },
    ...extra,
  });

  world.worldMana = 1e6;
  world.lastPulseTime = 1e9;

  return world;
};

describe('Aether Study and Informed Infusion', () => {
  it('Atlantis (the sixth village) grants Aether Study when it turns friendly', () => {
    expect.assertions(2);
    const villages = createInitialVillages();

    expect(villages[5]!.name).toBe('Atlantis');
    expect(villages[5]!.friendlyGrantsSkill).toBe(SKILLS.aether_study.id);
  });

  it('Foundation - Informed Infusion is a one-time Faith buy that needs Aether Study', () => {
    expect.assertions(6);
    const buy = FAITH_BUYS.foundation_informed_infusion;
    const withFaith = (skills: string[]): GameEngine => {
      const engine = new GameEngine(createTestWorld({ skills }));

      engine.getState().prestige.faithPower = buy.cost;

      return engine;
    };

    expect(buy.repeatable).toBe(false);
    expect(buy.requiresSkills).toEqual([SKILLS.aether_study.id]);
    expect(withFaith([]).purchaseFaithBuy('foundation_informed_infusion')).toBe(false);

    const engine = withFaith([SKILLS.aether_study.id]);

    expect(engine.purchaseFaithBuy('foundation_informed_infusion')).toBe(true);
    expect(engine.getState().prestige.skills).toContain(buy.grantsSkill);
    expect(engine.getState().prestige.faithPower).toBe(0);
  });

  it('Influenced Infusions needs that skill, and is a fusion age tech with levels', () => {
    expect.assertions(6);
    const tech = TECHNOLOGIES.influenced_infusions;
    const world = createTestWorld({ researchedTechs: [...tech.prereqs], resources: { research: tech.researchCost } });
    const without = new GameEngine(world);

    expect(tech.period).toBe('fusion_age');
    expect(tech.infinite).toBe(true);
    expect(tech.scaleFactor).toBeGreaterThan(1);
    expect(tech.requiresSkills).toEqual([FAITH_BUYS.foundation_informed_infusion.grantsSkill]);
    expect(without.canResearch('influenced_infusions')).toBe(false);

    world.prestige.skills = [...tech.requiresSkills!];

    expect(new GameEngine(world).canResearch('influenced_infusions')).toBe(true);
  });

  it('the Infusion Lattice is limited by the levels of Influenced Infusions', () => {
    expect.assertions(3);
    const lattice = getBuildingType('infusion_lattice')!;
    const researched = new Set(['influenced_infusions']);

    expect(lattice.requiresTechs).toEqual(['influenced_infusions']);
    expect(getBuildingCap(lattice, researched, {}, { influenced_infusions: 1 })).toBe(1);
    expect(getBuildingCap(lattice, researched, {}, { influenced_infusions: 3 })).toBe(3);
  });
});

describe('the lattice tuner', () => {
  const coef = JOBS['lattice_tuner']!.boosts!.worldInfluenceCoef!;
  const rate = (world: WorldState, key: 'infused_oil' | 'infused_steel' | 'oil' | 'steel'): number =>
    new GameEngine(world).getTickRates()[key];

  it('boosts infuser output by 1 + coef x log10(World Influence), tracking the current World Influence', () => {
    expect.assertions(3);
    const plain = infusionWorld({ infuser: 1 }, { resources: { oil: 100, cultural_influence: 1e12 } });
    const tuned = infusionWorld({ infuser: 1, lattice_tuner: 1 }, { resources: { oil: 100, cultural_influence: 1e12 } });
    const poorer = infusionWorld({ infuser: 1, lattice_tuner: 1 }, { resources: { oil: 100, cultural_influence: 1e6 } });

    expect(rate(tuned, 'infused_oil') / rate(plain, 'infused_oil')).toBeCloseTo(1 + coef * 12, 6);
    expect(rate(poorer, 'infused_oil') / rate(plain, 'infused_oil')).toBeCloseTo(1 + coef * 6, 6);
    expect(1 + coef * 12).toBeCloseTo(1.24, 2);
  });

  it('adds nothing at or below 1 World Influence', () => {
    expect.assertions(1);
    const plain = infusionWorld({ infuser: 1 });
    const tuned = infusionWorld({ infuser: 1, lattice_tuner: 1 });

    expect(rate(tuned, 'infused_oil')).toBeCloseTo(rate(plain, 'infused_oil'), 12);
  });

  it('boosts the steel infuser too, without extra aether capture or input burn', () => {
    expect.assertions(5);
    const resources = { oil: 100, steel: 100, cultural_influence: 1e12 };
    const plain = infusionWorld({ infuser: 1, steel_infuser: 1 }, { resources });
    const tuned = infusionWorld({ infuser: 1, steel_infuser: 1, lattice_tuner: 1 }, { resources });
    const plainEngine = new GameEngine(plain);
    const tunedEngine = new GameEngine(tuned);

    expect(rate(tuned, 'infused_steel') / rate(plain, 'infused_steel')).toBeCloseTo(1 + coef * 12, 6);
    expect(getManaCaptures(tunedEngine.getState()).get('infuser'))
      .toBe(getManaCaptures(plainEngine.getState()).get('infuser'));
    expect(getManaCaptures(tunedEngine.getState()).get('steel_infuser'))
      .toBe(getManaCaptures(plainEngine.getState()).get('steel_infuser'));
    expect(rate(tuned, 'oil')).toBeCloseTo(rate(plain, 'oil'), 12);
    expect(rate(tuned, 'steel')).toBeCloseTo(rate(plain, 'steel'), 12);
  });

  it('shows what it grants in the granter breakdown', () => {
    expect.assertions(2);
    const engine = new GameEngine(infusionWorld({ infuser: 1, lattice_tuner: 1 }, { resources: { oil: 100, cultural_influence: 1e12 } }));
    const entries = engine.getGranterBreakdown('lattice_tuner')!.entries;

    expect(entries.map((entry) => entry.jobId)).toEqual(['infuser', 'steel_infuser']);
    expect(entries[0]!.boost).toBeCloseTo(coef * 12, 6);
  });
});

describe('the steel infuser', () => {
  it('is a steel age tech that needs the village 5 skill, with a hall limited by its levels', () => {
    expect.assertions(7);
    const tech = TECHNOLOGIES.steel_infuser;
    const hall = getBuildingType('steel_infusion_hall')!;

    expect(tech.period).toBe('steel');
    expect(tech.requiresSkills).toEqual(['mana_knowledge']);
    expect(tech.infinite).toBe(true);
    expect(hall.requiresTechs).toEqual(['steel_infuser']);
    expect(JOBS['steel_infuser']!.buildingId).toBe(hall.id);
    expect(getBuildingCap(hall, new Set(['steel_infuser']), {}, { steel_infuser: 2 })).toBe(2);
    expect(RESOURCES.infused_steel.production).toBe('steel_infuser');
  });

  it('turns steel into infused steel, burning the job table\'s steel per unit made', () => {
    expect.assertions(4);
    const engine = new GameEngine(infusionWorld({ steel_infuser: 1 }));
    const idle = new GameEngine(infusionWorld({ steel_infuser: 0 }));
    const rates = engine.getTickRates();
    const burned = idle.getTickRates().steel - rates.steel;
    const job = JOBS['steel_infuser']!;

    expect(getAetherEfficiencyState(engine.getState(), 'steel_infuser')).toBe(1);
    expect(rates.infused_steel).toBeGreaterThan(0);
    expect(burned / rates.infused_steel).toBeCloseTo(job.consumption.steel! / job.production.infused_steel!, 5);
    expect(getJobWarnings(engine.getState()).some((w) => w.kind === 'starved_infuser')).toBe(false);
  });

  it('warns when starved of aether', () => {
    expect.assertions(2);
    const world = infusionWorld({ steel_infuser: 1 });

    world.worldMana = 1;
    const engine = new GameEngine(world);

    expect(engine.getTickRates().infused_steel).toBe(0);
    expect(getJobWarnings(engine.getState()).some((w) => w.kind === 'starved_infuser' && w.jobId === 'steel_infuser')).toBe(true);
  });

  it('makes nothing without steel', () => {
    expect.assertions(1);
    const engine = new GameEngine(infusionWorld({ steel_infuser: 1 }, { resources: { steel: 0 } }));

    expect(engine.getTickRates().infused_steel).toBe(0);
  });
});

describe('Infused Warehouses', () => {
  const warehouseTech = TECHNOLOGIES.infused_warehouses;
  const shed = getBuildingType('shed')!;
  const engineWith = (techs: string[], sheds: number): GameEngine => new GameEngine(createTestWorld({
    // The techs that reveal the stored resources, which have no storage until then.
    researchedTechs: ['steel_infuser', 'steel_production', 'steam_parts', 'zinc_supply', 'masonry', 'glassblowing', 'coal_mining', ...techs],
    buildings: Array.from({ length: sheds }, () => 'shed'),
  }));

  it('follows Steel Infuser and is paid in infused steel the city center can hold', () => {
    expect.assertions(3);
    expect(warehouseTech.prereqs).toEqual(['steel_infuser']);
    expect(warehouseTech.materialCost?.infused_steel).toBeGreaterThan(0);
    expect(createInitialState().cityCenter.storage.infused_steel).toBeGreaterThanOrEqual(warehouseTech.materialCost!.infused_steel!);
  });

  it('renames sheds to Warehouse', () => {
    expect.assertions(2);
    expect(getBuildingDisplayName(shed, new Set(['bronze_reinforcement', 'iron_reinforcement']))).not.toBe('Warehouse');
    expect(getBuildingDisplayName(shed, new Set(['bronze_reinforcement', 'infused_warehouses']))).toBe('Warehouse');
  });

  it('adds the steam-age and infused stock to each shed, and a bit more of what it held', () => {
    expect.assertions(11);
    const before = engineWith([], 2);
    const after = engineWith(['infused_warehouses'], 2);
    const added = (key: CappedResource): number => after.getMaxStorage(key) - before.getMaxStorage(key);
    const bonus = shed.storageBonusUpgrades!.find((u) => u.requiresTech === 'infused_warehouses')!.bonus;

    for (const key of ['coal', 'zinc', 'lime', 'sand', 'steel', 'brass', 'steam_parts', 'infused_steel'] as const) {
      expect(bonus[key], key).toBeGreaterThan(0);
    }
    expect(added('wood')).toBe(2 * bonus.wood!);
    expect(added('steel')).toBe(2 * bonus.steel!);
    expect(added('infused_steel')).toBe(2 * bonus.infused_steel!);
  });
});

describe('Secure Energy Storage and the Oil Tank', () => {
  const tank = getBuildingType('oil_tank')!;

  it('follows Steel Infuser and unlocks a countryside Oil Tank that costs infused steel and concrete', () => {
    expect.assertions(5);
    expect(TECHNOLOGIES.secure_energy_storage.prereqs).toContain('steel_infuser');
    expect(tank.requiresTechs).toEqual(['secure_energy_storage']);
    expect(tank.category).toBe('Rural Countryside');
    expect(tank.cost.infused_steel).toBeGreaterThan(0);
    expect(tank.cost.concrete).toBeGreaterThan(0);
  });

  it('each tank raises the infused oil cap above the city center\'s', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['aether_infusion', 'steel_infuser', 'secure_energy_storage'],
      buildings: ['oil_tank', 'oil_tank', 'oil_tank'],
    }));
    const base = createInitialState().cityCenter.storage.infused_oil;

    expect(tank.storageBonus!.infused_oil).toBeGreaterThan(0);
    expect(engine.getMaxStorage('infused_oil')).toBe(base + 3 * tank.storageBonus!.infused_oil!);
  });

  it('has no count limit, and the tenth tank\'s infused steel fits the city center cap', () => {
    expect.assertions(2);
    const tenthCost = getBuildingScaledCost(tank, 9, new Set());

    expect(getBuildingCap(tank, new Set(), {})).toBe(Number.POSITIVE_INFINITY);
    expect(tenthCost.infused_steel).toBeLessThanOrEqual(createInitialState().cityCenter.storage.infused_steel);
  });
});
