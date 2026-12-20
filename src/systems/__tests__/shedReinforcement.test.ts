import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import type { Technology, TechnologyId } from '../../data/technologies.js';
import type { CappedResource } from '../../data/resources.js';
import {
  getBuildingDisplayName,
  getBuildingScaledCost,
  getEffectiveStorageBonus,
  getBuildingType,
} from '../../data/buildings.js';

const shed = getBuildingType('shed')!;
const upgradeFor = (tech: string) =>
  shed.storageBonusUpgrades!.find((u) => u.requiresTech === tech)!;
const costUpgradeFor = (tech: string) =>
  shed.costUpgrades!.find((u) => u.requiresTech === tech)!;
const capUpgradeFor = (tech: string) =>
  shed.maxBuildingUpgrades!.find((u) => u.requiresTech === tech)!;

// Techs that gate each resource's cap, plus the reinforcement line.
const ALL_GATES: TechnologyId[] = [
  'clay_making', 'mining', 'bronze_alloy', 'iron_mining', 'iron_smelting',
  'masonry', 'glassblowing',
];

/** The cap of `resource` with `sheds` sheds and `techs` researched, less the no-shed cap. */
const shedContribution = (
  resource: CappedResource,
  sheds: number,
  techs: TechnologyId[],
  workers: Record<string, number> = {},
): number => {
  const withSheds = new GameEngine(createTestWorld({
    buildings: Array(sheds).fill('shed'),
    researchedTechs: techs,
    workers,
  }));
  const without = new GameEngine(createTestWorld({ researchedTechs: techs, workers }));

  return withSheds.getMaxStorage(resource) - without.getMaxStorage(resource);
};

describe('shed reinforcement techs', () => {
  it.each(['bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed'])(
    '%s has a material cost matching the shed\'s build-cost upgrade resource',
    (id) => {
      expect.assertions(2);
      const tech: Technology = TECHNOLOGIES[id as TechnologyId];
      const upgradeResources = Object.keys(costUpgradeFor(id).cost);

      expect(tech.materialCost).toBeDefined();
      expect(Object.keys(tech.materialCost!)).toEqual(upgradeResources);
    },
  );

  it('a tech\'s period is never earlier than its prereqs\' (reinforcement techs)', () => {
    expect.assertions(2);
    const order = (id: string) =>
      TECHNOLOGIES[id as keyof typeof TECHNOLOGIES].period;

    expect(order('bronze_alloy')).toBe(order('bronze_reinforcement'));
    expect(order('iron_smelting')).toBe(order('iron_reinforcement'));
  });

  it('reinforced_concrete_shed follows iron_reinforcement and urbanism', () => {
    expect.assertions(2);
    const tech = TECHNOLOGIES.reinforced_concrete_shed;

    expect(tech.prereqs).toEqual(expect.arrayContaining(['iron_reinforcement', 'urbanism']));
    expect(tech.materialCost).toBeDefined();
  });
});

