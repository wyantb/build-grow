import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getGameState, resetGameState } from '../../hooks/useGameState.js';
import { useSaveActions } from '../../hooks/useSaveSystem.js';
import {
  clearLocalSave,
  createEnvelope,
  decodeEnvelope,
  SAVE_STORAGE_KEY,
  serializeState,
} from '../saveSystem.js';
import { gzipBytes } from '../gzip.js';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';

/**
 * The tests run in Node, which has no DOM. The save code only touches the
 * DOM for the file download, so the pieces that need a DOM are stubbed here.
 */
const localStorageStub = (): Storage => {
  const store = new Map<string, string>();

  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => [...store.keys()][index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  } as Storage;
};

let storage: Storage;

/**
 * The game starts with no huts; the city center provides housing.
 * The first hut the player builds is `hut-0`.
 */
const STARTING_HUTS = 0;

beforeEach(() => {
  storage = localStorageStub();
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
  clearLocalSave();
  resetGameState();
});

afterEach(() => {
  clearLocalSave();
  resetGameState();
});

/**
 * The save actions are the same ones the settings panel drives.
 */
describe('saving and loading through the game', () => {
  it('puts the world back to where the save was taken', async () => {
    expect.assertions(5);
    const gameState = getGameState();
    const { saveNow, loadNow } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    const saved = await saveNow();

    expect(saved.ok).toBe(true);

    const savedCount = gameState.getBuildingCounts()['hut'] ?? 0;

    expect(savedCount).toBeGreaterThan(0);

    // The world moves on: another hut is built.
    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    expect(gameState.getBuildingCounts()['hut']).toBe(savedCount + 1);

    const loaded = await loadNow();

    expect(loaded.ok).toBe(true);
    expect(gameState.getBuildingCounts()['hut']).toBe(savedCount);
  });

  it('reports that it saved and that it loaded', async () => {
    expect.assertions(2);
    const gameState = getGameState();
    const { saveStatus, saveNow, loadNow } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    expect(saveStatus()?.text).toBe('Game saved.');

    await loadNow();

    expect(saveStatus()?.text).toBe('Game loaded.');
  });

  it('keeps a building that was built while the game was running', async () => {
    expect.assertions(3);
    const gameState = getGameState();
    const { saveNow, loadNow } = useSaveActions();

    gameState.buildBuilding('hut');

    await saveNow();

    gameState.gameEngine.runTicks(4);
    gameState.mirrorEngineState();

    // The world starts with no huts.
    expect(gameState.getBuildings()['hut-0']?.id).toBe('hut');

    await loadNow();

    // The load brings the building back.
    expect(gameState.getBuildings()['hut-0']?.id).toBe('hut');
    expect(gameState.getBuildingCounts()['hut']).toBe(STARTING_HUTS + 1);
  });

  it('drops a building that the saved world does not have', async () => {
    expect.assertions(2);
    const gameState = getGameState();
    const { saveNow, loadNow } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    const savedHuts = Object.values(gameState.getBuildings())
      .filter((building) => building.id === 'hut').length;

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    expect(Object.values(gameState.getBuildings())
      .filter((building) => building.id === 'hut')).toHaveLength(savedHuts + 1);

    await loadNow();

    expect(Object.values(gameState.getBuildings())
      .filter((building) => building.id === 'hut')).toHaveLength(savedHuts);
  });

  it('writes the loaded world on the next autosave', async () => {
    expect.assertions(6);
    const gameState = getGameState();
    const { saveNow, loadNow } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    // The world moves on with a second hut.
    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    expect(gameState.getBuildingCounts()['hut']).toBe(STARTING_HUTS + 2);

    // The load puts the world back to one hut.
    await loadNow();

    expect(gameState.getBuildingCounts()['hut']).toBe(STARTING_HUTS + 1);

    // The next autosave must write the loaded world, not the world that was
    // loaded over. A stale save here would undo the load on the next reload.
    await saveNow();

    const stored = storage.getItem(SAVE_STORAGE_KEY);

    expect(stored).not.toBeNull();

    const decoded = await decodeEnvelope(stored?.replace('BG1:', '') ?? '');

    expect(decoded.ok).toBe(true);

    if (!decoded.ok) {
      return;
    }

    expect(decoded.envelope.state.buildingCounts['hut']).toBe(STARTING_HUTS + 1);
    expect(Object.keys(decoded.envelope.state.buildings)).toEqual(['hut-0']);
  });

  it('leaves the engine, the store and the saved file agreeing', async () => {
    expect.assertions(5);
    const gameState = getGameState();
    const { saveNow, loadNow } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    // The world moves on: a second hut and a market.
    gameState.buildBuilding('hut');
    gameState.buildBuilding('market');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await loadNow();

    const engineState = gameState.gameEngine.getState();
    const stored = storage.getItem(SAVE_STORAGE_KEY);
    const decoded = await decodeEnvelope(stored?.replace('BG1:', '') ?? '');

    expect(decoded.ok).toBe(true);

    if (!decoded.ok) {
      return;
    }

    const payload = decoded.envelope.state;

    // The engine, the store and the saved payload must all hold the same
    // world. A disagreement here is what makes a load look like it worked
    // while the next save undoes it.
    expect(engineState.buildingCounts).toEqual(payload.buildingCounts);
    expect(gameState.getBuildingCounts()).toEqual(payload.buildingCounts);
    expect(Object.keys(engineState.buildings).sort())
      .toEqual(Object.keys(payload.buildings).sort());
    expect(Object.keys(gameState.getBuildings()).sort())
      .toEqual(Object.keys(payload.buildings).sort());
  });

  it('runs a save and a load one after the other, never both at once', async () => {
    expect.assertions(3);
    const gameState = getGameState();
    const { saveNow, loadNow } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    // The world moves on with a second hut.
    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    // A save starts against the two-hut world, but the write is not instant.
    const inFlight = saveNow();

    // The load is asked for while that save is still being compressed. It
    // waits its turn rather than racing it, so it reads the file the save
    // just wrote.
    const load = loadNow();

    await Promise.all([inFlight, load]);

    const stored = storage.getItem(SAVE_STORAGE_KEY);
    const decoded = await decodeEnvelope(stored?.replace('BG1:', '') ?? '');

    expect(decoded.ok).toBe(true);

    if (!decoded.ok) {
      return;
    }

    // The load ran last and read what the save wrote, so the world and the
    // file agree.
    expect(gameState.getBuildingCounts()['hut']).toBe(STARTING_HUTS + 2);
    expect(decoded.envelope.state.buildingCounts['hut']).toBe(STARTING_HUTS + 2);
  });

  it('runs a load that was asked for first before the save behind it', async () => {
    expect.assertions(3);
    const gameState = getGameState();
    const { saveNow, loadNow } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    // The world moves on with a second hut.
    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    // The load is asked for first, so it runs first and reads the one-hut
    // file. The save behind it picks up the world the load restored.
    const load = loadNow();
    const save = saveNow();

    await Promise.all([load, save]);

    expect(gameState.getBuildingCounts()['hut']).toBe(STARTING_HUTS + 1);

    const stored = storage.getItem(SAVE_STORAGE_KEY);
    const decoded = await decodeEnvelope(stored?.replace('BG1:', '') ?? '');

    expect(decoded.ok).toBe(true);

    if (!decoded.ok) {
      return;
    }

    expect(decoded.envelope.state.buildingCounts['hut']).toBe(STARTING_HUTS + 1);
  });

  it('reports that it is busy while a save or a load runs', async () => {
    expect.assertions(3);
    const { busy, saveNow } = useSaveActions();

    expect(busy()).toBe(false);

    const saving = saveNow();

    expect(busy()).toBe(true);

    await saving;

    expect(busy()).toBe(false);
  });

  it('throws the world away on a hard reset', async () => {
    expect.assertions(5);
    const gameState = getGameState();
    const { saveNow, hardReset } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    expect(gameState.getBuildingCounts()['hut']).toBe(1);

    hardReset();

    // The world is a brand new one again: no huts (the city center provides
    // housing), the starting resources, and the population back at its first
    // value.
    expect(gameState.getBuildingCounts()['hut']).toBeUndefined();
    expect(Object.keys(gameState.getBuildings())).toEqual([]);
    expect(gameState.getResources().wood).toBe(250);
    expect(gameState.getPopulation()).toBe(5);
  });

  it('keeps the saved game through a hard reset, so it can be loaded back', async () => {
    expect.assertions(3);
    const gameState = getGameState();
    const { saveNow, loadNow, hardReset } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    // After reset the world is fresh — no huts.
    hardReset();

    expect(gameState.getBuildingCounts()['hut']).toBeUndefined();

    // The old world comes back.
    await loadNow();

    expect(gameState.getBuildingCounts()['hut']).toBe(1);
    expect(gameState.getPopulation()).toBe(5);
  });

  it('holds the autosave off after a hard reset', async () => {
    expect.assertions(2);
    const gameState = getGameState();
    const { saveNow, hardReset, autosaveSuspended } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    hardReset();

    expect(autosaveSuspended()).toBe(true);

    // Saving by hand ends the hold, because the player has now chosen what
    // the saved game should be.
    await saveNow();

    expect(autosaveSuspended()).toBe(false);
  });

  it('saves, resets and loads back a world with a building', async () => {
    expect.assertions(3);
    const gameState = getGameState();
    const { saveNow, loadNow, hardReset } = useSaveActions();

    // A second hut, built and counted.
    gameState.buildBuilding('hut');
    gameState.mirrorEngineState();

    await saveNow();

    hardReset();

    expect(Object.keys(gameState.getBuildings())).toEqual([]);

    await loadNow();

    // The building is back, and it is counted.
    expect(gameState.getBuildings()['hut-0']?.id).toBe('hut');
    expect(gameState.getBuildingCounts()['hut']).toBe(STARTING_HUTS + 1);
  });

  it('writes the save to the browser', async () => {
    expect.assertions(2);
    const gameState = getGameState();
    const { saveNow } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.gameEngine.runTicks(20);
    gameState.mirrorEngineState();

    await saveNow();

    const stored = storage.getItem(SAVE_STORAGE_KEY);

    expect(stored).not.toBeNull();
    expect(stored?.startsWith('BG1:')).toBe(true);
  });

  it('reports an error when there is no save to load', async () => {
    expect.assertions(2);
    const { saveStatus, loadNow } = useSaveActions();

    const result = await loadNow();

    expect(result.ok).toBe(false);
    expect(saveStatus()?.kind).toBe('error');
  });

  it('replaces the world with the game in a file', async () => {
    expect.assertions(4);
    const gameState = getGameState();
    const { importFromFile } = useSaveActions();

    // A world of its own, saved to a file the way the export button does.
    const source = new GameEngine(createTestWorld({
      population: 17,
      buildings: ['hut', 'hut', 'farm'],
    }));

    source.runTicks(12);

    const envelope = createEnvelope(serializeState(source.getState()));
    const file = new File([await gzipBytes(JSON.stringify(envelope))], 'save.json.gz');

    // The world being played is a different one.
    gameState.buildBuilding('hut');
    gameState.mirrorEngineState();

    const result = await importFromFile(file);

    expect(result.ok).toBe(true);

    gameState.mirrorEngineState();

    expect(gameState.getPopulation()).toBe(17);
    expect(gameState.getBuildingCounts()['hut']).toBe(2);
    expect(gameState.getBuildingCounts()['farm']).toBe(1);
  });

  it('refuses a file that is not a save and leaves the world alone', async () => {
    expect.assertions(3);
    const gameState = getGameState();
    const { importFromFile, saveStatus } = useSaveActions();

    gameState.buildBuilding('hut');
    gameState.mirrorEngineState();

    const file = new File(['this is not a save'], 'save.json.gz');

    const result = await importFromFile(file);

    expect(result.ok).toBe(false);
    expect(saveStatus()?.kind).toBe('error');
    expect(Object.keys(gameState.getBuildings())).toEqual(['hut-0']);
  });
});
