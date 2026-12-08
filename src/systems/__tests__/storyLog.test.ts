import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { createTestWorld } from './testWorld.js';
import { DEFAULT_SPECIES_ID } from '../../data/species.js';
import { STORIES, getStoryHint } from '../../data/story.js';
import type { WorldState } from '../../types/worldState.js';

/**
 * Satisfy the rebirth gate on an existing world: an Observatory is built,
 * the world has reached Spring day 14, and the first village is friendly.
 *
 * The gate is checked from `state`, so setting these fields on the world
 * before the engine is constructed is enough.
 */
const satisfyRebirthGate = (world: WorldState): void => {
  world.monuments['temple_of_the_grand_forge'] = { completed: 1, progress: 0, building: false };
  world.gameTime = REBIRTH_SPRING_DAY_TIME;
  if (world.exploration.villages[0]) {
    world.exploration.villages[0]!.status = 'friendly';
  }
};

/**
 * A world that satisfies the rebirth gate.
 *
 * The world is built first and handed to the engine, because `getState()`
 * returns a shallow copy: a top-level scalar like `gameTime` set on the
 * copy would not reach the engine's real state.
 */
const worldReadyForRebirth = (): GameEngine => {
  const world = createTestWorld({ population: 5, maxPopulation: 50 });
  satisfyRebirthGate(world);

  return engineFromWorld(world);
};

/**
 * Re-satisfy the rebirth gate on an existing engine.
 *
 * `getState()` returns a shallow copy, so a top-level scalar like
 * `gameTime` set on the copy does not reach the engine's real state. The
 * gate is satisfied on the copy and the whole state is loaded back, so the
 * primitive lands on the real state too.
 */
const reSatisfyGate = (engine: GameEngine): void => {
  const state = engine.getState();
  satisfyRebirthGate(state);
  engine.loadState(state);
};

/**
 * An engine built from an exact world, so top-level scalars (population,
 * gameTime, peakPopulation) are set on the real state, not a copy.
 */
const engineFromWorld = (world: WorldState): GameEngine => new GameEngine(world);

describe('the initial story log', () => {
  it('starts with the multiverse intro entry', () => {
    expect.assertions(4);
    const engine = new GameEngine();
    const log = engine.getStoryLog();

    expect(log).toHaveLength(1);
    expect(log[0]!.type).toBe('story');
    expect(log[0]!.id).toBe('story-intro');
    expect(log[0]!.gameTime).toBe(0);
  });

  it('reports the latest entry id', () => {
    expect.assertions(1);
    const engine = new GameEngine();

    expect(engine.getLatestStoryEntryId()).toBe('story-intro');
  });
});