describe('shed storage upgrades', () => {
  it('a bare shed adds exactly its base storage bonus', () => {
    expect.assertions(3);
    const bonus = shed.storageBonus!;

    expect(shedContribution('wood', 2, ['clay_making'])).toBe(2 * bonus.wood!);
    expect(shedContribution('clay', 2, ['clay_making'])).toBe(2 * bonus.clay!);
    // The bronze cap is gated by a tech not researched here.
    expect(shedContribution('bronze', 2, ['clay_making'])).toBe(0);
  });

  it('bronze_reinforcement adds its upgrade bonus to every shed', () => {
    expect.assertions(4);
    const techs: TechnologyId[] = ['clay_making', 'bronze_alloy', 'mining'];
    const before = new Map<CappedResource, number>();
    const resources = Object.keys(upgradeFor('bronze_reinforcement').bonus) as CappedResource[];
    for (const r of resources) {
      before.set(r, shedContribution(r, 2, techs));
    }
    const after = [...techs, 'bronze_reinforcement' as TechnologyId];
    const bonus = upgradeFor('bronze_reinforcement').bonus;

    for (const r of ['copper', 'tin', 'paper', 'bronze'] as CappedResource[]) {
      expect(shedContribution(r, 2, after) - before.get(r)!).toBe(2 * bonus[r]!);
    }
  });

  it('bronze_reinforcement expands the base resources too', () => {
    expect.assertions(3);
    const techs: TechnologyId[] = ['clay_making', 'bronze_alloy', 'mining'];
    const bonus = upgradeFor('bronze_reinforcement').bonus;

    for (const r of ['wood', 'stone', 'clay'] as CappedResource[]) {
      const gain = shedContribution(r, 2, [...techs, 'bronze_reinforcement']) - shedContribution(r, 2, techs);
      expect(gain).toBe(2 * bonus[r]!);
    }
  });

  it('existing sheds upgrade instantly when the tech is researched', () => {
    expect.assertions(2);
    const tech = TECHNOLOGIES.bronze_reinforcement;
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed', 'shed'],
      resources: { research: tech.researchCost, ...tech.materialCost },
      researchedTechs: ['bronze_alloy'],
    }));
    const before = engine.getMaxStorage('bronze');

    expect(engine.researchTechnology('bronze_reinforcement')).toBe(true);
    expect(engine.getMaxStorage('bronze') - before)
      .toBe(2 * upgradeFor('bronze_reinforcement').bonus.bronze!);
  });

  it('upgrade tiers stack: iron adds its bonus on top of bronze\'s', () => {
    expect.assertions(2);
    const techs: TechnologyId[] = [...ALL_GATES, 'bronze_reinforcement'];
    const withIron = [...techs, 'iron_reinforcement' as TechnologyId];

    expect(shedContribution('iron', 1, withIron) - shedContribution('iron', 1, techs))
      .toBe(upgradeFor('iron_reinforcement').bonus.iron);
    expect(shedContribution('wood', 1, withIron))
      .toBe(shed.storageBonus!.wood! + upgradeFor('bronze_reinforcement').bonus.wood!
        + upgradeFor('iron_reinforcement').bonus.wood!);
  });

  it('the ceramist multiplier applies to the full reinforced bonus', () => {
    expect.assertions(1);
    const techs: TechnologyId[] = ['clay_making', 'bronze_alloy', 'mining', 'bronze_reinforcement'];
    const plain = shedContribution('wood', 1, techs);
    const withCeramists = shedContribution('wood', 1, techs, { ceramist: 2 });

    // The multiplier is above 1 and scales the base and the upgrade together.
    expect(withCeramists).toBeGreaterThan(plain);
  });

  it('the storage breakdown includes the reinforced bonus', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed'],
      researchedTechs: ['bronze_alloy', 'mining', 'bronze_reinforcement'],
    }));

    const shedEntry = engine.getStorageBreakdown('bronze').find((e) => e.label === 'Shed');
    expect(shedEntry).toBeDefined();
    expect(shedEntry!.value).toBe(upgradeFor('bronze_reinforcement').bonus.bronze);
  });

  it('ceramists do not inflate non-shed buildings storage (cap matches breakdown)', () => {
    expect.assertions(2);
    // The ceramist multiplier applies to sheds only, never to other
    // buildings' storage bonuses (theatres plays, library research, ...),
    // and the cap must agree with the per-building breakdown.
    const world = { buildings: ['theatre', 'theatre'], researchedTechs: ['drama' as TechnologyId] };
    const plain = new GameEngine(createTestWorld(world));
    const withCeramists = new GameEngine(createTestWorld({ ...world, workers: { ceramist: 3 } }));
    const breakdownSum = withCeramists.getStorageBreakdown('plays')
      .reduce((sum, e) => sum + e.value, 0);

    expect(withCeramists.getMaxStorage('plays')).toBe(plain.getMaxStorage('plays'));
    expect(breakdownSum).toBeCloseTo(withCeramists.getMaxStorage('plays'), 5);
  });
});

describe('shed build cost upgrades', () => {
  it('a bare shed costs its base cost and nothing from the upgrades', () => {
    expect.assertions(3);
    const cost = getBuildingScaledCost(shed, 0, new Set());

    expect(cost.wood).toBe(shed.cost.wood);
    expect(cost.stone).toBe(shed.cost.stone);
    expect(cost.bronze).toBe(0);
  });

  it('each reinforcement tech adds its upgrade cost, on top of the earlier ones', () => {
    expect.assertions(4);
    const bronze = getBuildingScaledCost(shed, 0, new Set(['bronze_reinforcement']));
    const iron = getBuildingScaledCost(shed, 0, new Set(['bronze_reinforcement', 'iron_reinforcement']));

    expect(bronze.bronze).toBe(costUpgradeFor('bronze_reinforcement').cost.bronze);
    expect(bronze.iron).toBe(0);
    expect(iron.bronze).toBe(costUpgradeFor('bronze_reinforcement').cost.bronze);
    expect(iron.iron).toBe(costUpgradeFor('iron_reinforcement').cost.iron);
  });

  it('the tech-gated cost scales with building count', () => {
    expect.assertions(1);
    const base = costUpgradeFor('bronze_reinforcement').cost.bronze!;
    const cost = getBuildingScaledCost(shed, 2, new Set(['bronze_reinforcement']));

    // Same scaling as the base cost: more copies, strictly more bronze.
    expect(cost.bronze).toBeGreaterThan(base);
  });

  it('the engine charges the tech-gated cost when building a shed', () => {
    expect.assertions(3);
    const need = costUpgradeFor('bronze_reinforcement').cost.bronze!;
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['bronze_reinforcement'],
      // Enough wood/stone but one short of the bronze-gated cost.
      resources: { wood: 1000, stone: 1000, bronze: need - 1 },
    }));

    expect(engine.addBuilding('shed')).toBe(false);

    engine.getState().resources.bronze = need;
    expect(engine.addBuilding('shed')).toBe(true);
    expect(engine.getState().resources.bronze).toBe(0);
  });

  it('the engine does not charge bronze before bronze_reinforcement', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      resources: { wood: 1000, stone: 1000, bronze: 0 },
    }));

    expect(engine.addBuilding('shed')).toBe(true);
  });
});

