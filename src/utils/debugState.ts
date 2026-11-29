import type { WorldState } from '../types/worldState.js';
import { createInitialState } from '../types/worldState.js';
import { TECHNOLOGIES } from '../data/technologies.js';
import { BUILDING_TYPES } from '../data/buildings.js';

/**
 * Named debug presets selectable via `?debugState=<name>`.
 */
export const DEBUG_PRESETS = ['civilizedBronzeLevel'] as const;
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

/**
 * Build a WorldState for a debug preset.
 *
 * The engine owns the state, so we start from a fresh world and mutate
 * it before handing it to the constructor.
 */
export function buildDebugState(preset: DebugPreset): WorldState {
  const state = createInitialState();

  switch (preset) {
    case 'civilizedBronzeLevel':
      return applyCivilizedBronzeLevel(state);
  }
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
    if (type.requiresTechs && type.requiresTechs.some((t) => !state.researchedTechnologies.includes(t))) {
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
      wood: 0, stone: 0, food: 0, gold: 0, research: 0,
      clay: 0, copper: 0, tin: 0, bronze: 0, paper: 0,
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

  // Unlock all jobs
  state.unlockedJobs = Object.keys(state.jobs);

  // Start paused — the URL param signals intent; useGameLoop will honour it
  // (the caller sets isPaused(true) based on this same param)
  state.gameTime = 0;

  return state;
}
