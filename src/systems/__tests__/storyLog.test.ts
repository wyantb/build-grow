import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_GOLD_COST } from '../gameEngine.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { createTestWorld } from './testWorld.js';
import { DEFAULT_SPECIES_ID } from '../../data/species.js';
import type { WorldState } from '../../types/worldState.js';

/**
 * A world with a given amount of gold.
 *
 * Gold lives on the resources record, which the engine returns by
 * reference, so mutating it reaches the real state.
 */
const worldWithGold = (gold: number): GameEngine => {
  const engine = new GameEngine();
  engine.getState().resources.gold = gold;

  return engine;
};

/**
 * An engine built from an exact world, so top-level scalars (population,
 * gameTime, peakPopulation) are set on the real state, not a copy.
 */
const engineFromWorld = (world: WorldState): GameEngine => new GameEngine(world);

describe('the initial story log', () => {
  it('starts with the multiverse intro entry', () => {
    const engine = new GameEngine();
    const log = engine.getStoryLog();

    expect(log).toHaveLength(1);
    expect(log[0]!.type).toBe('story');
    expect(log[0]!.text).toMatch(/time machine|stranded/i);
    expect(log[0]!.gameTime).toBe(0);
  });

  it('reports the latest entry id', () => {
    const engine = new GameEngine();

    expect(engine.getLatestStoryEntryId()).toBe('story-intro');
  });
});

describe('addStoryEntry', () => {
  it('prepends a new entry so the newest is first', () => {
    const engine = new GameEngine();

    const entry = engine.addStoryEntry({
      type: 'story',
      text: 'A new village was discovered.',
      gameTime: 100,
    });

    const log = engine.getStoryLog();

    expect(log[0]!.id).toBe(entry.id);
    expect(log[0]!.text).toBe('A new village was discovered.');
    expect(log[1]!.id).toBe('story-intro');
  });

  it('assigns a unique id when none is given', () => {
    const engine = new GameEngine();

    const a = engine.addStoryEntry({ type: 'story', text: 'a', gameTime: 1 });
    const b = engine.addStoryEntry({ type: 'story', text: 'b', gameTime: 2 });

    expect(a.id).not.toBe(b.id);
    expect(a.id).toBeTruthy();
  });

  it('keeps an explicit id', () => {
    const engine = new GameEngine();

    engine.addStoryEntry({
      id: 'discovery-1',
      type: 'story',
      text: 'discovered',
      gameTime: 5,
    });

    expect(engine.getStoryLog()[0]!.id).toBe('discovery-1');
  });

  it('preserves autoShow and rebirthType when provided', () => {
    const engine = new GameEngine();

    const entry = engine.addStoryEntry({
      type: 'rebirth',
      rebirthType: 'gold',
      text: 'reborn',
      gameTime: 10,
      autoShow: true,
    });

    expect(entry.rebirthType).toBe('gold');
    expect(entry.autoShow).toBe(true);
  });
});