describe('shed display name', () => {
  it('returns "Shed" with no reinforcement techs', () => {
    expect.assertions(1);
    expect(getBuildingDisplayName(shed, new Set())).toBe('Shed');
  });

  it('returns "Bronze Shed" after bronze_reinforcement', () => {
    expect.assertions(1);
    expect(getBuildingDisplayName(shed, new Set(['bronze_reinforcement'])))
      .toBe('Bronze Shed');
  });

  it('returns "Iron Shed" after iron_reinforcement (highest tier wins)', () => {
    expect.assertions(1);
    expect(
      getBuildingDisplayName(shed, new Set(['bronze_reinforcement', 'iron_reinforcement'])),
    ).toBe('Iron Shed');
  });

  it('the display name becomes "Reinforced Shed" (highest tier wins)', () => {
    expect.assertions(1);
    expect(
      getBuildingDisplayName(
        shed,
        new Set(['bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed']),
      ),
    ).toBe('Reinforced Shed');
  });

  it('returns the catalog name for buildings without upgrades', () => {
    expect.assertions(1);
    const hut = getBuildingType('hut')!;
    expect(getBuildingDisplayName(hut, new Set(['bronze_reinforcement'])))
      .toBe('Hut');
  });
});

describe('effective storage bonus helper', () => {
  it('merges base and upgrade bonuses', () => {
    expect.assertions(4);
    const bonus = getEffectiveStorageBonus(shed, new Set(['bronze_reinforcement']));
    const base = shed.storageBonus!;
    const up = upgradeFor('bronze_reinforcement').bonus;

    expect(bonus.wood).toBe(base.wood! + up.wood!);
    expect(bonus.clay).toBe(base.clay! + up.clay!);
    expect(bonus.bronze).toBe(up.bronze);
    expect(bonus.iron).toBeUndefined();
  });
});

describe('tech material cost', () => {
  const tech = TECHNOLOGIES.bronze_reinforcement;
  const bronzeCost = tech.materialCost!.bronze!;

  it('bronze_reinforcement is unaffordable one bronze short', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      resources: { research: tech.researchCost, bronze: bronzeCost - 1 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.canAffordResearch('bronze_reinforcement')).toBe(false);
  });

  it('bronze_reinforcement is affordable with research and bronze', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      resources: { research: tech.researchCost, bronze: bronzeCost },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.canAffordResearch('bronze_reinforcement')).toBe(true);
  });

  it('researching bronze_reinforcement deducts the research and bronze material cost', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      resources: { research: tech.researchCost, bronze: bronzeCost + 65 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.researchTechnology('bronze_reinforcement')).toBe(true);
    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getState().resources.bronze).toBe(65);
  });

  it('researching bronze_reinforcement fails (no deduction) without enough bronze', () => {
    expect.assertions(4);
    const engine = new GameEngine(createTestWorld({
      resources: { research: tech.researchCost, bronze: bronzeCost - 1 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.researchTechnology('bronze_reinforcement')).toBe(false);
    // Nothing was deducted.
    expect(engine.getState().resources.research).toBe(tech.researchCost);
    expect(engine.getState().resources.bronze).toBe(bronzeCost - 1);
    expect(engine.isTechnologyResearched('bronze_reinforcement')).toBe(false);
  });

  it('iron_reinforcement deducts iron and research together', () => {
    expect.assertions(3);
    const iron = TECHNOLOGIES.iron_reinforcement;
    const engine = new GameEngine(createTestWorld({
      resources: { research: iron.researchCost, iron: iron.materialCost!.iron! + 65 },
      researchedTechs: ['iron_smelting'],
    }));

    expect(engine.researchTechnology('iron_reinforcement')).toBe(true);
    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getState().resources.iron).toBe(65);
  });

  it('a tech with no materialCost is unaffected by the material check', () => {
    expect.assertions(2);
    const clay: { researchCost: number; materialCost?: unknown } = TECHNOLOGIES.clay_making;
    const engine = new GameEngine(createTestWorld({
      resources: { research: clay.researchCost },
    }));

    expect(clay.materialCost).toBeUndefined();
    expect(engine.canAffordResearch('clay_making')).toBe(true);
  });

  it('reinforced_concrete_shed is unaffordable one concrete short', () => {
    expect.assertions(2);
    const rcs = TECHNOLOGIES.reinforced_concrete_shed;
    const need = rcs.materialCost!.concrete!;
    const engine = new GameEngine(createTestWorld({
      resources: { research: rcs.researchCost, concrete: need - 1 },
      researchedTechs: ['iron_reinforcement', 'urbanism'],
    }));

    expect(engine.canAffordResearch('reinforced_concrete_shed')).toBe(false);

    engine.getState().resources.concrete = need;
    expect(engine.canAffordResearch('reinforced_concrete_shed')).toBe(true);
  });
});

