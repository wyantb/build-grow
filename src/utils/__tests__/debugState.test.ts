import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { WorldStateSchema } from '../../types/worldState.js';
import {
  DEBUG_PRESETS,
  buildDebugState,
  consumeDebugTakeover,
  getConsumedDebugPreset,
  getDebugPreset,
  loadDebugStatePayload,
  _resetDebugTakeoverForTests,
} from '../debugState.js';
import { DEFAULT_COLOR_PALETTE, DEFAULT_FONT_CHOICE } from '../../data/settings.js';
import { INFLUENCE_KEYS } from '../../data/monuments.js';
import { SAVE_STORAGE_KEY } from '../../systems/saveSystem.js';
import brianIronPayload from '../debugStates/brianIron.json';
import brianNearMonu1Payload from '../debugStates/brianNearMonu1.json';
import brianMonuDone1Payload from '../debugStates/brianMonuDone1.json';
import brianRebirth1Payload from '../debugStates/brianRebirth1.json';
import brianBirth2Payload from '../debugStates/brianBirth2.json';
import brian2RbReadyPayload from '../debugStates/brian2RbReady.json';
import brian2VictorianDonePayload from '../debugStates/brian2VictorianDone.json';

/**
 * Every debug state must load to a WorldState the schema accepts.
 *
 * A debug-state JSON is a faithful extract of a period save, so it may
 * predate the current game version and omit fields the catalog now requires.
 * The loader (`loadDebugStatePayload`) polyfills the straightforward gaps
 * (missing resource keys); this test guards that the result still parses, so
 * a debug state cannot silently drift out of schema as the game evolves.
 *
 * Add a case here for each new debug-state JSON wired into debugState.ts.
 */
describe('debug states load to a schema-valid WorldState', () => {
  it.each(DEBUG_PRESETS)('preset %s builds a schema-valid WorldState', (preset) => {
    expect.assertions(1);
    const state = buildDebugState(preset);

    const result = WorldStateSchema.safeParse(state);

    expect(
      result.success,
      result.success ? '' : JSON.stringify(result.error.issues, null, 2),
    ).toBe(true);
  });

  it.each(DEBUG_PRESETS)('preset %s carries the default color palette', (preset) => {
    expect.assertions(1);

    expect(buildDebugState(preset).settings.colorPalette).toBe(DEFAULT_COLOR_PALETTE);
  });

  it.each(DEBUG_PRESETS)('preset %s carries the default font', (preset) => {
    expect.assertions(1);

    expect(buildDebugState(preset).settings.font).toBe(DEFAULT_FONT_CHOICE);
  });

  it('the brianIron debug state carries its Iron-Age progress', () => {
    expect.assertions(2);
    // A smoke check that the period save actually loaded, not just that some
    // state parsed: the save had researched iron_smelting and held iron.
    const state = loadDebugStatePayload(brianIronPayload as unknown as Parameters<typeof loadDebugStatePayload>[0]);

    expect(state.researchedTechnologies).toContain('iron_smelting');
    expect(state.resources.iron).toBeGreaterThan(0);
  });

  it('the brianNearMonu1 debug state carries its late first-rebirth progress', () => {
    expect.assertions(3);
    // A smoke check: the save was a late first-rebirth run that had reached
    // astronomy (the Observatory chain) and staffed chiefs and philosophers.
    const state = loadDebugStatePayload(brianNearMonu1Payload as unknown as Parameters<typeof loadDebugStatePayload>[0]);

    expect(state.researchedTechnologies).toContain('astronomy');
    expect(state.jobs['chief']?.workers).toBeGreaterThan(0);
    expect(state.jobs['philosopher']?.workers).toBeGreaterThan(0);
  });

  it('the brianMonuDone1 debug state carries a finished first monument', () => {
    expect.assertions(2);
    const state = loadDebugStatePayload(brianMonuDone1Payload as unknown as Parameters<typeof loadDebugStatePayload>[0]);

    expect(WorldStateSchema.safeParse(state).success).toBe(true);
    expect(state.monuments['temple_of_the_grand_forge']?.completed).toBeGreaterThanOrEqual(1);
  });

  it('the brianBirth2 debug state loads with an elf, Foundation Productivity and a fixed seed', () => {
    expect.assertions(4);
    const state = loadDebugStatePayload(brianBirth2Payload as unknown as Parameters<typeof loadDebugStatePayload>[0]);

    expect(WorldStateSchema.safeParse(state).success).toBe(true);
    expect(state.species['elf']?.count).toBe(1);
    expect(state.prestige.purchases['foundation_productivity']).toBe(1);
    expect(state.rebirthSpeciesSeed).toBe((brianBirth2Payload as { rebirthSpeciesSeed: string }).rebirthSpeciesSeed);
  });

  it('the brian2VictorianDone debug state carries Medicine in the second life', () => {
    expect.assertions(3);
    const state = loadDebugStatePayload(brian2VictorianDonePayload as unknown as Parameters<typeof loadDebugStatePayload>[0]);

    expect(state.researchedTechnologies).toContain('medicine');
    expect(state.prestige.rebirthCount).toBe(1);
    expect(state.monuments['temple_of_the_grand_forge']?.completed).toBe(1);
  });

  it('the brianRebirth1 debug state loads and carries a finished first monument', () => {
    expect.assertions(2);
    const state = loadDebugStatePayload(brianRebirth1Payload as unknown as Parameters<typeof loadDebugStatePayload>[0]);

    expect(WorldStateSchema.safeParse(state).success).toBe(true);
    expect(state.monuments['temple_of_the_grand_forge']?.completed).toBeGreaterThanOrEqual(1);
  });
});

