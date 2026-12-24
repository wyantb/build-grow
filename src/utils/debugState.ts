import type { WorldState } from '../types/worldState.js';
import { createInitialState } from '../types/worldState.js';
import { fillResource } from '../data/resources.js';
import { clearLocalSave, deserializePayload } from '../systems/saveSystem.js';
import type { SavePayload } from '../types/saveFile.js';
import { DEBUG } from './debug.js';
import brianIronPayload from './debugStates/brianIron.json';
import brianNearMonu1Payload from './debugStates/brianNearMonu1.json';
import brianMonuDone1Payload from './debugStates/brianMonuDone1.json';
import brianRebirth1Payload from './debugStates/brianRebirth1.json';
import brianBirth2Payload from './debugStates/brianBirth2.json';
import brianMidMonu2Payload from './debugStates/brianMidMonu2.json';
import brianRb2Monu2Payload from './debugStates/brianRb2Monu2.json';
import brian2VictorianDonePayload from './debugStates/brian2VictorianDone.json';
import brian2RbReadyPayload from './debugStates/brian2RbReady.json';
import brian3RebirthPayload from './debugStates/brian3Rebirth.json';
import brian3Monu2Payload from './debugStates/brian3Monu2.json';
import brian3RbReadyPayload from './debugStates/brian3RbReady.json';
import brian4RebirthPayload from './debugStates/brian4Rebirth.json';

import brian4Monu2StartQuickPayload from './debugStates/brian4Monu2StartQuick.json';
import brian4Monu3SteamPayload from './debugStates/brian4Monu3Steam.json';
import brian4InfSpikePayload from './debugStates/brian4InfSpike.json';
import brian5MaybePayload from './debugStates/brian5Maybe.json';
import brian5LatePayload from './debugStates/brian5Mid.json';
import brian5RbReadyPayload from './debugStates/brian5RbReady.json';
import brian6RebirthPayload from './debugStates/brian6Rebirth.json';
import brian6Hour1_5Payload from './debugStates/brian6Hour1_5.json';
import brian6ForSpacePayload from './debugStates/brian6ForSpace.json';
import brian8Start2Payload from './debugStates/brian8Start2.json';
/**
 * Named debug presets selectable via `?debugState=<name>`.
 *
 * `freshGame` is a brand-new world, the same one a hard reset produces. The
 * rest are named after a debug-state JSON in `src/utils/debugStates/` — a save payload
 * extracted from a real period save (see
 * `scripts/extract-debug-state.mjs`), loaded through the real deserialize
 * path so the catalog merge, species rebuild, and story-log defaults all
 * apply.
 */
export const DEBUG_PRESETS = ['freshGame', 'brianIron', 'brianNearMonu1', 'brianMonuDone1', 'brianRebirth1', 'brianBirth2', 'brianMidMonu2', 'brianRb2Monu2', 'brian2VictorianDone', 'brian2RbReady', 'brian3Rebirth', 'brian3Monu2', 'brian3RbReady', 'brian4Rebirth', 'brian4Monu2StartQuick', 'brian4Monu3Steam', 'brian4InfSpike', 'brian5Maybe', 'brian5Mid', 'brian5RbReady', 'brian6Rebirth', 'brian6Hour1_5', 'brian6ForSpace', 'brian8Start2'] as const;
export type DebugPreset = (typeof DEBUG_PRESETS)[number];

/**
 * Read the `debugState` query param from the URL.
 *
 * Returns the preset name if valid, or `null`.
 */
export function getDebugPreset(): DebugPreset | null {
  if (typeof window === 'undefined' || typeof window.location === 'undefined') {
    return null;
  }

  const params = new URLSearchParams(window.location.search);
  const value = params.get('debugState');

  if (value && (DEBUG_PRESETS as readonly string[]).includes(value)) {
    return value as DebugPreset;
  }

  return null;
}

let takeoverConsumed = false;
let lastConsumedPreset: DebugPreset | null = null;

/**
 * Take over the game for a debug preset, dev-only.
 *
 * Loading a debug state is a one-shot: any saved game is cleared so the
 * boot-time restore cannot load the old world back over the preset, and the
 * `debugState` query param is stripped from the URL so a plain refresh starts
 * from the (now saved) preset world instead of reloading the preset again.
 *
 * Returns the preset that took over, or null when there was no `debugState`
 * param. Safe to call more than once: it only acts on the first call, so a
 * second consumer (the game loop also reads the param) does not clear a save
 * the player has since made.
 */
