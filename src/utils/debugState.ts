import type { WorldState } from '../types/worldState.js';
import { createInitialState } from '../types/worldState.js';
import { TECHNOLOGIES } from '../data/technologies.js';
import { BUILDING_TYPES } from '../data/buildings.js';
import { EMPTY_RESOURCE_BASE, fillResource } from '../data/resources.js';
import { meetsTechReqs } from '../systems/engineLogic.js';
import { clearLocalSave, deserializePayload } from '../systems/saveSystem.js';
import type { SavePayload } from '../types/saveFile.js';
import { DEBUG } from './debug.js';
import brianIronPayload from './debugStates/brianIron.json';
import brianNearMonu1Payload from './debugStates/brianNearMonu1.json';
import brianMonuDone1Payload from './debugStates/brianMonuDone1.json';
import brianRebirth1Payload from './debugStates/brianRebirth1.json';
import brianBirth2Payload from './debugStates/brianBirth2.json';

/**
 * Named debug presets selectable via `?debugState=<name>`.
 *
 * `grantAll` builds a late-game start programmatically. The rest are named
 * after a debug-state JSON in `src/utils/debugStates/` — a save payload
 * extracted from a real period save (see
 * `scripts/extract-debug-state.mjs`), loaded through the real deserialize
 * path so the catalog merge, species rebuild, and story-log defaults all
 * apply.
 */
export const DEBUG_PRESETS = ['grantAll', 'brianIron', 'brianNearMonu1', 'brianMonuDone1', 'brianRebirth1', 'brianBirth2'] as const;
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
 * * grantAll — a late-game start built programmatically.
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
 */
export function buildDebugState(preset: DebugPreset): WorldState {
  switch (preset) {
    case 'grantAll':
      return applyCivilizedBronzeLevel(createInitialState());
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

/**
 * A late-game starting point:
 * - All current technologies researched
 * - 30 unemployed workers (enough to staff everything)
 * - Resources filled to city center cap
 * - A couple of every building, plus 10 sheds and 5 grain silos
 * - Game starts paused
 */
function applyCivilizedBronzeLevel(state: WorldState): WorldState {
  // Research every technology
  state.researchedTechnologies = Object.keys(TECHNOLOGIES);

  // Fill resources to city-center caps
  for (const [key, cap] of Object.entries(state.cityCenter.storage)) {
    state.resources[key as keyof typeof state.resources] = cap;
  }

  // Grant abundant gold beyond any cost
  state.resources.gold = 10000;

  // Generous starting population — most unemployed
  state.population = 35;

  // Put 30 in unemployed, 5 remain wherever the default job puts them
  const unemployedJob = state.jobs['unemployed'];
  if (unemployedJob) {
    unemployedJob.workers = 30;
    // Assign all to the starting species
    for (const speciesId of Object.keys(state.species)) {
      unemployedJob.species![speciesId] = 30;
    }
  }

  // Build a couple of every unlocked building
  const buildingsToBuild: Record<string, number> = {};

  for (const type of BUILDING_TYPES) {
    if (!meetsTechReqs(type.requiresTechs, state.researchedTechnologies)) {
      continue; // skip tech-gated buildings whose tech we didn't set
    }

    let count = 2;

    if (type.id === 'shed') {
      count = 10;
    } else if (type.id === 'grain_silo') {
      count = 5;
    }

    buildingsToBuild[type.id] = count;

    // Deduct the cost from resources
    const cost = type.cost;
    for (const [resource, amount] of Object.entries(cost)) {
      const current = state.resources[resource as keyof typeof state.resources] ?? 0;
      state.resources[resource as keyof typeof state.resources] = Math.max(0, (current as number) - amount);
    }
  }

  // Write building counts and instances
  for (const [id, count] of Object.entries(buildingsToBuild)) {
    const type = BUILDING_TYPES.find((b) => b.id === id);

    if (!type) {continue;}

    // Fill sparse cost into a full Resource
    const fullCost = {
      ...EMPTY_RESOURCE_BASE,
      ...type.cost,
    };

    for (let i = 0; i < count; i++) {
      const instanceKey = `${id}-${i + 1}`;
      state.buildings[instanceKey] = {
        id,
        name: type.name,
        description: type.description,
        cost: fullCost,
      };
    }

    state.buildingCounts[id] = count;
  }

  // Unlock all buildings whose techs are researched
  state.unlockedBuildings = BUILDING_TYPES.map((b) => b.id);

  // Start paused — the URL param signals intent; useGameLoop will honour it
  // (the caller sets isPaused(true) based on this same param)
  state.gameTime = 0;

  return state;
}
