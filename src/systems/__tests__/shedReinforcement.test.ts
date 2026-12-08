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
    expect.assertions(2);
    const order = (id: string) =>
      TECHNOLOGIES[id as keyof typeof TECHNOLOGIES].period;

    expect(order('bronze_alloy')).toBe(order('bronze_reinforcement'));
    expect(order('iron_smelting')).toBe(order('iron_reinforcement'));
  });
});

describe('shed storage upgrades', () => {
  it('a bare shed stores only wood, stone and clay', () => {
    expect.assertions(3);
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
    expect.assertions(4);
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
    expect.assertions(3);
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
    expect.assertions(2);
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
    expect.assertions(3);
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
    expect.assertions(1);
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
    expect.assertions(2);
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
    expect.assertions(3);
    // The ceramist multiplier applies to sheds only, never to other
    // buildings' storage bonuses (theatres plays, library research, ...),
    // and the cap must agree with the per-building breakdown.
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
    expect.assertions(4);
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 0, new Set());

    expect(cost.wood).toBe(50);
    expect(cost.stone).toBe(35);
    expect(cost.bronze).toBe(0);
    expect(cost.iron).toBe(0);
  });

  it('after bronze_reinforcement, a new shed costs bronze too', () => {
    expect.assertions(3);
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 0, new Set(['bronze_reinforcement']));

    expect(cost.wood).toBe(50);
    expect(cost.stone).toBe(35);
    expect(cost.bronze).toBe(15);
  });

  it('after iron_reinforcement, a new shed costs iron too (on top of bronze)', () => {
    expect.assertions(2);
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
    expect.assertions(1);
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 2, new Set(['bronze_reinforcement']));

    // 15 bronze * 1.35^2 = 15 * 1.8225 = 27.3375 → ceil = 28.
    expect(cost.bronze).toBe(Math.ceil(15 * 1.35 ** 2));
  });

  it('the engine charges the tech-gated cost when building a shed', () => {
    expect.assertions(3);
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
    const type = getBuildingType('shed')!;
    expect(getBuildingDisplayName(type, new Set())).toBe('Shed');
  });

  it('returns "Bronze Shed" after bronze_reinforcement', () => {
    expect.assertions(1);
    const type = getBuildingType('shed')!;
    expect(getBuildingDisplayName(type, new Set(['bronze_reinforcement'])))
      .toBe('Bronze Shed');
  });

  it('returns "Iron Shed" after iron_reinforcement (highest tier wins)', () => {
    expect.assertions(1);
    const type = getBuildingType('shed')!;
    expect(
      getBuildingDisplayName(
        type,
        new Set(['bronze_reinforcement', 'iron_reinforcement']),
      ),
    ).toBe('Iron Shed');
  });

  it('returns the catalog name for buildings without upgrades', () => {
    expect.assertions(1);
    const type = getBuildingType('hut')!;
    expect(getBuildingDisplayName(type, new Set(['bronze_reinforcement'])))
      .toBe('Hut');
  });
});

