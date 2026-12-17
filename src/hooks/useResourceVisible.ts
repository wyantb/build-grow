import { RESOURCES } from '../data/resources.js';
import type { ResourceEnum, ResourceEntry } from '../data/resources.js';
import { getResourcePanelOrder } from './useResourceTab.js';
import type { ResourceTabTarget } from './useResourceTab.js';
import { getGameState } from './useGameState.js';

/** Whether the resource's tech and skill gates are all met, so its panel row shows. */
export const isResourceVisible = (key: ResourceEnum): boolean => {
  const gameState = getGameState();
  const { unlocksTech, requiresSkills, revealedBySkills, hidden } = RESOURCES[key] as ResourceEntry;
  if (hidden) { return false; }
  const revealed = (): boolean => {
    if (!unlocksTech && !revealedBySkills) { return true; }
    if (unlocksTech && gameState.isTechnologyResearched(unlocksTech)) { return true; }

    return (revealedBySkills ?? []).some((skill) => gameState.hasSkill(skill));
  };

  return revealed()
    && gameState.isResourceRevealedByVillage(key)
    && (requiresSkills ?? []).every((skill) => gameState.hasSkill(skill));
};

/** The resource tab targets the panel shows right now, top to bottom. */
export const getVisibleResourcePanelOrder = (): ResourceTabTarget[] =>
  getResourcePanelOrder(isResourceVisible, getGameState().hasSkill('faith_instinct'));