describe('rebirth entry recording', () => {
  it('records a rebirth entry on beginRebirth, before confirm', () => {
    const engine = worldWithGold(REBIRTH_GOLD_COST);

    engine.beginRebirth();

    const log = engine.getStoryLog();
    const rebirthEntries = log.filter((e) => e.type === 'rebirth');

    expect(rebirthEntries).toHaveLength(1);
    expect(rebirthEntries[0]!.rebirthType).toBe('gold');
    expect(rebirthEntries[0]!.text).toMatch(/gold rebirth/i);
    expect(rebirthEntries[0]!.stats).toBeDefined();
  });

  it('the begin entry is permanent (no cancel path)', () => {
    const world = createTestWorld({ population: 5, maxPopulation: 50 });
    world.gameTime = 120;
    world.resources.gold = REBIRTH_GOLD_COST;
    const engine = engineFromWorld(world);

    engine.beginRebirth();

    // The entry and the advanced cumulative counter stay — a rebirth is
    // irreversible, so there is nothing to roll back.
    expect(engine.getStoryLog().filter((e) => e.type === 'rebirth')).toHaveLength(1);
    expect(engine.getState().cumulativeGameDays).toBe(2);
    expect(engine.getPendingRebirth()).not.toBeNull();
  });

  it('confirming keeps the entry recorded at begin', () => {
    const engine = worldWithGold(REBIRTH_GOLD_COST);

    engine.beginRebirth();
    const beginEntry = engine.getStoryLog()[0];

    engine.confirmRebirth();

    // The same entry survives the rebirth onto the new world.
    expect(engine.getStoryLog()[0]!.id).toBe(beginEntry!.id);
  });

  it('keeps the rebirth entry above the intro', () => {
    const engine = worldWithGold(REBIRTH_GOLD_COST);

    engine.beginRebirth();

    const log = engine.getStoryLog();

    expect(log[0]!.type).toBe('rebirth');
    expect(log.find((e) => e.id === 'story-intro')).toBeDefined();
  });

  it('snapshots the final and peak population', () => {
    const world = createTestWorld({ population: 12, maxPopulation: 50 });
    world.species[DEFAULT_SPECIES_ID]!.count = 12;
    world.population = 12;
    world.peakPopulation = 20;
    world.resources.gold = REBIRTH_GOLD_COST;
    const engine = engineFromWorld(world);

    engine.beginRebirth();

    const rebirth = engine.getStoryLog()[0];
    expect(rebirth!.stats?.finalPopulation).toBe(12);
    expect(rebirth!.stats?.peakPopulation).toBe(20);
  });

  it('records the species life-weighted average of summed stats', () => {
    // Two humans (each stat 100, total 700) and one elf (each stat 100 too
    // in a test world): (700*2 + 700*1) / 3 = 700.
    const world = createTestWorld({ population: 3, maxPopulation: 50 });
    world.species['human']!.count = 2;
    world.species['elf']!.count = 1;
    world.population = 3;
    world.resources.gold = REBIRTH_GOLD_COST;
    const engine = engineFromWorld(world);

    engine.beginRebirth();

    const rebirth = engine.getStoryLog()[0];
    expect(rebirth!.stats?.weightedAvgStatTotal).toBe(700);

    // A mixed stat pool: humans stay at 100 each, elves get strength 200
    // (rest 100). Elf stat total = 200 + 100*6 = 800.
    // Weighted: (700*2 + 800*1) / 3 = 733.33...
    const mixed = createTestWorld({
      population: 3,
      maxPopulation: 50,
      species: { elf: { strength: 200 } },
    });
    mixed.species['human']!.count = 2;
    mixed.species['elf']!.count = 1;
    mixed.population = 3;
    mixed.resources.gold = REBIRTH_GOLD_COST;
    const mixedEngine = engineFromWorld(mixed);

    mixedEngine.beginRebirth();

    expect(mixedEngine.getStoryLog()[0]!.stats?.weightedAvgStatTotal)
      .toBeCloseTo((700 * 2 + 800) / 3, 5);
  });

  it('lists the species in the village and in the entry text', () => {
    const world = createTestWorld({ population: 5, maxPopulation: 50 });
    world.species['human']!.count = 3;
    world.species['elf']!.count = 2;
    world.population = 5;
    world.resources.gold = REBIRTH_GOLD_COST;
    const engine = engineFromWorld(world);

    engine.beginRebirth();

    const rebirth = engine.getStoryLog()[0];
    expect(rebirth!.stats?.speciesInVillage).toEqual(
      expect.arrayContaining(['Human', 'Elf']),
    );
    expect(rebirth!.text).toMatch(/Species in village: Human, Elf/);
  });

  it('accumulates cumulative game-days across runs', () => {
    // 2 game-days into the first run (60s per day).
    const firstWorld = createTestWorld({ population: 5, maxPopulation: 50 });
    firstWorld.gameTime = 120;
    firstWorld.resources.gold = REBIRTH_GOLD_COST;
    const engine = engineFromWorld(firstWorld);

    engine.beginRebirth();
    engine.confirmRebirth();

    const firstRebirth = engine.getStoryLog()[0];
    expect(firstRebirth!.stats?.gameDays).toBe(2);
    expect(firstRebirth!.stats?.cumulativeGameDays).toBe(2);

    // A second run also lasts 2 days. The engine returns a shallow copy
    // from getState(), so top-level scalars are set through loadState to
    // reach the real state.
    const secondWorld = engine.getState();
    secondWorld.resources.gold = REBIRTH_GOLD_COST;
    secondWorld.gameTime = 120;
    engine.loadState(secondWorld);

    engine.beginRebirth();
    engine.confirmRebirth();

    const secondRebirth = engine.getStoryLog()[0];
    expect(secondRebirth!.stats?.gameDays).toBe(2);
    expect(secondRebirth!.stats?.cumulativeGameDays).toBe(4);
  });

  it('resets peak population to the new world\'s population', () => {
    const world = createTestWorld({ population: 30, maxPopulation: 50 });
    world.species[DEFAULT_SPECIES_ID]!.count = 30;
    world.population = 30;
    world.peakPopulation = 30;
    world.resources.gold = REBIRTH_GOLD_COST;
    const engine = engineFromWorld(world);

    engine.beginRebirth();
    engine.confirmRebirth();

    // The new world starts at 5 people, so the peak resets there.
    expect(engine.getState().peakPopulation).toBe(5);
  });
});