describe('shed building cap', () => {
  // Plenty of every gated resource so cost is never the blocker; only the cap is.
  const fund = (techs: TechnologyId[] = []): GameEngine => new GameEngine(createTestWorld({
    resources: { wood: 1e9, stone: 1e9, bronze: 1e9, iron: 1e9, concrete: 1e9 },
    researchedTechs: techs,
  }));

  const fill = (engine: GameEngine): number => {
    let built = 0;
    while (engine.addBuilding('shed')) {
      built++;
    }

    return built;
  };

  it('stops at the base cap before any reinforcement tech', () => {
    expect.assertions(3);
    const engine = fund();

    expect(engine.getBuildingCap('shed')).toBe(shed.maxBuildings);
    expect(fill(engine)).toBe(shed.maxBuildings);
    expect(engine.getBuildingBuildRemaining('shed')).toBe(0);
  });

  it.each(['bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed'])(
    '%s raises the cap to its upgrade max',
    (tech) => {
      expect.assertions(3);
      const engine = fund();
      fill(engine);
      const previous = engine.getBuildingCap('shed');
      engine.getState().researchedTechnologies.push(tech);

      expect(engine.getBuildingCap('shed')).toBe(capUpgradeFor(tech).max);
      expect(engine.getBuildingCap('shed')).toBeGreaterThan(previous);
      expect(fill(engine)).toBe(capUpgradeFor(tech).max - previous);
    },
  );

  it('a building with no cap returns Infinity and is never blocked', () => {
    expect.assertions(2);
    const engine = fund();

    expect(engine.getBuildingCap('hut')).toBe(Number.POSITIVE_INFINITY);
    expect(engine.getBuildingBuildRemaining('hut')).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('reinforced_concrete_shed (third reinforcement tier)', () => {
  it('adds concrete and glass storage to every shed', () => {
    expect.assertions(2);
    const techs: TechnologyId[] = [
      ...ALL_GATES,
      'bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed',
    ];
    const bonus = upgradeFor('reinforced_concrete_shed').bonus;

    expect(shedContribution('concrete', 2, techs)).toBe(2 * bonus.concrete!);
    expect(shedContribution('glass', 2, techs)).toBe(2 * bonus.glass!);
  });

  it('charges its upgrade cost on top of bronze and iron when building a new shed', () => {
    expect.assertions(3);
    const cost = getBuildingScaledCost(
      shed,
      0,
      new Set(['bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed']),
    );

    expect(cost.bronze).toBe(costUpgradeFor('bronze_reinforcement').cost.bronze);
    expect(cost.iron).toBe(costUpgradeFor('iron_reinforcement').cost.iron);
    expect(cost.concrete).toBe(costUpgradeFor('reinforced_concrete_shed').cost.concrete);
  });

  it('the engine charges the concrete-gated cost when building a shed', () => {
    expect.assertions(3);
    const need = costUpgradeFor('reinforced_concrete_shed').cost.concrete!;
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed'],
      resources: { wood: 100000, stone: 100000, bronze: 100000, iron: 100000, concrete: need - 1 },
    }));

    expect(engine.addBuilding('shed')).toBe(false);

    engine.getState().resources.concrete = need;
    expect(engine.addBuilding('shed')).toBe(true);
    expect(engine.getState().resources.concrete).toBe(0);
  });

  it('researching the tech deducts the concrete material cost', () => {
    expect.assertions(3);
    const rcs = TECHNOLOGIES.reinforced_concrete_shed;
    const need = rcs.materialCost!.concrete!;
    const engine = new GameEngine(createTestWorld({
      resources: { research: rcs.researchCost, concrete: need + 50 },
      researchedTechs: ['iron_reinforcement', 'urbanism', 'masonry'],
    }));

    expect(engine.researchTechnology('reinforced_concrete_shed')).toBe(true);
    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getState().resources.concrete).toBe(50);
  });
});