/**
 * The takeover clears the saved game and strips the query param, so a debug
 * preset replaces whatever the player had and a plain refresh starts from the
 * preset instead of reloading it.
 *
 * The tests stub `window`, `history` and `localStorage` because the suite
 * runs in Node, where none of them exist.
 */
describe('debug-state takeover', () => {
  // A tiny in-memory localStorage, since the suite runs in Node.
  const makeStorage = (): Storage => {
    const store = new Map<string, string>();

    return {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (key) => store.get(key) ?? null,
      key: (index) => [...store.keys()][index] ?? null,
      removeItem: (key) => {
        store.delete(key);
      },
      setItem: (key, value) => {
        store.set(key, value);
      },
    } as Storage;
  };

  let storage: Storage;
  // The URL the stubbed location reports. Tests mutate this before a call.
  let currentUrl: string;
  let replaceStateUrl: string | null;

  const stubWindow = (url: string) => {
    currentUrl = url;

    // `search` and `href` are kept live against `currentUrl`, because
    // `replaceState` updates the URL the takeover reads back from. In a real
    // browser these reflect the current URL; the stub mirrors that.
    const locationStub = {
      get href() {
        return currentUrl;
      },
      get search() {
        return new URL(currentUrl).search;
      },
      get pathname() {
        return new URL(currentUrl).pathname;
      },
      get hash() {
        return new URL(currentUrl).hash;
      },
    };

    const historyStub = {
      state: null,
      replaceState: (_state: unknown, _unused: string, url2: string) => {
        replaceStateUrl = url2;
        currentUrl = new URL(url2, currentUrl).href;
      },
    };

    (globalThis as Record<string, unknown>)['window'] = globalThis;
    (globalThis as Record<string, unknown>)['location'] = locationStub;
    (globalThis as Record<string, unknown>)['history'] = historyStub;
  };

  beforeEach(() => {
    _resetDebugTakeoverForTests();
    storage = makeStorage();
    replaceStateUrl = null;
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    _resetDebugTakeoverForTests();
    delete (globalThis as Record<string, unknown>)['window'];
    delete (globalThis as Record<string, unknown>)['location'];
    delete (globalThis as Record<string, unknown>)['history'];
  });

  it('clears the saved game when a preset takes over', () => {
    expect.assertions(2);
    storage.setItem(SAVE_STORAGE_KEY, 'BG1:a-stale-save');
    stubWindow('http://localhost:3000/?debugState=brianIron');

    const preset = consumeDebugTakeover();

    expect(preset).toBe('brianIron');
    expect(storage.getItem(SAVE_STORAGE_KEY)).toBeNull();
  });

  it('strips the debugState param from the URL via replaceState', () => {
    expect.assertions(2);
    stubWindow('http://localhost:3000/?debugState=brianIron');

    consumeDebugTakeover();

    // replaceState was called with a URL that no longer carries the param.
    expect(replaceStateUrl).not.toBeNull();
    expect(replaceStateUrl).not.toContain('debugState');
  });

  it('is a one-shot: a second call does not clear a save made since', () => {
    expect.assertions(3);
    stubWindow('http://localhost:3000/?debugState=brianIron');

    expect(consumeDebugTakeover()).toBe('brianIron');

    // The player saves by hand after the takeover.
    storage.setItem(SAVE_STORAGE_KEY, 'BG1:a-real-save');

    // A second consumer (the game loop also reads the param) must not throw
    // the save away.
    expect(consumeDebugTakeover()).toBeNull();
    expect(storage.getItem(SAVE_STORAGE_KEY)).toBe('BG1:a-real-save');
  });

  it('returns null and leaves the save alone when there is no param', () => {
    expect.assertions(3);
    storage.setItem(SAVE_STORAGE_KEY, 'BG1:a-real-save');
    stubWindow('http://localhost:3000/');

    expect(consumeDebugTakeover()).toBeNull();
    expect(storage.getItem(SAVE_STORAGE_KEY)).toBe('BG1:a-real-save');
    expect(replaceStateUrl).toBeNull();
  });

  it('reports the consumed preset after the URL was stripped', () => {
    expect.assertions(2);
    stubWindow('http://localhost:3000/?debugState=brianIron');

    consumeDebugTakeover();

    // After the takeover the param is gone, so getDebugPreset reads null.
    expect(getDebugPreset()).toBeNull();
    // But the consumed preset is still known, so the game loop can pause.
    expect(getConsumedDebugPreset()).toBe('brianIron');
  });

  it('refuses an unknown preset and leaves the save alone', () => {
    expect.assertions(2);
    storage.setItem(SAVE_STORAGE_KEY, 'BG1:a-real-save');
    stubWindow('http://localhost:3000/?debugState=nope');

    expect(consumeDebugTakeover()).toBeNull();
    expect(storage.getItem(SAVE_STORAGE_KEY)).toBe('BG1:a-real-save');
  });
});

