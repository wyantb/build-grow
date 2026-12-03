import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import {
  getBuildingDisplayName,
  getBuildingScaledCost,
  getEffectiveStorageBonus,
  getBuildingType,
} from '../../data/buildings.js';

describe('shed reinforcement techs', () => {
  it('bronze_reinforcement has an age-appropriate research cost and a bronze material cost', () => {
    expect.assertions(4);
    const tech = TECHNOLOGIES.bronze_reinforcement;
    expect(tech).toBeDefined();
    expect(tech.prereqs).toEqual(['bronze_alloy']);
    expect(tech.researchCost).toBe(300);
    expect(tech.materialCost).toEqual({ bronze: 135 });
  });

  it('iron_reinforcement has an age-appropriate research cost and an iron material cost', () => {
    expect.assertions(4);
    const tech = TECHNOLOGIES.iron_reinforcement;
    expect(tech).toBeDefined();
    expect(tech.prereqs).toEqual(['iron_smelting']);
    expect(tech.researchCost).toBe(1100);
    expect(tech.materialCost).toEqual({ iron: 135 });
  });

  it('a tech\'s period is never earlier than its prereqs\' (reinforcement techs)', () => {
    const order = (id: string) =>
      TECHNOLOGIES[id as keyof typeof TECHNOLOGIES].period;

    expect(order('bronze_alloy')).toBe(order('bronze_reinforcement'));
    expect(order('iron_smelting')).toBe(order('iron_reinforcement'));
  });
});

describe('shed storage upgrades', () => {
  it('a bare shed stores only wood, stone and clay', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed', 'shed'],
      researchedTechs: ['clay_making'],
    }));

    // Without bronze_alloy, the bronze tech gate returns 0 — the shed's
    // bronze bonus (which only exists after bronze_reinforcement anyway)
    // is not in play. Wood and clay have no reinforcement-gated bonus.
    expect(engine.getMaxStorage('bronze')).toBe(0);
    expect(engine.getMaxStorage('wood')).toBe(750 + 400);
    expect(engine.getMaxStorage('clay')).toBe(250 + 100);
  });

  it('bronze_reinforcement adds copper, tin, paper and bronze caps to every shed', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed', 'shed'],
      // bronze_alloy gates the bronze/copper/tin tech gates;
      // bronze_reinforcement is the upgrade under test.
      researchedTechs: ['bronze_alloy', 'mining', 'bronze_reinforcement'],
    }));

    // Each shed gains +100 copper, +100 tin, +100 paper, +50 bronze.
    expect(engine.getMaxStorage('copper')).toBe(400 + 200);
    expect(engine.getMaxStorage('tin')).toBe(350 + 200);
    expect(engine.getMaxStorage('paper')).toBe(200 + 200);
    expect(engine.getMaxStorage('bronze')).toBe(150 + 100);
  });

  it('bronze_reinforcement expands wood, stone and clay caps too', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed', 'shed'],
      researchedTechs: ['clay_making', 'bronze_alloy', 'mining', 'bronze_reinforcement'],
    }));

    // Each shed gains +150 wood, +150 stone, +100 clay on top of the base.
    expect(engine.getMaxStorage('wood')).toBe(750 + 700);
    expect(engine.getMaxStorage('stone')).toBe(750 + 700);
    expect(engine.getMaxStorage('clay')).toBe(250 + 300);
  });

  it('existing sheds upgrade instantly when the tech is researched', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed', 'shed'],
      resources: { research: 300, bronze: 135 },
      // bronze_reinforcement requires bronze_alloy; seed the prereq.
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.getMaxStorage('bronze')).toBe(150);

    engine.researchTechnology('bronze_reinforcement');

    expect(engine.getMaxStorage('bronze')).toBe(150 + 100);
  });

  it('iron_reinforcement adds iron ore and iron caps on top of bronze', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed'],
      // iron_mining gates iron_ore; iron_smelting gates iron;
      // both reinforcement techs are researched.
      researchedTechs: [
        'bronze_alloy', 'mining',
        'iron_mining', 'iron_smelting',
        'bronze_reinforcement', 'iron_reinforcement',
      ],
    }));

    // One shed: base + bronze upgrade + iron upgrade.
    expect(engine.getMaxStorage('iron_ore')).toBe(400 + 100);
    expect(engine.getMaxStorage('iron')).toBe(150 + 50);
    // Wood: 750 base + 200 base shed + 150 bronze + 150 iron.
    expect(engine.getMaxStorage('wood')).toBe(750 + 200 + 150 + 150);
  });

  it('the ceramist multiplier applies to the full reinforced bonus', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed'],
      researchedTechs: ['clay_making', 'bronze_alloy', 'mining', 'bronze_reinforcement'],
      workers: { ceramist: 2 },
    }));

    // 2 ceramists = +10% storage on sheds.
    // Wood: 750 base + (200 base + 150 bronze) * 1.10 = 750 + 385.
    expect(engine.getMaxStorage('wood')).toBeCloseTo(750 + 385, 5);
  });

  it('the storage breakdown includes the reinforced bonus', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed'],
      researchedTechs: ['bronze_alloy', 'mining', 'bronze_reinforcement'],
    }));

    const breakdown = engine.getStorageBreakdown('bronze');
    const shedEntry = breakdown.find((e) => e.label === 'Shed');
    expect(shedEntry).toBeDefined();
    // One shed with bronze reinforcement: +50 bronze.
    expect(shedEntry!.value).toBe(50);
  });

  it('ceramists do not inflate non-shed buildings storage (cap matches breakdown)', () => {
    // Regression: getMaxStorageState used to multiply the *entire*
    // building bonus by the ceramist multiplier, so ceramists leaked onto
    // every building storage bonus (theatres plays, library research, ...).
    // The multiplier must apply to sheds only, and the cap must agree with
    // the per-building breakdown.
    const engine = new GameEngine(createTestWorld({
      buildings: ['theatre', 'theatre'],
      researchedTechs: ['drama'],
      workers: { ceramist: 3 },
    }));

    const cap = engine.getMaxStorage('plays');
    const breakdown = engine.getStorageBreakdown('plays');
    const breakdownSum = breakdown.reduce((sum, e) => sum + e.value, 0);

    // 2 theatres × 10 = 20, plus city-center base 100. Ceramists touch
    // sheds only, so plays stays at 120 — not 123.
    expect(cap).toBe(120);
    expect(breakdownSum).toBeCloseTo(cap, 5);
    expect(cap).toBeCloseTo(breakdownSum, 5);
  });
});

