import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import {
  COMPACTED_INFLUENCE_EQUIPMENT,
  COMPACTION_FAITH_POWER_COST,
  EQUIPMENT,
  EQUIPMENT_SKILL_ID,
  getEquipmentAetherHalfLifeBonus,
  getEquipmentAetherPulseBonus,
  getEquipmentResourceMultiplier,
} from '../../data/equipment.js';
import { MANA_HALF_LIFE, MANA_PULSE_BASE, MANA_PULSE_INTERVAL } from '../../data/mana.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { createInitialVillages, getVillageTradeResources } from '../../data/villages.js';
import { STORIES } from '../../data/story.js';
import { deserializePayload, serializeState } from '../saveSystem.js';

const readyWorld = (skills: string[], faithPower = 0): GameEngine => {
  const engine = new GameEngine(createTestWorld({
    researchedTechs: ['astronomy'],
    buildings: ['observatory'],
    monuments: { temple_of_the_grand_forge: 1 },
    friendlyVillages: 1,
    gameTime: REBIRTH_SPRING_DAY_TIME,
    skills,
  }));
  engine.getState().prestige.faithPower = faithPower;

  return engine;
};

const geoRate = (equipment: Record<string, number>): number => {
  const engine = new GameEngine(createTestWorld({
    workers: { astronomer: 1 },
    buildings: ['observatory'],
    resources: { discourse: 100 },
  }));
  Object.assign(engine.getState().equipment, equipment);

  return engine.getResourceRates().geo_knowledge;
};

describe('equipment effects', () => {
  it('gives the Diviner\'s Staff no production effect of its own', () => {
    expect.assertions(3);
    const owned = { [COMPACTED_INFLUENCE_EQUIPMENT]: 1 };

    expect(EQUIPMENT.proto_diviners_staff.effects).toEqual([]);
    expect(getEquipmentResourceMultiplier(owned, 'geo_knowledge')).toBe(1);
    expect(geoRate(owned)).toBeCloseTo(geoRate({}));
  });
});