describe('addStoryEntry', () => {
  it('prepends a new entry so the newest is first', () => {
    expect.assertions(3);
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
    expect.assertions(2);
    const engine = new GameEngine();

    const a = engine.addStoryEntry({ type: 'story', text: 'a', gameTime: 1 });
    const b = engine.addStoryEntry({ type: 'story', text: 'b', gameTime: 2 });

    expect(a.id).not.toBe(b.id);
    expect(a.id).toBeTruthy();
  });

  it('keeps an explicit id', () => {
    expect.assertions(1);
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
    expect.assertions(2);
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
    expect.assertions(4);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const log = engine.getStoryLog();
    const rebirthEntries = log.filter((e) => e.type === 'rebirth');

    expect(rebirthEntries).toHaveLength(1);
    expect(rebirthEntries[0]!.rebirthType).toBe('observatory');
    expect(rebirthEntries[0]!.text).toMatch(/performed a rebirth/i);
    expect(rebirthEntries[0]!.stats).toBeDefined();
  });

  it('the begin entry is permanent (no cancel path)', () => {
    expect.assertions(3);
    const world = createTestWorld({ population: 5, maxPopulation: 50 });
    satisfyRebirthGate(world);
    // satisfyRebirthGate sets gameTime to the Spring-day-14 threshold
    // (780s = 13 days); cumulativeGameDays advances by that day count.
    const engine = engineFromWorld(world);

    engine.beginRebirth();

    // The entry and the advanced cumulative counter stay — a rebirth is
    // irreversible, so there is nothing to roll back.
    expect(engine.getStoryLog().filter((e) => e.type === 'rebirth')).toHaveLength(1);
    expect(engine.getState().cumulativeGameDays).toBe(13);
    expect(engine.getPendingRebirth()).not.toBeNull();
  });

  it('confirming keeps the entry recorded at begin', () => {
    expect.assertions(1);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();
    const beginEntry = engine.getStoryLog()[0];

    engine.confirmRebirth();

    // The same entry survives the rebirth onto the new world.
    expect(engine.hasStoryEntry(beginEntry!.id)).toBe(true);
  });

  it('keeps the rebirth entry above the intro', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();

    engine.beginRebirth();

    const log = engine.getStoryLog();

    expect(log[0]!.type).toBe('rebirth');
    expect(log.find((e) => e.id === 'story-intro')).toBeDefined();
  });

  it('snapshots the final and peak population', () => {
    expect.assertions(2);
    const world = createTestWorld({ population: 12, maxPopulation: 50 });
    world.species[DEFAULT_SPECIES_ID]!.count = 12;
    world.population = 12;
    world.peakPopulation = 20;
    satisfyRebirthGate(world);
    const engine = engineFromWorld(world);

    engine.beginRebirth();

    const rebirth = engine.getStoryLog()[0];
    expect(rebirth!.stats?.finalPopulation).toBe(12);
    expect(rebirth!.stats?.peakPopulation).toBe(20);
  });

  it('records the species life-weighted average of summed stats', () => {
    expect.assertions(2);
    // Two humans (each stat 100, total 700) and one elf (each stat 100 too
    // in a test world): (700*2 + 700*1) / 3 = 700.
    const world = createTestWorld({ population: 3, maxPopulation: 50 });
    world.species['human']!.count = 2;
    world.species['elf']!.count = 1;
    world.population = 3;
    satisfyRebirthGate(world);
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
    satisfyRebirthGate(mixed);
    const mixedEngine = engineFromWorld(mixed);

    mixedEngine.beginRebirth();

    expect(mixedEngine.getStoryLog()[0]!.stats?.weightedAvgStatTotal)
      .toBeCloseTo((700 * 2 + 800) / 3, 5);
  });

  it('lists the species in the village and in the entry text', () => {
    expect.assertions(2);
    const world = createTestWorld({ population: 5, maxPopulation: 50 });
    world.species['human']!.count = 3;
    world.species['elf']!.count = 2;
    world.population = 5;
    satisfyRebirthGate(world);
    const engine = engineFromWorld(world);

    engine.beginRebirth();

    const rebirth = engine.getStoryLog()[0];
    expect(rebirth!.stats?.speciesInVillage).toEqual(
      expect.arrayContaining(['Human', 'Elf']),
    );
    expect(rebirth!.text).toMatch(/Species in village: Human, Elf/);
  });

  it('accumulates cumulative game-days across runs', () => {
    expect.assertions(4);
    // Each run reaches the Spring-day-14 rebirth threshold (780s = 13 days).
    const firstWorld = createTestWorld({ population: 5, maxPopulation: 50 });
    satisfyRebirthGate(firstWorld);
    const engine = engineFromWorld(firstWorld);

    engine.beginRebirth();
    engine.confirmRebirth();

    const firstRebirth = engine.getStoryLog().find((e) => e.type === 'rebirth');
    expect(firstRebirth!.stats?.gameDays).toBe(13);
    expect(firstRebirth!.stats?.cumulativeGameDays).toBe(13);

    // A second run also lasts 13 days. The engine returns a shallow copy
    // from getState(), so top-level scalars are set through loadState to
    // reach the real state.
    const secondWorld = engine.getState();
    satisfyRebirthGate(secondWorld);
    engine.loadState(secondWorld);

    engine.beginRebirth();
    engine.confirmRebirth();

    const secondRebirth = engine.getStoryLog().find((e) => e.type === 'rebirth');
    expect(secondRebirth!.stats?.gameDays).toBe(13);
    expect(secondRebirth!.stats?.cumulativeGameDays).toBe(26);
  });

  it('resets peak population to the new world\'s population', () => {
    expect.assertions(1);
    const world = createTestWorld({ population: 30, maxPopulation: 50 });
    world.species[DEFAULT_SPECIES_ID]!.count = 30;
    world.population = 30;
    world.peakPopulation = 30;
    satisfyRebirthGate(world);
    const engine = engineFromWorld(world);

    engine.beginRebirth();
    engine.confirmRebirth();

    // The new world starts at 5 people, so the peak resets there.
    expect(engine.getState().peakPopulation).toBe(5);
  });
});

describe('peak population tracking', () => {
  it('raises the high-water mark when the population grows', () => {
    expect.assertions(2);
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
    expect.assertions(2);
    const engine = worldReadyForRebirth();
    // Lower the cap so the trim is exercised.
    engine.setStorySettings({ maxRebirthEntries: 2 });

    // Perform four rebirths; only the last two rebirth entries survive.
    for (let i = 0; i < 4; i++) {
      reSatisfyGate(engine);
      engine.beginRebirth();
      engine.confirmRebirth();
    }

    const rebirthEntries = engine.getStoryLog().filter((e) => e.type === 'rebirth');
    expect(rebirthEntries).toHaveLength(2);

    // The intro story entry is never trimmed.
    expect(engine.getStoryLog().find((e) => e.id === 'story-intro')).toBeDefined();
  });

  it('trimRebirthLog drops older rebirth entries directly', () => {
    expect.assertions(2);
    const engine = worldReadyForRebirth();
    engine.setStorySettings({ maxRebirthEntries: 100 });

    for (let i = 0; i < 5; i++) {
      reSatisfyGate(engine);
      engine.beginRebirth();
      engine.confirmRebirth();
    }

    expect(engine.getStoryLog().filter((e) => e.type === 'rebirth')).toHaveLength(5);

    engine.trimRebirthLog(1);

    expect(engine.getStoryLog().filter((e) => e.type === 'rebirth')).toHaveLength(1);
  });

  it('lowering the cap trims immediately', () => {
    expect.assertions(1);
    const engine = worldReadyForRebirth();

    for (let i = 0; i < 5; i++) {
      reSatisfyGate(engine);
      engine.beginRebirth();
      engine.confirmRebirth();
    }

    engine.setStorySettings({ maxRebirthEntries: 1 });

    expect(engine.getStoryLog().filter((e) => e.type === 'rebirth')).toHaveLength(1);
  });
});

