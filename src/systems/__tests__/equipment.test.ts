import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import {
  COMPACTED_INFLUENCE_EQUIPMENT,
  COMPACTION_FAITH_POWER_COST,
  EQUIPMENT,
  EQUIPMENT_SKILL_ID,
  getEquipmentResourceMultiplier,
} from '../../data/equipment.js';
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
  it('multiplies only the resource the effect names', () => {
    expect.assertions(3);
    const owned = { [COMPACTED_INFLUENCE_EQUIPMENT]: 1 };
    const effect = EQUIPMENT[COMPACTED_INFLUENCE_EQUIPMENT].effects[0];

    expect(getEquipmentResourceMultiplier(owned, effect.resource)).toBe(effect.multiplier);
    expect(getEquipmentResourceMultiplier(owned, 'wood')).toBe(1);
    expect(getEquipmentResourceMultiplier({}, effect.resource)).toBe(1);
  });

  it('scales the engine\'s production of that resource', () => {
    expect.assertions(2);
    const base = geoRate({});
    const effect = EQUIPMENT[COMPACTED_INFLUENCE_EQUIPMENT].effects[0];

    expect(base).toBeGreaterThan(0);
    expect(geoRate({ [COMPACTED_INFLUENCE_EQUIPMENT]: 1 })).toBeCloseTo(base * effect.multiplier);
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
