import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import {
  MONUMENTS,
  getMonumentCostMultiplier,
  getMonumentInfluenceCostMultiplier,
  getMonumentType,
  INFLUENCE_KEYS,
  monumentGrantsFaith,
  MONUMENT_INFLUENCE_COPY_MULTIPLIER,
  MONUMENT_STEPS,
} from '../../data/monuments.js';
import { STORIES } from '../../data/story.js';
import { STARTING_SKILL_IDS } from '../../data/skills.js';
import { serializeState, deserializePayload } from '../saveSystem.js';
import { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';

const FORGE = 'temple_of_the_grand_forge';
const forge = getMonumentType(FORGE)!;

/** A world that has researched Monuments and is flush with the forge's bill. */
const richWorld = (extra: Parameters<typeof createTestWorld>[0] = {}) => {
  const world = createTestWorld({
    // The bill's resources only have storage once their techs are known.
    researchedTechs: ['monuments', 'masonry', 'glassblowing', 'iron_smelting', 'bronze_alloy'],
    skills: ['faith_instinct'],
    ...extra,
  });
  // Plenty of everything, including the influence sink and storage room.
  world.resources.concrete = 1e6;
  world.resources.iron = 1e6;
  world.resources.glass = 1e6;
  world.resources.bronze = 1e6;
  world.resources.production_influence = 1e9;
  world.cityCenter.storage.concrete = 1e6;
  world.cityCenter.storage.iron = 1e6;
  world.cityCenter.storage.glass = 1e6;
  world.cityCenter.storage.bronze = 1e6;

  return world;
};

describe('monument cost curve', () => {
  it('is fib*2 with cheaper first and second copies', () => {
    expect.assertions(1);
    const got = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(getMonumentCostMultiplier);
    expect(got).toEqual([1, 4, 6, 10, 16, 26, 42, 68, 110]);
  });

  it('scales the influence sink by MONUMENT_INFLUENCE_COPY_MULTIPLIER per copy', () => {
    expect.assertions(1);
    const got = [0, 1, 2, 3].map(getMonumentInfluenceCostMultiplier);
    expect(got).toEqual([0, 1, 2, 3].map((n) => MONUMENT_INFLUENCE_COPY_MULTIPLIER ** n));
  });

  it('multiplies the resources by the material curve and the influence sink by its own', () => {
    expect.assertions(6);
    const engine = new GameEngine(richWorld({ monuments: { [FORGE]: 1 } }));
    const cost = engine.getMonumentCopyCost(FORGE);
    for (const [key, amount] of Object.entries(forge.baseCost)) {
      const multiplier = (INFLUENCE_KEYS as readonly string[]).includes(key)
        ? getMonumentInfluenceCostMultiplier(1)
        : getMonumentCostMultiplier(1);
      expect(cost[key as keyof typeof cost]).toBeCloseTo(amount * multiplier);
    }
    expect(cost.production_influence).toBeGreaterThan(0);
  });
});

describe('Faith Power milestones', () => {
  it('fires at the 1st, 2nd, 5th, 10th, 15th... copy of a type', () => {
    expect.assertions(1);
    const hits = Array.from({ length: 21 }, (_, i) => i).filter(monumentGrantsFaith);
    expect(hits).toEqual([1, 2, 5, 10, 15, 20]);
  });
});

describe('building a monument', () => {
  it('buys 1% a tick and deducts the full 1% bill, influence included', () => {
    expect.assertions(7);
    const engine = new GameEngine(richWorld());
    expect(engine.setMonumentBuilding(FORGE, true)).toBe(true);

    const before = { ...engine.getState().resources };
    engine.runTicks(1);
    const after = engine.getState().resources;

    expect(engine.getMonumentProgress(FORGE)).toBe(1);
    for (const [key, amount] of Object.entries(forge.baseCost)) {
      const k = key as keyof typeof after;
      expect(before[k] - after[k]).toBeCloseTo(amount / MONUMENT_STEPS, 3);
    }
  });

  it('waits, without losing progress, when the stock is short', () => {
    expect.assertions(2);
    const world = richWorld();
    world.resources.production_influence = 0;
    const engine = new GameEngine(world);
    engine.setMonumentBuilding(FORGE, true);
    engine.runTicks(5);
    expect(engine.getMonumentProgress(FORGE)).toBe(0);
    expect(engine.isMonumentBuilding(FORGE)).toBe(true);
  });

  it('gives no bonus for unfinished progress', () => {
    expect.assertions(2);
    const engine = new GameEngine(richWorld());
    const storageBefore = engine.getMaxStorage('wood');
    engine.setMonumentBuilding(FORGE, true);
    engine.runTicks(50);
    expect(engine.getMonumentProgress(FORGE)).toBe(50);
    expect(engine.getMaxStorage('wood')).toBe(storageBefore);
  });

  it('completes at 100%: toggles off, grants Faith Power, and fires the stories once', () => {
    expect.assertions(10);
    const engine = new GameEngine(richWorld());
    engine.setMonumentBuilding(FORGE, true);
    expect(engine.hasStoryEntry(STORIES.monumentFirstProgress.id)).toBe(false);

    engine.runTicks(1);
    expect(engine.hasStoryEntry(STORIES.monumentFirstProgress.id)).toBe(true);
    expect(engine.hasStoryEntry(STORIES.monumentFirstComplete.id)).toBe(false);
    expect(engine.hasSkill('inspiring_faith')).toBe(false);

    engine.runTicks(MONUMENT_STEPS - 1);

    expect(engine.getMonumentCompleted(FORGE)).toBe(1);
    expect(engine.getMonumentProgress(FORGE)).toBe(0);
    expect(engine.isMonumentBuilding(FORGE)).toBe(false);
    expect(engine.getFaithPower()).toBe(1);
    expect(engine.hasStoryEntry(STORIES.monumentFirstComplete.id)).toBe(true);
    expect(engine.hasSkill('inspiring_faith')).toBe(true);
  });

  it('does not re-fire the stories for the 2nd copy, grants its Faith Power, and the 3rd costs more', () => {
    expect.assertions(3);
    const engine = new GameEngine(richWorld({ monuments: { [FORGE]: 1 } }));
    const before = engine.getMonumentStepCost(FORGE).concrete!;
    engine.setMonumentBuilding(FORGE, true);
    engine.runTicks(MONUMENT_STEPS);

    expect(engine.getMonumentCompleted(FORGE)).toBe(2);
    expect(engine.getFaithPower()).toBe(1);
    expect(engine.getMonumentStepCost(FORGE).concrete!)
      .toBeCloseTo(before * getMonumentCostMultiplier(2) / getMonumentCostMultiplier(1));
  });

  it('refuses to toggle on without the Monuments tech or without storage for a step', () => {
    expect.assertions(3);
    const noTech = new GameEngine(createTestWorld({ skills: ['inspiring_faith'] }));
    expect(noTech.setMonumentBuilding(FORGE, true)).toBe(false);

    const smallStorage = richWorld();
    smallStorage.cityCenter.storage.concrete = 1;
    const engine = new GameEngine(smallStorage);
    expect(engine.hasStorageForMonumentStep(FORGE)).toBe(false);
    expect(engine.setMonumentBuilding(FORGE, true)).toBe(false);
  });

  it('can be toggled off and on again, keeping progress', () => {
    expect.assertions(2);
    const engine = new GameEngine(richWorld());
    engine.setMonumentBuilding(FORGE, true);
    engine.runTicks(10);
    engine.setMonumentBuilding(FORGE, false);
    engine.runTicks(10);
    expect(engine.getMonumentProgress(FORGE)).toBe(10);
    engine.setMonumentBuilding(FORGE, true);
    engine.runTicks(10);
    expect(engine.getMonumentProgress(FORGE)).toBe(20);
  });
});

describe('what a finished copy grants', () => {
  it('adds its listed storage bonus per copy', () => {
    expect.assertions(5);
    const base = new GameEngine(createTestWorld({}));
    const built = new GameEngine(createTestWorld({ monuments: { [FORGE]: 2 } }));
    const bonus = forge.storageBonus!;
    expect(built.getMaxStorage('research') - base.getMaxStorage('research')).toBeCloseTo(2 * bonus.research!);
    expect(built.getMaxStorage('wood') - base.getMaxStorage('wood')).toBeCloseTo(2 * bonus.wood!);
    expect(built.getMaxStorage('food') - base.getMaxStorage('food')).toBeCloseTo(2 * bonus.food!);
    // Not on the list.
    expect(built.getMaxStorage('plays')).toBe(base.getMaxStorage('plays'));
    expect(built.getStorageBreakdown('wood').some((e) => e.label === forge.name)).toBe(true);
  });

  it('adds its listed bronze caster and iron caster slots per copy on top of the kilns and smelters', () => {
    expect.assertions(2);
    const none = new GameEngine(createTestWorld({ buildings: ['copper_kiln', 'iron_smelter'] }));
    const two = new GameEngine(createTestWorld({
      buildings: ['copper_kiln', 'iron_smelter'],
      monuments: { [FORGE]: 2 },
    }));
    expect(two.getState().jobs['bronze_caster']!.capacity - none.getState().jobs['bronze_caster']!.capacity).toBe(2 * forge.jobSlots!['bronze_caster']!);
    expect(two.getState().jobs['iron_caster']!.capacity - none.getState().jobs['iron_caster']!.capacity).toBe(2 * forge.jobSlots!['iron_caster']!);
  });

  it('applies the slots the moment a copy finishes, and does not double count on a recalc', () => {
    expect.assertions(2);
    const engine = new GameEngine(richWorld({ buildings: ['copper_kiln'] }));
    const base = engine.getState().jobs['bronze_caster']!.capacity;
    engine.setMonumentBuilding(FORGE, true);
    engine.runTicks(MONUMENT_STEPS);
    expect(engine.getState().jobs['bronze_caster']!.capacity).toBe(base + 2);

    engine.researchTechnology('clay_making');
    expect(engine.getState().jobs['bronze_caster']!.capacity).toBe(base + 2);
  });
});

describe('gating', () => {
  it('Monuments research needs the Faith Instinct skill and astronomy', () => {
    expect.assertions(3);
    const noSkill = new GameEngine(createTestWorld({ researchedTechs: ['astronomy'] }));
    expect(noSkill.canResearch('monuments')).toBe(false);

    const noAstro = new GameEngine(createTestWorld({ skills: ['faith_instinct'] }));
    expect(noAstro.canResearch('monuments')).toBe(false);

    const ready = new GameEngine(createTestWorld({ researchedTechs: ['astronomy'], skills: ['faith_instinct'] }));
    expect(ready.canResearch('monuments')).toBe(true);
  });

  it('coal_mining comes after Monuments and needs the Inspiring Faith skill', () => {
    expect.assertions(3);
    const before = new GameEngine(createTestWorld({}));
    expect(before.canResearch('coal_mining')).toBe(false);
    const noSkill = new GameEngine(createTestWorld({ researchedTechs: ['monuments'] }));
    expect(noSkill.canResearch('coal_mining')).toBe(false);
    const after = new GameEngine(createTestWorld({ researchedTechs: ['monuments'], skills: ['inspiring_faith'] }));
    expect(after.canResearch('coal_mining')).toBe(true);
  });

  it('steel_production comes after Coal Mining and needs both Inspiring Faith and Steel', () => {
    expect.assertions(5);
    const skills = ['inspiring_faith', 'steel'];
    const noCoal = new GameEngine(createTestWorld({ skills }));
    expect(noCoal.canResearch('steel_production')).toBe(false);
    const noSkill = new GameEngine(createTestWorld({ researchedTechs: ['coal_mining'] }));
    expect(noSkill.canResearch('steel_production')).toBe(false);
    for (const only of skills) {
      const partial = new GameEngine(createTestWorld({ researchedTechs: ['coal_mining'], skills: [only] }));
      expect(partial.canResearch('steel_production')).toBe(false);
    }
    const ready = new GameEngine(createTestWorld({ researchedTechs: ['coal_mining'], skills }));
    expect(ready.canResearch('steel_production')).toBe(true);
  });

  it('the rebirth gate needs a finished copy, not progress', () => {
    expect.assertions(1);
    const world = createTestWorld({ gameTime: REBIRTH_SPRING_DAY_TIME });
    world.monuments[FORGE] = { completed: 0, progress: 99, building: false };
    expect(new GameEngine(world).canRebirth()).toBe(false);
  });
});

describe('persistence', () => {
  it('resets monuments with the world but keeps skills and Faith Power', () => {
    expect.assertions(5);
    const engine = new GameEngine(richWorld({
      monuments: { [FORGE]: 1 },
      gameTime: REBIRTH_SPRING_DAY_TIME,
    }));
    engine.getState().prestige.faithPower = 3;
    expect(engine.beginRebirth()).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);

    expect(engine.getMonumentCompleted(FORGE)).toBe(0);
    expect(engine.getSkills()).toContain('faith_instinct');
    expect(engine.getFaithPower()).toBeGreaterThanOrEqual(3);
  });

  it('round-trips monument progress and skills through the save payload', () => {
    expect.assertions(2);
    const world = richWorld({ monuments: { [FORGE]: 2 } });
    world.monuments[FORGE] = { completed: 2, progress: 37, building: true };
    const loaded = deserializePayload(serializeState(world));

    expect(loaded.monuments[FORGE]).toEqual({ completed: 2, progress: 37, building: true });
    expect(loaded.prestige.skills).toEqual(['faith_instinct', ...STARTING_SKILL_IDS]);
  });

  it('loads an old save with no monuments or skills, adding the starting skills', () => {
    expect.assertions(2);
    const payload = serializeState(createTestWorld({}));
    delete (payload as { monuments?: unknown }).monuments;
    if (payload.prestige) {delete (payload.prestige as { skills?: unknown }).skills;}
    const loaded = deserializePayload(payload);

    expect(loaded.monuments[FORGE]).toEqual({ completed: 0, progress: 0, building: false });
    expect(loaded.prestige.skills).toEqual([...STARTING_SKILL_IDS]);
  });
});