describe('compacting influence at time travel', () => {
  it('spends Faith Power and allocates the staff by default for the next loop', () => {
    expect.assertions(5);
    const engine = readyWorld([EQUIPMENT_SKILL_ID], 0);
    const friendly = engine.getFriendlyVillageCount();
    engine.beginRebirth();

    expect(engine.getPendingRebirth()?.equipment).toEqual({ [COMPACTED_INFLUENCE_EQUIPMENT]: 1 });
    expect(engine.getFaithPower()).toBe(friendly - COMPACTION_FAITH_POWER_COST);
    expect(engine.hasStoryEntry(STORIES.protoDivinersStaff.id)).toBe(true);

    engine.confirmRebirth();
    expect(engine.getEquipmentOwned()).toEqual({ [COMPACTED_INFLUENCE_EQUIPMENT]: 1 });

    engine.beginRebirth();
    expect(engine.getEquipmentOwned()).toEqual({ [COMPACTED_INFLUENCE_EQUIPMENT]: 1 });
  });

  it('keeps time travel closed until every compacted influence is allocated', () => {
    expect.assertions(6);
    const engine = readyWorld([EQUIPMENT_SKILL_ID]);
    engine.beginRebirth();

    expect(engine.getUnallocatedCompactedInfluence()).toBe(0);
    expect(engine.setEquipmentAllocation(COMPACTED_INFLUENCE_EQUIPMENT, 0)).toBe(true);
    expect(engine.getUnallocatedCompactedInfluence()).toBeGreaterThan(0);
    expect(engine.confirmRebirth()).toBe(false);

    engine.setEquipmentAllocation(COMPACTED_INFLUENCE_EQUIPMENT, 1);

    expect(engine.getUnallocatedCompactedInfluence()).toBe(0);
    expect(engine.confirmRebirth()).toBe(true);
  });

  it('rejects an allocation past what was compacted or for unknown equipment', () => {
    expect.assertions(3);
    const engine = readyWorld([EQUIPMENT_SKILL_ID]);
    engine.beginRebirth();

    expect(engine.setEquipmentAllocation(COMPACTED_INFLUENCE_EQUIPMENT, 2)).toBe(false);
    expect(engine.setEquipmentAllocation('no_such_equipment', 1)).toBe(false);
    expect(engine.setEquipmentAllocation(COMPACTED_INFLUENCE_EQUIPMENT, -1)).toBe(false);
  });

  it('makes the automatic compaction beat only once across all loops', () => {
    expect.assertions(6);
    const first = readyWorld([EQUIPMENT_SKILL_ID]);
    first.beginRebirth();

    expect(first.getState().prestige.compactionDone).toBe(true);

    // A later loop: the ledger already records the compaction.
    const later = readyWorld([EQUIPMENT_SKILL_ID], 5);
    Object.assign(later.getState().prestige, { compactionDone: true });
    later.beginRebirth();

    expect(later.getPendingRebirth()?.compactedInfluence).toBe(0);
    expect(later.getPendingRebirth()?.equipment).toEqual({});
    expect(later.getFaithPower()).toBe(5 + later.getFriendlyVillageCount());
    expect(later.getUnallocatedCompactedInfluence()).toBe(0);
    expect(later.confirmRebirth()).toBe(true);
  });

  it('leaves compactions finished this loop to spend: one buys the staff, and time travel stays locked until it does', () => {
    expect.assertions(7);
    const engine = readyWorld([EQUIPMENT_SKILL_ID], 0);
    Object.assign(engine.getState().prestige, { compactionDone: true });
    engine.getState().compaction.completed = 1;
    engine.beginRebirth();

    expect(engine.getPendingRebirth()?.compactedInfluence).toBe(1);
    expect(engine.getPendingRebirth()?.equipment).toEqual({});
    expect(engine.getUnallocatedCompactedInfluence()).toBe(1);
    expect(engine.confirmRebirth()).toBe(false);
    expect(engine.setEquipmentAllocation(COMPACTED_INFLUENCE_EQUIPMENT, 1)).toBe(true);
    expect(engine.getUnallocatedCompactedInfluence()).toBe(0);
    expect(engine.confirmRebirth()).toBe(true);
  });

  it('limits the staff to one, and keeps time travel locked while any compacted influence is unspent', () => {
    expect.assertions(5);
    const engine = readyWorld([EQUIPMENT_SKILL_ID], 0);
    Object.assign(engine.getState().prestige, { compactionDone: true });
    engine.getState().compaction.completed = 3;
    engine.beginRebirth();

    expect(engine.getPendingRebirth()?.compactedInfluence).toBe(3);
    expect(engine.setEquipmentAllocation(COMPACTED_INFLUENCE_EQUIPMENT, 2)).toBe(false);
    expect(engine.setEquipmentAllocation(COMPACTED_INFLUENCE_EQUIPMENT, 1)).toBe(true);
    expect(engine.getUnallocatedCompactedInfluence()).toBe(2);
    expect(engine.confirmRebirth()).toBe(false);
  });

  it('adds the finished copies to the story compaction in the first compaction loop', () => {
    expect.assertions(3);
    const engine = readyWorld([EQUIPMENT_SKILL_ID], 1);
    engine.getState().compaction.completed = 3;
    engine.beginRebirth();

    expect(engine.getPendingRebirth()?.compactedInfluence).toBe(4);
    expect(engine.getPendingRebirth()?.equipment).toEqual({ [COMPACTED_INFLUENCE_EQUIPMENT]: 1 });
    expect(engine.getUnallocatedCompactedInfluence()).toBe(3);
  });

  it('does nothing without the skill', () => {
    expect.assertions(2);
    const engine = readyWorld([]);
    engine.beginRebirth();

    expect(engine.getPendingRebirth()?.equipment).toEqual({});
    expect(engine.hasStoryEntry(STORIES.protoDivinersStaff.id)).toBe(false);
  });

  it('survives a save with a pending rebirth', () => {
    expect.assertions(1);
    const engine = readyWorld([EQUIPMENT_SKILL_ID]);
    engine.beginRebirth();
    const loaded = deserializePayload(serializeState(engine.getState()));

    expect(loaded.pendingRebirth?.equipment).toEqual({ [COMPACTED_INFLUENCE_EQUIPMENT]: 1 });
  });
});

describe('village 5', () => {
  it('is found beyond village 4 and grants aether knowledge', () => {
    expect.assertions(5);
    const villages = createInitialVillages();
    const v4 = villages.find((v) => v.id === 'village-4')!;
    const v5 = villages.find((v) => v.id === 'village-5')!;

    expect(v5.discoveryThreshold).toBeGreaterThan(v4.discoveryThreshold);
    expect(v5.friendlyGrantsSkill).toBe('mana_knowledge');
    expect(v5.friendlyStoryId).toBe(STORIES.village5Friendly.id);
    expect(v5.discoveryStoryId).toBe(STORIES.village5.id);
    expect(getVillageTradeResources('village-5')).toEqual(['iron_ore', 'iron', 'zinc']);
  });
});