describe('shed build cost upgrades', () => {
  it('a bare shed costs only wood and stone', () => {
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 0, new Set());

    expect(cost.wood).toBe(50);
    expect(cost.stone).toBe(35);
    expect(cost.bronze).toBe(0);
    expect(cost.iron).toBe(0);
  });

  it('after bronze_reinforcement, a new shed costs bronze too', () => {
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 0, new Set(['bronze_reinforcement']));

    expect(cost.wood).toBe(50);
    expect(cost.stone).toBe(35);
    expect(cost.bronze).toBe(15);
  });

  it('after iron_reinforcement, a new shed costs iron too (on top of bronze)', () => {
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(
      type,
      0,
      new Set(['bronze_reinforcement', 'iron_reinforcement']),
    );

    expect(cost.bronze).toBe(15);
    expect(cost.iron).toBe(15);
  });

  it('the tech-gated bronze cost scales with building count', () => {
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 2, new Set(['bronze_reinforcement']));

    // 15 bronze * 1.35^2 = 15 * 1.8225 = 27.3375 → ceil = 28.
    expect(cost.bronze).toBe(Math.ceil(15 * 1.35 ** 2));
  });

  it('the engine charges the tech-gated cost when building a shed', () => {
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['bronze_reinforcement'],
      // Enough wood/stone but not enough bronze for the bronze-gated cost.
      resources: { wood: 1000, stone: 1000, bronze: 14 },
    }));

    expect(engine.addBuilding('shed')).toBe(false);

    engine.getState().resources.bronze = 15;
    expect(engine.addBuilding('shed')).toBe(true);
    expect(engine.getState().resources.bronze).toBe(0);
  });

  it('the engine does not charge bronze before bronze_reinforcement', () => {
    const engine = new GameEngine(createTestWorld({
      resources: { wood: 1000, stone: 1000, bronze: 0 },
    }));

    expect(engine.addBuilding('shed')).toBe(true);
  });
});

describe('shed display name', () => {
  it('returns "Shed" with no reinforcement techs', () => {
    const type = getBuildingType('shed')!;
    expect(getBuildingDisplayName(type, new Set())).toBe('Shed');
  });

  it('returns "Bronze Shed" after bronze_reinforcement', () => {
    const type = getBuildingType('shed')!;
    expect(getBuildingDisplayName(type, new Set(['bronze_reinforcement'])))
      .toBe('Bronze Shed');
  });

  it('returns "Iron Shed" after iron_reinforcement (highest tier wins)', () => {
    const type = getBuildingType('shed')!;
    expect(
      getBuildingDisplayName(
        type,
        new Set(['bronze_reinforcement', 'iron_reinforcement']),
      ),
    ).toBe('Iron Shed');
  });

  it('returns the catalog name for buildings without upgrades', () => {
    const type = getBuildingType('hut')!;
    expect(getBuildingDisplayName(type, new Set(['bronze_reinforcement'])))
      .toBe('Hut');
  });
});

describe('effective storage bonus helper', () => {
  it('merges base and upgrade bonuses', () => {
    const type = getBuildingType('shed')!;
    const bonus = getEffectiveStorageBonus(
      type,
      new Set(['bronze_reinforcement']),
    );

    expect(bonus.wood).toBe(350);
    expect(bonus.stone).toBe(350);
    expect(bonus.clay).toBe(150);
    expect(bonus.copper).toBe(100);
    expect(bonus.bronze).toBe(50);
    expect(bonus.iron).toBeUndefined();
  });
});

