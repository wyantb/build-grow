/**
 * The rocket rules that read the world and change nothing: which stages are
 * unlocked and done, a step's bill and what the rocket is doing right now. The
 * engine owns the writes. See `game_design/rocket.md`.
 */
import { MONUMENT_STEPS } from '../data/monuments.js';
import { RESOURCES } from '../data/resources.js';
import type { CappedResource, ResourceEnum } from '../data/resources.js';
import { getRocketStage, ROCKET } from '../data/rocket.js';
import type { WorldState } from '../types/worldState.js';
import { getMaxStorageState, isTechnologyResearchedState } from './engineLogic.js';

/** Whether the rocket's techs are researched, so the project shows in the City Center. */
export function isRocketAvailableState(state: WorldState): boolean {
  return ROCKET.requiresTechs.every((techId) => isTechnologyResearchedState(state, techId));
}

/** Whole-percent progress on a stage (0 to `MONUMENT_STEPS`). */
export function getRocketStageProgressState(state: WorldState, stageId: string): number {
  return state.rocket.stages[stageId]?.progress ?? 0;
}

/** Whether the project's one switch is on. */
export function isRocketBuildingState(state: WorldState): boolean {
  return state.rocket.building;
}

/** Whether a stage is finished. */
export function isRocketStageDoneState(state: WorldState, stageId: string): boolean {
  return getRocketStageProgressState(state, stageId) >= MONUMENT_STEPS;
}

/** Whether every stage is finished. */
export function isRocketBuiltState(state: WorldState): boolean {
  return ROCKET.stages.every((stage) => isRocketStageDoneState(state, stage.id));
}

/** Whether a stage can be worked on: the rocket is available and every earlier stage is finished. */
export function isRocketStageUnlockedState(state: WorldState, stageId: string): boolean {
  if (!isRocketAvailableState(state)) {return false;}

  const index = ROCKET.stages.findIndex((stage) => stage.id === stageId);
  if (index < 0) {return false;}

  return ROCKET.stages.slice(0, index).every((stage) => isRocketStageDoneState(state, stage.id));
}

/** The bill of one 1% step of a stage. */
export function getRocketStepCostState(stageId: string): Partial<Record<ResourceEnum, number>> {
  const cost: Partial<Record<ResourceEnum, number>> = {};

  for (const [key, amount] of Object.entries(getRocketStage(stageId)?.cost ?? {})) {
    cost[key as ResourceEnum] = amount / MONUMENT_STEPS;
  }

  return cost;
}

/** Whether the stock covers one step of a stage. Resources outside the bill are never checked. */
export function canAffordRocketStepState(state: WorldState, stageId: string): boolean {
  for (const [key, amount] of Object.entries(getRocketStepCostState(stageId))) {
    if ((state.resources[key as ResourceEnum] ?? 0) < amount) {return false;}
  }

  return true;
}

/** Whether storage can hold one step of every capped resource in a stage's bill; a stage can only be toggled on when it can. */
export function hasStorageForRocketStepState(state: WorldState, stageId: string): boolean {
  for (const [key, amount] of Object.entries(getRocketStepCostState(stageId))) {
    if (!RESOURCES[key as ResourceEnum]?.capped) {continue;}
    if (getMaxStorageState(state, key as CappedResource) < amount) {return false;}
  }

  return true;
}

/** The stage being worked on: the first unfinished one, or null when every stage is finished. */
export function getRocketActiveStageId(state: WorldState): string | null {
  return ROCKET.stages.find((stage) => !isRocketStageDoneState(state, stage.id))?.id ?? null;
}

/**
 * What a stage is doing right now. Only the active stage works; every later
 * stage is `locked`. With the switch on the active stage is `storage` (one step
 * does not fit a capped resource's storage), `waiting` (the stock does not cover
 * a step) or `building`.
 */
export type RocketStageStatus = 'locked' | 'done' | 'paused' | 'storage' | 'waiting' | 'building';

export function getRocketStageStatusState(state: WorldState, stageId: string): RocketStageStatus {
  if (isRocketStageDoneState(state, stageId)) {return 'done';}
  if (!isRocketStageUnlockedState(state, stageId) || getRocketActiveStageId(state) !== stageId) {return 'locked';}
  if (!state.rocket.building) {return 'paused';}
  if (!hasStorageForRocketStepState(state, stageId)) {return 'storage';}

  return canAffordRocketStepState(state, stageId) ? 'building' : 'waiting';
}

/** Whether the rocket can launch now: available, every stage finished, not launched, and the launch bill held. */
export function canLaunchRocketState(state: WorldState): boolean {
  if (!isRocketAvailableState(state) || state.rocket.launched || !isRocketBuiltState(state)) {return false;}

  return Object.entries(ROCKET.launchCost).every(([key, amount]) => (state.resources[key as ResourceEnum] ?? 0) >= amount);
}

/**
 * The stage the player is on, counting the launch as the last: 1 to the number
 * of build stages while building, one more once every stage is finished.
 */
export function getRocketStageNumberState(state: WorldState): number {
  return ROCKET.stages.filter((stage) => isRocketStageDoneState(state, stage.id)).length + 1;
}