describe('first monument bill sizing', () => {
  it('keeps a 1% glass chunk at or under 35', () => {
    expect.assertions(1);
    const forge = MONUMENTS.find((m) => m.id === FORGE)!;
    expect((forge.baseCost.glass ?? 0) / MONUMENT_STEPS).toBeLessThanOrEqual(35);
  });

  it('includes bronze in the bill', () => {
    expect.assertions(1);
    const forge = MONUMENTS.find((m) => m.id === FORGE)!;
    expect(forge.baseCost.bronze ?? 0).toBeGreaterThan(0);
  });
});

describe('toggling without resources, and the tab counts', () => {
  it('flips on with storage but no stock, waits, then records the last step time', () => {
    expect.assertions(6);
    const world = richWorld();
    world.resources.concrete = 0;
    const engine = new GameEngine(world);

    expect(engine.setMonumentBuilding(FORGE, true)).toBe(true);
    engine.runTicks(5);
    expect(engine.isMonumentBuilding(FORGE)).toBe(true);
    expect(engine.getMonumentProgress(FORGE)).toBe(0);
    expect(engine.getState().monuments[FORGE]!.lastStepTime).toBeUndefined();

    engine.getState().resources.concrete = 1e6;
    engine.runTicks(1);
    expect(engine.getMonumentProgress(FORGE)).toBe(1);
    expect(engine.getState().monuments[FORGE]!.lastStepTime).toBeGreaterThan(0);
  });

  it('counts startable and building monuments', () => {
    expect.assertions(3);
    const engine = new GameEngine(richWorld());
    expect(engine.getMonumentCounts()).toEqual({ building: 0, startable: 1 });
    engine.setMonumentBuilding(FORGE, true);
    expect(engine.getMonumentCounts()).toEqual({ building: 1, startable: 1 });

    const small = richWorld();
    small.cityCenter.storage.concrete = 1;
    expect(new GameEngine(small).getMonumentCounts()).toEqual({ building: 0, startable: 0 });
  });
});