describe('tech material cost', () => {
  it('bronze_reinforcement is unaffordable without the bronze ingots', () => {
    const engine = new GameEngine(createTestWorld({
      resources: { research: 300, bronze: 134 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.canAffordResearch('bronze_reinforcement')).toBe(false);
  });

  it('bronze_reinforcement is affordable with research and bronze', () => {
    const engine = new GameEngine(createTestWorld({
      resources: { research: 300, bronze: 135 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.canAffordResearch('bronze_reinforcement')).toBe(true);
  });

  it('researching bronze_reinforcement deducts the bronze material cost', () => {
    const engine = new GameEngine(createTestWorld({
      resources: { research: 300, bronze: 200 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.researchTechnology('bronze_reinforcement')).toBe(true);
    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getState().resources.bronze).toBe(200 - 135);
  });

  it('researching bronze_reinforcement fails (no deduction) without enough bronze', () => {
    const engine = new GameEngine(createTestWorld({
      resources: { research: 300, bronze: 134 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.researchTechnology('bronze_reinforcement')).toBe(false);
    // Nothing was deducted.
    expect(engine.getState().resources.research).toBe(300);
    expect(engine.getState().resources.bronze).toBe(134);
    expect(engine.isTechnologyResearched('bronze_reinforcement')).toBe(false);
  });

  it('iron_reinforcement deducts iron and research together', () => {
    const engine = new GameEngine(createTestWorld({
      resources: { research: 1100, iron: 200 },
      researchedTechs: ['iron_smelting'],
    }));

    expect(engine.researchTechnology('iron_reinforcement')).toBe(true);
    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getState().resources.iron).toBe(200 - 135);
  });

  it('iron_reinforcement is unaffordable without the iron ingots', () => {
    const engine = new GameEngine(createTestWorld({
      resources: { research: 1100, iron: 134 },
      researchedTechs: ['iron_smelting'],
    }));

    expect(engine.canAffordResearch('iron_reinforcement')).toBe(false);
  });

  it('a tech with no materialCost is unaffected by the material check', () => {
    const engine = new GameEngine(createTestWorld({
      resources: { research: 40 },
    }));

    // clay_making has researchCost 40 and no materialCost.
    expect(engine.canAffordResearch('clay_making')).toBe(true);
  });
});

describe('shed building cap', () => {
  // Plenty of wood and stone so cost is never the blocker; only the cap is.
  const fund = (): GameEngine => new GameEngine(createTestWorld({
    resources: { wood: 100000, stone: 100000, bronze: 100000, iron: 100000 },
  }));

  it('caps at 10 before any reinforcement tech', () => {
    const engine = fund();

    expect(engine.getBuildingCap('shed')).toBe(10);
    expect(engine.getBuildingBuildRemaining('shed')).toBe(10);

    for (let i = 0; i < 10; i++) {
      expect(engine.addBuilding('shed')).toBe(true);
    }

    // The 11th is refused at the cap.
    expect(engine.addBuilding('shed')).toBe(false);
    expect(engine.getBuildingBuildRemaining('shed')).toBe(0);
  });

  it('bronze_reinforcement raises the cap to 15', () => {
    const engine = fund();
    // Fill the base cap first.
    for (let i = 0; i < 10; i++) {
      engine.addBuilding('shed');
    }
    expect(engine.addBuilding('shed')).toBe(false);

    // Researching bronze reinforcement lifts the cap, so 5 more fit.
    engine.getState().researchedTechnologies.push('bronze_reinforcement');

    expect(engine.getBuildingCap('shed')).toBe(15);
    expect(engine.getBuildingBuildRemaining('shed')).toBe(5);

    for (let i = 0; i < 5; i++) {
      expect(engine.addBuilding('shed')).toBe(true);
    }
    expect(engine.addBuilding('shed')).toBe(false);
  });

  it('iron_reinforcement raises the cap to 20', () => {
    const engine = fund();
    for (let i = 0; i < 10; i++) {
      engine.addBuilding('shed');
    }
    engine.getState().researchedTechnologies.push('bronze_reinforcement');
    for (let i = 0; i < 5; i++) {
      engine.addBuilding('shed');
    }

    engine.getState().researchedTechnologies.push('iron_reinforcement');

    expect(engine.getBuildingCap('shed')).toBe(20);
    expect(engine.getBuildingBuildRemaining('shed')).toBe(5);

    for (let i = 0; i < 5; i++) {
      expect(engine.addBuilding('shed')).toBe(true);
    }
    expect(engine.addBuilding('shed')).toBe(false);
  });

  it('a building with no cap returns Infinity and is never blocked', () => {
    const engine = fund();

    expect(engine.getBuildingCap('hut')).toBe(Number.POSITIVE_INFINITY);
    expect(engine.getBuildingBuildRemaining('hut')).toBe(Number.POSITIVE_INFINITY);
  });
});