export function consumeDebugTakeover(): DebugPreset | null {
  if (!DEBUG || takeoverConsumed) {
    return null;
  }

  const preset = getDebugPreset();
  if (!preset) {
    return null;
  }

  takeoverConsumed = true;
  lastConsumedPreset = preset;

  // Clear any saved game so restoreOnBoot cannot bring the old world back.
  try {
    clearLocalSave();
  } catch {
    // Storage may be unavailable (private mode); the preset still loads.
  }

  // Strip the param so a refresh does not reload the preset. replaceState
  // keeps the history clean — no extra entry, no scroll jump.
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('debugState');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  } catch {
    // A non-browser environment has no history; the takeover still applied.
  }

  return preset;
}

/**
 * The preset that took over this session, if any.
 *
 * `consumeDebugTakeover` strips the URL param, so a later `getDebugPreset`
 * read returns null even though a takeover happened. This returns the preset
 * that was consumed, so the game loop can pause on it without re-reading the
 * (now clean) URL.
 */
export function getConsumedDebugPreset(): DebugPreset | null {
  return takeoverConsumed ? lastConsumedPreset : null;
}

/**
 * Reset the one-shot takeover guard.
 *
 * Tests stub `window`, `history` and `localStorage` per case, so the guard
 * that stops the real app from clearing a save twice would stick across
 * tests. The game itself never calls this.
 */
export function _resetDebugTakeoverForTests(): void {
  takeoverConsumed = false;
}

/**
 * Build a WorldState for a debug preset. ?debugState=XYZ
 *
 * Options:
 * * freshGame — a brand-new world from `createInitialState`, the same as a
 *   hard reset.
 * * brianIron — an Iron-Age period save loaded from debugStates/brianIron.json.
 * * brianNearMonu1 — a late first-rebirth save loaded from
 *   debugStates/brianNearMonu1.json.
 * * brianMonuDone1 — a save with the first monument finished, loaded from
 *   debugStates/brianMonuDone1.json.
 * * brianRebirth1 — a save with the rebirth begun, loaded from
 *   debugStates/brianRebirth1.json.
 * * brianBirth2 — the start of the second birth (an elf, Foundation
 *   Productivity, improved human stats, a fixed `rebirthSpeciesSeed`), loaded
 *   from debugStates/brianBirth2.json.
 * * brianMidMonu2 — mid-way through the second monument (the Temple of the
 *   Grand Forge, 19%) in the second life, with fixed `rebirthSpeciesSeed` and
 *   `discoverySeed`, loaded from debugStates/brianMidMonu2.json.
 * * brianRb2Monu2 — the second monument (the Temple of the Grand Forge) finished
 *   in the second life, with fixed `rebirthSpeciesSeed` and `discoverySeed`,
 *   loaded from debugStates/brianRb2Monu2.json.
 * * brian2VictorianDone — the second life with Medicine researched and the Temple of
 *   the Grand Forge finished, with fixed `rebirthSpeciesSeed` and `discoverySeed`,
 *   loaded from debugStates/brian2VictorianDone.json.
 * * brian2RbReady — the second life ready to rebirth again, loaded from
 *   debugStates/brian2RbReady.json.
 * * brian3Rebirth — the third life, loaded from debugStates/brian3Rebirth.json.
 * * brian3Monu2 — the third life's second monument, loaded from debugStates/brian3Monu2.json.
 * * brian3RbReady — the third life ready to rebirth again, loaded from
 *   debugStates/brian3RbReady.json.
 * * brian4Rebirth — the fourth life, loaded from debugStates/brian4Rebirth.json.
 * * brian4Monu2StartQuick — the fourth life as the second monument begins, loaded from
 *   debugStates/brian4Monu2StartQuick.json.
 * * brian4Monu3Steam — the fourth life in the third monument's steam stage, loaded from
 *   debugStates/brian4Monu3Steam.json.
 * * brian5Maybe — the start of the fifth life (nothing built yet), loaded from
 *   debugStates/brian5Maybe.json.
 * * brian5Mid — the fifth life, well into the loop, loaded from
 *   debugStates/brian5Mid.json.
 * * brian5RbReady — the fifth life ready to rebirth again, loaded from
 *   debugStates/brian5RbReady.json.
 * * brian6Rebirth — the sixth life, loaded from debugStates/brian6Rebirth.json.
 * * brian6Hour1_5 — the core starting point for the near-infusion/space race, loaded from debugStates/brian6Hour1_5.json.
 * * brian6ForSpace — the true base for the space work, with the monuments done, loaded from debugStates/brian6ForSpace.json.
 * * brian8Start2 — the start of the second stretch of the eighth life, loaded from debugStates/brian8Start2.json.
 */
