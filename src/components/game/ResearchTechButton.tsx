import { For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import type { Resource } from '../../types/worldState.js';
import type { TechnologyEntry } from '../../data/technologies.js';
import { getGameState } from '../../hooks/useGameState.js';
import AetherParticles from './AetherParticles.js';
import Tooltip from '../ui/Tooltip.js';
import { timeToIncome, timeToAvailable, formatTime } from '../../utils/formatTimeToAfford.js';
import { RESOURCES, type ResourceEnum } from '../../data/resources.js';

/**
 * Whether an unresearched technology is visible to the player: its
 * prerequisites are researched, no skill rules it out, and any skill it
 * requires is held (or it is shown as blocked by a skill still to discover).
 */
export const isUnresearchedTechVisible = (
  tech: TechnologyEntry,
  gameState: ReturnType<typeof getGameState>,
): boolean => {
  for (const prereq of tech.prereqs ?? []) {
    if (!gameState.isTechnologyResearched(prereq)) {
      return false;
    }
  }
  if ((tech.hiddenBySkills ?? []).some((skill) => gameState.hasSkill(skill))) {
    return false;
  }
  for (const skill of tech.requiresSkills ?? []) {
    if (!gameState.hasSkill(skill)) {
      return tech.skillLockedNote !== undefined;
    }
  }

  return true;
};

/**
 * One technology button with its tooltip, shared by the Research tab and the
 * research resource tab.
 */
const ResearchTechButton: Component<{ tech: TechnologyEntry }> = (props) => {
  const gameState = getGameState();

  const isResearched = () => gameState.isTechnologyResearched(props.tech.id);
  const prereqsMet = () => gameState.canResearch(props.tech.id);
  // Shown, but blocked by a skill the avatar has yet to earn.
  const skillBlocked = () => props.tech.skillLockedNote !== undefined
    && (props.tech.requiresSkills ?? []).some((skill) => !gameState.hasSkill(skill));
  const affordable = () => gameState.canAffordResearch(props.tech.id);

  const cost = (): Partial<Resource> => ({
    research: props.tech.researchCost,
    ...props.tech.materialCost,
  });

  const materialCosts = () => Object.entries(props.tech.materialCost ?? {})
    .filter(([, v]) => v && v > 0) as [ResourceEnum, number][];

  const incomeTime = () => {
    const rates = gameState.getResourceRates();
    const time = timeToIncome(cost(), rates);

    return time !== undefined ? formatTime(time) : null;
  };

  const availableTime = () => {
    if (affordable()) {return 'now';}
    const rates = gameState.getResourceRates();
    const resources = gameState.getResources();
    const time = timeToAvailable(cost(), rates, resources);

    return time !== undefined ? formatTime(time) : null;
  };

  return (
    <Tooltip
      content={
        <div class="tooltip-research">
          <div class="tooltip-description">{props.tech.description}</div>
          <Show when={skillBlocked()}>
            <div class="tooltip-requirement">{props.tech.skillLockedNote}</div>
          </Show>
          <div class="tooltip-divider" />
          <div class="tooltip-costs">
            <Show when={props.tech.researchCost > 0}>
              <span class="cost">{props.tech.researchCost} research</span>
            </Show>
            <For each={materialCosts()}>
              {([key, amount]) => (
                <span class="cost">{amount} {RESOURCES[key].name}</span>
              )}
            </For>
          </div>
          <Show when={!isResearched() && !skillBlocked() && incomeTime()}>
            <div class="tooltip-divider" />
            <div class="tooltip-time">To buy at current income: {incomeTime()}</div>
            <div class="tooltip-available">Available in: {availableTime()}</div>
          </Show>
        </div>
      }
      placement="top"
      >
      <button
        class={`research-btn ${isResearched() ? 'research-btn-done' : skillBlocked() ? 'research-btn-undiscovered' : !affordable() ? 'research-btn-unaffordable' : ''}`}
        disabled={isResearched() || !prereqsMet() || !affordable()}
        onClick={() => gameState.doResearch(props.tech.id)}
      >
        <Show when={props.tech.aetherTech && !isResearched()}>
          <span class="aether-corner">
            <AetherParticles direction="in" radius={11} />
          </span>
        </Show>
        <span class="research-name">{props.tech.name}</span>
        <Show when={isResearched()}>
          <span class="research-status">✓</span>
        </Show>
        <Show when={skillBlocked()}>
          <span class="research-status">?</span>
        </Show>
      </button>
    </Tooltip>
  );
};

export default ResearchTechButton;
