import { For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import type { Resource } from '../../types/worldState.js';
import type { TechnologyEntry } from '../../data/technologies.js';
import { getGameState } from '../../hooks/useGameState.js';
import AetherParticles from './AetherParticles.js';
import SteamParticles from './SteamParticles.js';
import DivineParticles from './DivineParticles.js';
import Tooltip from '../ui/Tooltip.js';
import { timeToIncome, timeToAvailable, formatTime } from '../../utils/formatTimeToAfford.js';
import { RESOURCES, type ResourceEnum } from '../../data/resources.js';
import { formatNumber } from '../../utils/formatNumber.js';
import { WarningIcon } from '../ui/icons.js';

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
  if ((tech.requiresEquipment ?? []).some((id) => !gameState.hasEquipment(id))) {
    return false;
  }

  return true;
};

/**
 * One technology button with its tooltip, shared by the Research tab and the
 * research resource tab.
 */
const ResearchTechButton: Component<{ tech: TechnologyEntry }> = (props) => {
  const gameState = getGameState();

  // An infinite tech is never finished: it stays buyable at its next level.
  const isResearched = () => gameState.isTechnologyResearched(props.tech.id) && !props.tech.infinite;
  const level = () => gameState.getTechLevel(props.tech.id);
  const researchCost = () => gameState.getTechResearchCost(props.tech.id);
  const prereqsMet = () => gameState.canResearch(props.tech.id);
  // Shown, but blocked by a skill the avatar has yet to earn.
  const skillBlocked = () => props.tech.skillLockedNote !== undefined
    && (props.tech.requiresSkills ?? []).some((skill) => !gameState.hasSkill(skill));
  const affordable = () => gameState.canAffordResearch(props.tech.id);
  // Instinctive Memory: a tech that cannot be bought right now goes on the
  // research queue instead, along with its missing prerequisites.
  const buyableNow = () => prereqsMet() && affordable();
  // Prerequisites still unresearched, named for the tooltip.
  const missingPrereqs = () => (props.tech.prereqs ?? [])
    .filter((id) => !gameState.isTechnologyResearched(id))
    .map((id) => gameState.getTechnologyCatalog().find((t) => t.id === id)?.name ?? id);
  const queuePosition = () => gameState.getResearchQueuePosition(props.tech.id);
  const queueable = () => !isResearched() && !skillBlocked() && (queuePosition() > 0 || gameState.canQueueTechnology(props.tech.id));

  // Front-first queue only: the warning for this tech when storage cannot hold its cost.
  const queueWarning = () => gameState.getResearchQueueWarnings().find((w) => w.techId === props.tech.id);

  const onClick = () => {
    if (buyableNow()) {
      gameState.doResearch(props.tech.id);
    } else if (queuePosition() > 0) {
      gameState.dequeueTechnology(props.tech.id);
    } else {
      gameState.queueTechnology(props.tech.id);
    }
  };

  const cost = (): Partial<Resource> => ({
    research: researchCost(),
    ...gameState.getTechMaterialCost(props.tech.id),
  });

  // An infinite tech's costs grow without bound, so they read in scientific notation when large.
  const formatCost = (amount: number): string => (props.tech.infinite ? formatNumber(amount) : String(amount));

  const materialCosts = () => Object.entries(gameState.getTechMaterialCost(props.tech.id))
    .filter(([, v]) => v && v > 0) as [ResourceEnum, number][];

  // The research cost exceeds the research cap, so the stock can never reach
  // it until the cap rises. Separate from affordability, which only checks
  // what is on hand.
  const storageBlocked = () => {
    if (isResearched() || skillBlocked()) { return false; }

    return researchCost() > gameState.getMaxStorage('research');
  };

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
          <Show when={props.tech.infinite}>
            {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
            <div class="tooltip-description">
              Level {level()}. Can be bought again; each level costs {props.tech.scaleFactor}x the last. Later levels are not remembered or queued.
            </div>
          </Show>
          <div class="tooltip-divider" />
          <div class="tooltip-costs">
            <Show when={researchCost() > 0}>
              <span class="cost">{formatCost(researchCost())} research</span>
            </Show>
            <For each={materialCosts()}>
              {([key, amount]) => (
                <span class="cost">{formatCost(amount)} {RESOURCES[key].name}</span>
              )}
            </For>
          </div>
          <Show when={!isResearched() && !skillBlocked() && missingPrereqs().length > 0}>
            <div class="tooltip-divider" />
            <div class="tooltip-requirement">Needs {missingPrereqs().join(', ')}</div>
          </Show>
          <Show when={queueable() && !buyableNow()}>
            <div class="tooltip-divider" />
            <div class="tooltip-requirement">
              {queuePosition() > 0 ? `Queued (${queuePosition()}). Click to remove it from the queue.` : 'Click to queue it and its missing prerequisites.'}
            </div>
          </Show>
          <Show when={queueWarning()}>
            {(warning) => (
              <>
                <div class="tooltip-divider" />
                <div class="tooltip-requirement">
                  Insufficient resource cap to research this yet ({warning().resources.map((key) => RESOURCES[key].name).join(', ')})
                </div>
              </>
            )}
          </Show>
          <Show when={!isResearched() && !skillBlocked() && incomeTime()}>
            <div class="tooltip-divider" />
            <div class="tooltip-time">To buy at current income: {incomeTime()}</div>
            <div class="tooltip-available">Available in: {availableTime()}</div>
          </Show>
          <Show when={storageBlocked()}>
            {/* TODO BRIAN: Claude-written copy (matches the building tooltip). */}
            <div class="tooltip-requirement">Insufficient research cap</div>
          </Show>
        </div>
      }
      placement="top"
    >
      <button
        class={`research-btn ${isResearched() ? 'research-btn-done' : skillBlocked() ? 'research-btn-undiscovered' : !buyableNow() ? 'research-btn-unaffordable' : ''}${queuePosition() > 0 ? ' research-btn-queued' : ''}${storageBlocked() ? ' research-btn-over-cap' : ''}`}
        disabled={isResearched() || (!buyableNow() && !queueable())}
        onClick={onClick}
      >
        <Show when={queueWarning()}>
          <span class="research-queue-warning"><WarningIcon size={12} /></span>
        </Show>
        <Show when={queuePosition() > 0}>
          <span class="research-queue-badge">{queuePosition()}</span>
        </Show>
        <Show when={props.tech.aetherTech && !isResearched()}>
          <span class="aether-corner">
            <AetherParticles direction="in" radius={11} />
          </span>
        </Show>
        <Show when={props.tech.steamtech && !isResearched()}>
          <span class="steam-corner">
            <SteamParticles radius={14} count={12} />
          </span>
        </Show>
        <Show when={props.tech.divinetech && !isResearched()}>
          <span class="divine-corner">
            <DivineParticles radius={16} />
          </span>
        </Show>
        <span class="research-name">{props.tech.name}</span>
        <Show when={props.tech.infinite && level() > 0}>
          <span class="building-count" aria-label={`Level ${level()}`}>{level()}</span>
        </Show>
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