describe('peak population tracking', () => {
  it('raises the high-water mark when the population grows', () => {
    const world = createTestWorld({ population: 5, maxPopulation: 100 });
    const engine = engineFromWorld(world);

    const initialPeak = engine.getState().peakPopulation;

    // Advance enough ticks for births to occur. Growth runs every
    // GROWTH_INTERVAL_TICKS; run many ticks so at least one birth lands.
    engine.runTicks(500);

    expect(engine.getPopulation()).toBeGreaterThanOrEqual(initialPeak);
    expect(engine.getState().peakPopulation).toBe(
      Math.max(initialPeak, engine.getPopulation()),
    );
  });
});

describe('rebirth log trimming', () => {
  it('trims rebirth entries to the cap, keeping all story entries', () => {
    const engine = worldWithGold(REBIRTH_GOLD_COST);
    // Lower the cap so the trim is exercised.
    engine.setStorySettings({ maxRebirthEntries: 2 });

    // Perform four rebirths; only the last two rebirth entries survive.
    for (let i = 0; i < 4; i++) {
      engine.getState().resources.gold = REBIRTH_GOLD_COST;
      engine.beginRebirth();
      engine.confirmRebirth();
    }

    const rebirthEntries = engine.getStoryLog().filter((e) => e.type === 'rebirth');
    expect(rebirthEntries).toHaveLength(2);

    // The intro story entry is never trimmed.
    expect(engine.getStoryLog().find((e) => e.id === 'story-intro')).toBeDefined();
  });

  it('trimRebirthLog drops older rebirth entries directly', () => {
    const engine = worldWithGold(REBIRTH_GOLD_COST);
    engine.setStorySettings({ maxRebirthEntries: 100 });

    for (let i = 0; i < 5; i++) {
      engine.getState().resources.gold = REBIRTH_GOLD_COST;
      engine.beginRebirth();
      engine.confirmRebirth();
    }

    expect(engine.getStoryLog().filter((e) => e.type === 'rebirth')).toHaveLength(5);

    engine.trimRebirthLog(1);

    expect(engine.getStoryLog().filter((e) => e.type === 'rebirth')).toHaveLength(1);
  });

  it('lowering the cap trims immediately', () => {
    const engine = worldWithGold(REBIRTH_GOLD_COST);

    for (let i = 0; i < 5; i++) {
      engine.getState().resources.gold = REBIRTH_GOLD_COST;
      engine.beginRebirth();
      engine.confirmRebirth();
    }

    engine.setStorySettings({ maxRebirthEntries: 1 });

    expect(engine.getStoryLog().filter((e) => e.type === 'rebirth')).toHaveLength(1);
  });
});

describe('story log save round-trip', () => {
  it('preserves the story log and settings across serialize/deserialize', () => {
    const engine = worldWithGold(REBIRTH_GOLD_COST);
    engine.setStorySettings({ maxRebirthEntries: 25 });
    engine.addStoryEntry({ type: 'story', text: 'A milestone.', gameTime: 50 });
    engine.getState().gameTime = 90;
    engine.getState().peakPopulation = 42;
    engine.getState().cumulativeGameDays = 7;

    engine.beginRebirth();
    engine.confirmRebirth();

    const payload = serializeState(engine.getState());
    const restored = deserializePayload(payload);

    expect(restored.storyLog).toEqual(engine.getState().storyLog);
    expect(restored.storySettings).toEqual({ maxRebirthEntries: 25 });
    expect(restored.peakPopulation).toBe(engine.getState().peakPopulation);
    expect(restored.cumulativeGameDays).toBe(engine.getState().cumulativeGameDays);
  });

  it('defaults the story settings when the save predates them', () => {
    const engine = new GameEngine();
    const payload = serializeState(engine.getState());

    // Simulate a save written before story fields existed.
    delete payload.storyLog;
    delete payload.storySettings;

    const restored = deserializePayload(payload);

    expect(restored.storyLog).toHaveLength(1);
    expect(restored.storySettings).toEqual({ maxRebirthEntries: 100 });
  });
});