/**
 * The influence history ring of a later-loop debug state matches what the
 * earlier loops' states ended with: loop 1 ends at the brianRebirth1 snapshot,
 * loop 2 at brian2RbReady's influence stock. A state of loop N carries the
 * N-1 most recent snapshots, most-recent first.
 */
describe('debug state influence history is consistent across loops', () => {
  const loop1End = (brianRebirth1Payload as unknown as { pendingRebirth: { influenceSnapshot: Record<string, number> } })
    .pendingRebirth.influenceSnapshot;
  // The recorded states carry rings only for the influences their snapshots hold.
  const influenceKeys = INFLUENCE_KEYS.filter((key) => key in loop1End);
  const loop2End = loadDebugStatePayload(
    brian2RbReadyPayload as unknown as Parameters<typeof loadDebugStatePayload>[0],
  ).resources as unknown as Record<string, number>;

  const stateOf = (preset: (typeof DEBUG_PRESETS)[number]) => buildDebugState(preset);

  it.each(['brianBirth2', 'brianMidMonu2', 'brianRb2Monu2', 'brian2VictorianDone', 'brian2RbReady'] as const)(
    'loop-2 state %s has loop 1 as WI(1), never below what brianMonuDone1 reflects',
    (preset) => {
      expect.assertions(influenceKeys.length * 3);
      const ring = stateOf(preset).prestige.influenceHistory;
      const monuDone1 = stateOf('brianMonuDone1').resources as unknown as Record<string, number>;

      for (const key of influenceKeys) {
        expect(ring[key]).toHaveLength(1);
        expect(ring[key]?.[0]).toBe(loop1End[key]);
        expect(ring[key]?.[0]).toBeGreaterThanOrEqual(monuDone1[key] ?? 0);
      }
    },
  );

  it.each(['brian3Rebirth', 'brian3Monu2', 'brian3RbReady'] as const)(
    'loop-3 state %s has loop 2 as WI(1) and loop 1 as WI(2)',
    (preset) => {
      expect.assertions(influenceKeys.length * 3);
      const ring = stateOf(preset).prestige.influenceHistory;

      for (const key of influenceKeys) {
        expect(ring[key]).toHaveLength(2);
        expect(ring[key]?.[0]).toBe(loop2End[key]);
        expect(ring[key]?.[1]).toBe(loop1End[key]);
      }
    },
  );

  it.each(['brian4Rebirth', 'brian4Monu2StartQuick', 'brian4Monu3Steam', 'brian4InfSpike'] as const)('loop-4 state %s has loop 2 as WI(2) and loop 1 as WI(3)', (preset) => {
    expect.assertions(influenceKeys.length * 3);
    const ring = stateOf(preset).prestige.influenceHistory;

    for (const key of influenceKeys) {
      expect(ring[key]).toHaveLength(3);
      expect(ring[key]?.[1]).toBe(loop2End[key]);
      expect(ring[key]?.[2]).toBe(loop1End[key]);
    }
  });

  it('loop-5 state brian5Maybe has four finished loops and loop 2 as WI(2)', () => {
    expect.assertions(influenceKeys.length * 2 + 1);
    const state = stateOf('brian5Maybe');
    const ring = state.prestige.influenceHistory;

    expect(state.prestige.rebirthCount).toBe(4);
    for (const key of influenceKeys) {
      expect(ring[key]).toHaveLength(4);
      expect(ring[key]?.[2]).toBe(loop2End[key]);
    }
  });
});