describe('the Aether Siphon', () => {
  const siphon = EQUIPMENT.aether_siphon;
  const perPulse = (() => {
    const effect = siphon.effects.find((e) => e.kind === 'aetherPulse');

    return effect?.kind === 'aetherPulse' ? effect.amount : 0;
  })();
  const perHalfLife = (() => {
    const effect = siphon.effects.find((e) => e.kind === 'aetherHalfLife');

    return effect?.kind === 'aetherHalfLife' ? effect.seconds : 0;
  })();

  const poolAfterFirstPulse = (copies: number): number => {
    const world = createTestWorld({ population: 5 });
    world.worldMana = 0;
    world.worldManaSeed = 'siphon';
    world.equipment = copies > 0 ? { aether_siphon: copies } : {};
    const engine = new GameEngine(world);
    engine.runTicks(MANA_PULSE_INTERVAL * TICKS_PER_SECOND);

    // The pulse tick also decays the pool once; divide that decay out.
    const halfLife = MANA_HALF_LIFE + getEquipmentAetherHalfLifeBonus(world.equipment);

    return engine.getState().worldMana / 0.5 ** (1 / TICKS_PER_SECOND / halfLife);
  };

  const decayRatio = (copies: number, seconds: number): number => {
    const world = createTestWorld({ population: 5 });
    world.worldMana = 100;
    world.equipment = copies > 0 ? { aether_siphon: copies } : {};
    const engine = new GameEngine(world);
    engine.runTicks(seconds * TICKS_PER_SECOND);

    return engine.getState().worldMana / 100;
  };

  it('is defined with per-copy effects, default cost and no limit', () => {
    expect.assertions(5);

    expect(perPulse).toBeGreaterThan(0);
    expect(perHalfLife).toBeGreaterThan(0);
    expect('cost' in siphon).toBe(false);
    expect('maxCount' in siphon).toBe(false);
    expect(getEquipmentAetherPulseBonus({ aether_siphon: 3 })).toBe(3 * perPulse);
  });

  it('sums half-life bonus per copy and ignores other equipment', () => {
    expect.assertions(3);

    expect(getEquipmentAetherHalfLifeBonus({})).toBe(0);
    expect(getEquipmentAetherHalfLifeBonus({ aether_siphon: 4, proto_diviners_staff: 1 })).toBe(4 * perHalfLife);
    expect(getEquipmentAetherPulseBonus({ aether_siphon: 0 })).toBe(0);
  });

  it.each([0, 1, 5])('scales the pulse size with %i copies', (copies) => {
    expect.assertions(1);
    const base = poolAfterFirstPulse(0);

    expect(poolAfterFirstPulse(copies) / base).toBeCloseTo((MANA_PULSE_BASE + copies * perPulse) / MANA_PULSE_BASE, 6);
  });

  it.each([0, 1, 5])('stretches the half-life with %i copies', (copies) => {
    expect.assertions(1);
    const seconds = 30;
    const halfLife = MANA_HALF_LIFE + copies * perHalfLife;

    expect(decayRatio(copies, seconds)).toBeCloseTo(0.5 ** (seconds / halfLife), 6);
  });

  it('is offered only to an avatar who knows mana_knowledge, and has no copy limit', () => {
    expect.assertions(5);
    const completed = 6;
    const make = (skills: string[]): GameEngine => {
      const engine = readyWorld(skills);
      Object.assign(engine.getState().prestige, { compactionDone: true });
      engine.getState().compaction.completed = completed;
      engine.beginRebirth();

      return engine;
    };

    expect(siphon.requiresSkills).toEqual(['mana_knowledge']);
    expect(make([EQUIPMENT_SKILL_ID]).setEquipmentAllocation('aether_siphon', 1)).toBe(false);

    const engine = make([EQUIPMENT_SKILL_ID, 'mana_knowledge']);

    expect(engine.setEquipmentAllocation('aether_siphon', 1)).toBe(true);
    expect(engine.setEquipmentAllocation('aether_siphon', completed)).toBe(true);
    expect(engine.setEquipmentAllocation('aether_siphon', completed + 1)).toBe(false);
  });
});
