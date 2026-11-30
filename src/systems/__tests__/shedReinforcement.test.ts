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
  it('bronze_reinforcement exists with cost ~85% of the city center bronze cap (150)', () => {
    expect.assertions(3);
    const tech = TECHNOLOGIES.bronze_reinforcement;
    expect(tech).toBeDefined();
    expect(tech.prereqs).toEqual(['bronze_alloy']);
    expect(tech.researchCost).toBe(128);
  });

  it('iron_reinforcement exists with cost ~85% of the city center iron cap (150)', () => {
    expect.assertions(3);
    const tech = TECHNOLOGIES.iron_reinforcement;
    expect(tech).toBeDefined();
    expect(tech.prereqs).toEqual(['iron_smelting']);
    expect(tech.researchCost).toBe(128);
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

    // Each shed gains +100 copper, +100 tin, +50 paper, +50 bronze.
    expect(engine.getMaxStorage('copper')).toBe(400 + 200);
    expect(engine.getMaxStorage('tin')).toBe(350 + 200);
    expect(engine.getMaxStorage('paper')).toBe(200 + 100);
    expect(engine.getMaxStorage('bronze')).toBe(150 + 100);
  });

  it('bronze_reinforcement expands wood, stone and clay caps too', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed', 'shed'],
      researchedTechs: ['clay_making', 'bronze_alloy', 'mining', 'bronze_reinforcement'],
    }));

    // Each shed gains +100 wood, +100 stone, +50 clay on top of the base.
    expect(engine.getMaxStorage('wood')).toBe(750 + 600);
    expect(engine.getMaxStorage('stone')).toBe(750 + 600);
    expect(engine.getMaxStorage('clay')).toBe(250 + 200);
  });

  it('existing sheds upgrade instantly when the tech is researched', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed', 'shed'],
      resources: { research: 128 },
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
    // Wood: 750 base + 200 base shed + 100 bronze + 100 iron.
    expect(engine.getMaxStorage('wood')).toBe(750 + 200 + 100 + 100);
  });

  it('the ceramist multiplier applies to the full reinforced bonus', () => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['shed'],
      researchedTechs: ['clay_making', 'bronze_alloy', 'mining', 'bronze_reinforcement'],
      workers: { ceramist: 2 },
    }));

    // 2 ceramists = +10% storage on sheds.
    // Wood: 750 base + (200 base + 100 bronze) * 1.10 = 750 + 330.
    expect(engine.getMaxStorage('wood')).toBeCloseTo(750 + 330, 5);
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
});

describe('shed build cost upgrades', () => {
  it('a bare shed costs only wood and stone', () => {
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 0, new Set());

    expect(cost.wood).toBe(30);
    expect(cost.stone).toBe(10);
    expect(cost.bronze).toBe(0);
    expect(cost.iron).toBe(0);
  });

  it('after bronze_reinforcement, a new shed costs bronze too', () => {
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 0, new Set(['bronze_reinforcement']));

    expect(cost.wood).toBe(30);
    expect(cost.stone).toBe(10);
    expect(cost.bronze).toBe(5);
  });

  it('after iron_reinforcement, a new shed costs iron too (on top of bronze)', () => {
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(
      type,
      0,
      new Set(['bronze_reinforcement', 'iron_reinforcement']),
    );

    expect(cost.bronze).toBe(5);
    expect(cost.iron).toBe(5);
  });

  it('the tech-gated bronze cost scales with building count', () => {
    const type = getBuildingType('shed')!;
    const cost = getBuildingScaledCost(type, 2, new Set(['bronze_reinforcement']));

    // 5 bronze * 1.35^2 = 5 * 1.8225 = 9.1125 → ceil = 10.
    expect(cost.bronze).toBe(Math.ceil(5 * 1.35 ** 2));
  });

  it('the engine charges the tech-gated cost when building a shed', () => {
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['bronze_reinforcement'],
      // Enough wood/stone but not enough bronze for the bronze-gated cost.
      resources: { wood: 1000, stone: 1000, bronze: 4 },
    }));

    expect(engine.addBuilding('shed')).toBe(false);

    engine.getState().resources.bronze = 5;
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

    expect(bonus.wood).toBe(300);
    expect(bonus.stone).toBe(300);
    expect(bonus.clay).toBe(100);
    expect(bonus.copper).toBe(100);
    expect(bonus.bronze).toBe(50);
    expect(bonus.iron).toBeUndefined();
  });
});