export function buildDebugState(preset: DebugPreset): WorldState {
  switch (preset) {
    case 'freshGame':
      return createInitialState();
    case 'brianIron':
      return loadDebugStatePayload(brianIronPayload as unknown as SavePayload);
    case 'brianNearMonu1':
      return loadDebugStatePayload(brianNearMonu1Payload as unknown as SavePayload);
    case 'brianMonuDone1':
      return loadDebugStatePayload(brianMonuDone1Payload as unknown as SavePayload);
    case 'brianRebirth1':
      return loadDebugStatePayload(brianRebirth1Payload as unknown as SavePayload);
    case 'brianBirth2':
      return loadDebugStatePayload(brianBirth2Payload as unknown as SavePayload);
    case 'brianMidMonu2':
      return loadDebugStatePayload(brianMidMonu2Payload as unknown as SavePayload);
    case 'brianRb2Monu2':
      return loadDebugStatePayload(brianRb2Monu2Payload as unknown as SavePayload);
    case 'brian2VictorianDone':
      return loadDebugStatePayload(brian2VictorianDonePayload as unknown as SavePayload);
    case 'brian2RbReady':
      return loadDebugStatePayload(brian2RbReadyPayload as unknown as SavePayload);
    case 'brian3Rebirth':
      return loadDebugStatePayload(brian3RebirthPayload as unknown as SavePayload);
    case 'brian3RbReady':
      return loadDebugStatePayload(brian3RbReadyPayload as unknown as SavePayload);
    case 'brian4Monu2StartQuick':
      return loadDebugStatePayload(brian4Monu2StartQuickPayload as unknown as SavePayload);
    case 'brian4Monu3Steam':
      return loadDebugStatePayload(brian4Monu3SteamPayload as unknown as SavePayload);
    case 'brian5Maybe':
      return loadDebugStatePayload(brian5MaybePayload as unknown as SavePayload);
    case 'brian5Mid':
      return loadDebugStatePayload(brian5LatePayload as unknown as SavePayload);
    case 'brian5RbReady':
      return loadDebugStatePayload(brian5RbReadyPayload as unknown as SavePayload);
    case 'brian6Rebirth':
      return loadDebugStatePayload(brian6RebirthPayload as unknown as SavePayload);
    case 'brian6Hour1_5':
      return loadDebugStatePayload(brian6Hour1_5Payload as unknown as SavePayload);
    case 'brian8Start2':
      return loadDebugStatePayload(brian8Start2Payload as unknown as SavePayload);
    case 'brian6ForSpace':
      return loadDebugStatePayload(brian6ForSpacePayload as unknown as SavePayload);
    case 'brian4InfSpike':
      return loadDebugStatePayload(brian4InfSpikePayload as unknown as SavePayload);
    case 'brian4Rebirth':
      return loadDebugStatePayload(brian4RebirthPayload as unknown as SavePayload);
    case 'brian3Monu2':
      return loadDebugStatePayload(brian3Monu2Payload as unknown as SavePayload);
  }
}

/**
 * Load a debug-state save payload through the real deserialize path.
 *
 * The payload is a faithful extract of a period save, so it may predate the
 * current game version and omit fields the catalog now requires. The
 * deserialize path already backfills most of those (story log, rebirth pool,
 * species roster) from `createInitialState`; resources are the one gap,
 * because `deserializePayload` replaces the whole resource record with the
 * saved one. Missing resource keys (e.g. discourse, manuscript from a save
 * written before they existed) are filled to zero here, which is the
 * straightforward polyfill — the village simply had none of a resource that
 * did not exist yet.
 *
 * Exposed for the vitest that asserts every debug state loads to a
 * WorldState the schema accepts.
 */
export function loadDebugStatePayload(payload: SavePayload): WorldState {
  const filled: SavePayload = {
    ...payload,
    resources: fillResource(payload.resources),
  };

  const state = deserializePayload(filled);

  // deserializePayload rebuilds population from the species roster, which is
  // the authoritative count; the filled resources are already complete.
  return state;
}