describe('story log save round-trip', () => {
  it('preserves the story log and settings across serialize/deserialize', () => {
    expect.assertions(4);
    const engine = worldReadyForRebirth();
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
    expect.assertions(2);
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

describe('story entry read state', () => {
  it('new entries are unread by default', () => {
    expect.assertions(2);
    const engine = new GameEngine();

    // The intro entry has no `read` field, so it reads as unread.
    expect(engine.getStoryLog().every((e) => e.read === undefined)).toBe(true);
    expect(engine.getStoryLog().some((e) => !e.read)).toBe(true);
  });

  it('a freshly added entry is unread', () => {
    expect.assertions(1);
    const engine = new GameEngine();

    const entry = engine.addStoryEntry({ type: 'story', text: 'new', gameTime: 1 });

    expect(entry.read).toBeUndefined();
  });

  it('markAllStoryRead sets read on every entry', () => {
    expect.assertions(1);
    const engine = new GameEngine();
    engine.addStoryEntry({ type: 'story', text: 'second', gameTime: 5 });

    engine.markAllStoryRead();

    expect(engine.getStoryLog().every((e) => e.read === true)).toBe(true);
  });

  it('markAllStoryRead is a no-op when every entry is already read', () => {
    expect.assertions(2);
    const engine = new GameEngine();
    engine.markAllStoryRead();
    const logIdsBefore = engine.getStoryLog().map((e) => e.id);

    engine.markAllStoryRead();

    // No notification churn — the entries are untouched (same ids, still read).
    expect(engine.getStoryLog().map((e) => e.id)).toEqual(logIdsBefore);
    expect(engine.getStoryLog().every((e) => e.read === true)).toBe(true);
  });

  it('a newly added entry after markAllStoryRead is unread again', () => {
    expect.assertions(2);
    const engine = new GameEngine();
    engine.markAllStoryRead();

    engine.addStoryEntry({ type: 'story', text: 'fresh', gameTime: 9 });

    const unread = engine.getStoryLog().filter((e) => !e.read);
    expect(unread).toHaveLength(1);
    expect(unread[0]!.text).toBe('fresh');
  });

  it('the read flag survives a save round-trip', () => {
    expect.assertions(1);
    const engine = new GameEngine();
    engine.addStoryEntry({ type: 'story', text: 'seen', gameTime: 3 });
    engine.markAllStoryRead();

    const payload = serializeState(engine.getState());
    const restored = deserializePayload(payload);

    expect(restored.storyLog.every((e) => e.read === true)).toBe(true);
  });

  it('an old save without read fields loads every entry unread', () => {
    expect.assertions(1);
    const engine = new GameEngine();
    const payload = serializeState(engine.getState());

    // Strip the read field from every entry, as an older save would.
    for (const entry of payload.storyLog ?? []) {
      delete entry.read;
    }

    const restored = deserializePayload(payload);

    expect(restored.storyLog.every((e) => e.read === undefined)).toBe(true);
  });
});

describe('story hints', () => {
  it('dismisses a hint as a soft delete and restores them all', () => {
    expect.assertions(5);
    const engine = engineFromWorld(createTestWorld());
    const id = STORIES.firstRebirth.id;

    expect(getStoryHint(id)).toBeDefined();
    expect(engine.isStoryHintDismissed(id)).toBe(false);

    engine.dismissStoryHint(id);
    engine.dismissStoryHint(id);
    expect(engine.isStoryHintDismissed(id)).toBe(true);
    expect(engine.getStorySettings().dismissedHints).toEqual([id]);

    engine.restoreStoryHints();
    expect(engine.isStoryHintDismissed(id)).toBe(false);
  });

  it('survives a rebirth', () => {
    expect.assertions(1);
    const world = createTestWorld({ population: 5, maxPopulation: 50 });
    satisfyRebirthGate(world);
    const engine = engineFromWorld(world);
    const id = STORIES.firstRebirth.id;

    engine.dismissStoryHint(id);
    engine.beginRebirth();
    engine.confirmRebirth();
    expect(engine.isStoryHintDismissed(id)).toBe(true);
  });
});