describe('effective storage bonus helper', () => {
  it('merges base and upgrade bonuses', () => {
    expect.assertions(6);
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
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      resources: { research: 300, bronze: 134 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.canAffordResearch('bronze_reinforcement')).toBe(false);
  });

  it('bronze_reinforcement is affordable with research and bronze', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      resources: { research: 300, bronze: 135 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.canAffordResearch('bronze_reinforcement')).toBe(true);
  });

  it('researching bronze_reinforcement deducts the bronze material cost', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      resources: { research: 300, bronze: 200 },
      researchedTechs: ['bronze_alloy'],
    }));

    expect(engine.researchTechnology('bronze_reinforcement')).toBe(true);
    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getState().resources.bronze).toBe(200 - 135);
  });

  it('researching bronze_reinforcement fails (no deduction) without enough bronze', () => {
    expect.assertions(4);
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
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      resources: { research: 1100, iron: 200 },
      researchedTechs: ['iron_smelting'],
    }));

    expect(engine.researchTechnology('iron_reinforcement')).toBe(true);
    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getState().resources.iron).toBe(200 - 135);
  });

  it('iron_reinforcement is unaffordable without the iron ingots', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      resources: { research: 1100, iron: 134 },
      researchedTechs: ['iron_smelting'],
    }));

    expect(engine.canAffordResearch('iron_reinforcement')).toBe(false);
  });

  it('a tech with no materialCost is unaffected by the material check', () => {
    expect.assertions(1);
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
    expect.assertions(14);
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
    expect.assertions(9);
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
    expect.assertions(8);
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
    expect.assertions(2);
    const engine = fund();

    expect(engine.getBuildingCap('hut')).toBe(Number.POSITIVE_INFINITY);
    expect(engine.getBuildingBuildRemaining('hut')).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('reinforced_concrete_shed (third reinforcement tier)', () => {
  it('has classical-period prereqs iron_reinforcement and urbanism', () => {
    expect.assertions(3);
    const tech = TECHNOLOGIES.reinforced_concrete_shed;
    expect(tech).toBeDefined();
    expect(tech.prereqs).toEqual(['iron_reinforcement', 'urbanism']);
    expect(tech.period).toBe('classical');
  });

  it('has a mid-late classical research cost and a concrete material cost', () => {
    expect.assertions(3);
    const tech = TECHNOLOGIES.reinforced_concrete_shed;
    // Mid-late classical sits in the 2500-3000 band (patronize_paper_makers
    // is 2500, patronize_academia 3000); a deliberate spend, not a trivial one.
    expect(tech.researchCost).toBeGreaterThanOrEqual(2500);
    expect(tech.researchCost).toBeLessThanOrEqual(3000);
    expect(tech.materialCost).toEqual({ concrete: 50 });
  });

  it('its period is never earlier than its prereqs\'', () => {
    expect.assertions(3);
    // iron_reinforcement is iron (order 3); urbanism is classical (order 4).
    // reinforced_concrete_shed is classical, so neither prereq is later.
    expect(TECHNOLOGIES.iron_reinforcement.period).toBe('iron');
    expect(TECHNOLOGIES.urbanism.period).toBe('classical');
    expect(TECHNOLOGIES.reinforced_concrete_shed.period).toBe('classical');
  });

  it('adds concrete and glass storage, plus ~50 of everything existing, to every shed', () => {
    expect.assertions(4);
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed'],
      researchedTechs: [
        'clay_making', 'mining', 'bronze_alloy', 'iron_mining', 'iron_smelting',
        'masonry', 'glassblowing',
        'bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed',
      ],
    }));

    // Concrete and glass are new to the shed; everything else gains +50 on
    // top of the iron-reinforced totals.
    expect(engine.getMaxStorage('concrete')).toBe(150 + 100);
    expect(engine.getMaxStorage('glass')).toBe(120 + 20);
    // Wood: 750 base + 200 base shed + 150 bronze + 150 iron + 50 RCS.
    expect(engine.getMaxStorage('wood')).toBe(750 + 200 + 150 + 150 + 50);
    // Iron: 150 base + 50 iron + 50 RCS.
    expect(engine.getMaxStorage('iron')).toBe(150 + 50 + 50);
  });

  it('existing sheds upgrade instantly when the tech is researched', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed', 'shed'],
      resources: { research: 3000, concrete: 100 },
      researchedTechs: ['iron_reinforcement', 'urbanism', 'masonry', 'glassblowing'],
    }));

    expect(engine.getMaxStorage('concrete')).toBe(150);

    engine.researchTechnology('reinforced_concrete_shed');

    expect(engine.getMaxStorage('concrete')).toBe(150 + 200);
    expect(engine.getMaxStorage('glass')).toBe(120 + 40);
  });

  it('charges a concrete cost on top of bronze and iron when building a new shed', () => {
    expect.assertions(3);
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(
      type,
      0,
      new Set(['bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed']),
    );

    expect(cost.bronze).toBe(15);
    expect(cost.iron).toBe(15);
    expect(cost.concrete).toBe(15);
  });

  it('the engine charges the concrete-gated cost when building a shed', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed'],
      // Enough wood/stone/bronze/iron but one short of the concrete cost.
      resources: { wood: 100000, stone: 100000, bronze: 100000, iron: 100000, concrete: 14 },
    }));

    expect(engine.addBuilding('shed')).toBe(false);

    engine.getState().resources.concrete = 15;
    expect(engine.addBuilding('shed')).toBe(true);
    expect(engine.getState().resources.concrete).toBe(0);
  });

  it('raises the cap to 25', () => {
    expect.assertions(9);
    // The scaled cost climbs 1.35× per copy, so the 25th shed costs far more
    // than the 20th; fund every gated resource generously.
    const engine = new GameEngine(createTestWorld({
      resources: { wood: 1e7, stone: 1e7, bronze: 1e7, iron: 1e7, concrete: 1e7 },
      researchedTechs: ['bronze_reinforcement', 'iron_reinforcement'],
    }));

    // Fill the iron-reinforcement cap of 20 first.
    for (let i = 0; i < 20; i++) {
      engine.addBuilding('shed');
    }
    expect(engine.addBuilding('shed')).toBe(false);

    engine.getState().researchedTechnologies.push('reinforced_concrete_shed');

    expect(engine.getBuildingCap('shed')).toBe(25);
    expect(engine.getBuildingBuildRemaining('shed')).toBe(5);

    for (let i = 0; i < 5; i++) {
      expect(engine.addBuilding('shed')).toBe(true);
    }
    expect(engine.addBuilding('shed')).toBe(false);
  });

  it('the display name becomes "Reinforced Shed" (highest tier wins)', () => {
    expect.assertions(1);
    const type = getBuildingType('shed')!;
    expect(
      getBuildingDisplayName(
        type,
        new Set(['bronze_reinforcement', 'iron_reinforcement', 'reinforced_concrete_shed']),
      ),
    ).toBe('Reinforced Shed');
  });

  it('researching the tech deducts the concrete material cost', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      resources: { research: 3000, concrete: 100 },
      researchedTechs: ['iron_reinforcement', 'urbanism'],
    }));

    expect(engine.researchTechnology('reinforced_concrete_shed')).toBe(true);
    expect(engine.getState().resources.research).toBe(0);
    expect(engine.getState().resources.concrete).toBe(100 - 50);
  });

  it('is unaffordable without the concrete material cost', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      resources: { research: 3000, concrete: 49 },
      researchedTechs: ['iron_reinforcement', 'urbanism'],
    }));

    expect(engine.canAffordResearch('reinforced_concrete_shed')).toBe(false);
  });
});
