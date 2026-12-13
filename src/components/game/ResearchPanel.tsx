import { createSignal, For, Show } from 'solid-js';
import { createRoot } from 'solid-js';
import type { Component } from 'solid-js';
import type { Resource } from '../../types/worldState.js';
import { TECH_PERIODS, type PeriodId, type TechnologyEntry } from '../../data/technologies.js';
import { getGameState } from '../../hooks/useGameState.js';
import AetherParticles from './AetherParticles.js';
import Tooltip from '../ui/Tooltip.js';
import { timeToIncome, timeToAvailable, formatTime } from '../../utils/formatTimeToAfford.js';
import { RESOURCES, type ResourceEnum } from '../../data/resources.js';
import { DEBUG } from '../../utils/debug.js';

const SHOW_COMPLETED_KEY = 'build-grow:research-show-completed';

/**
 * A persisted signal shared across component mounts.
 */
const [showCompleted, setShowCompleted] = createRoot(() => {
  const initial = localStorage.getItem(SHOW_COMPLETED_KEY) === 'true';
  const [signal, set] = createSignal(initial);

  const persist = (v: boolean) => {
    localStorage.setItem(SHOW_COMPLETED_KEY, String(v));
    set(v);
  };

  return [signal, persist] as const;
});

/**
 * Debug-only toggle (session, not persisted): force every technology to
 * render regardless of its prerequisite or visibility rules. Lets a
 * developer eyeball the full catalog without playing through the tree.
 * Tree-shaken out of production builds via the DEBUG gate.
 */
const [showAllDebug, setShowAllDebug] = createSignal(false);

const ResearchPanel: Component = () => {
  const gameState = getGameState();

  const techCatalog = () => gameState.getTechnologyCatalog();

  const researched = (techId: string): boolean =>
    gameState.isTechnologyResearched(techId);

  const canResearchTech = (techId: string): boolean =>
    gameState.canResearch(techId);

  const canAffordTech = (techId: string): boolean =>
    gameState.canAffordResearch(techId);

  const doResearchTech = (techId: string): void => {
    gameState.doResearch(techId);
  };

  const visibleTechs = () => {
    const catalog = techCatalog();
    const show = showCompleted();
    const showAll = showAllDebug();

    return catalog.filter((t) => {
      if (researched(t.id)) {return show || showAll;}
      // Debug override: ignore every visibility/prereq rule and force the
      // full catalog to render.
      if (showAll) {return true;}
      // Hide techs whose prerequisites have not all been researched.
      for (const prereq of t.prereqs ?? []) {
        if (!researched(prereq)) {
          return false;
        }
      }
      // Hide techs the avatar's skills rule out (a failed line of research).
      if ((t.hiddenBySkills ?? []).some((skill) => gameState.hasSkill(skill))) {
        return false;
      }
      // Hide techs the avatar lacks the skill for, unless the tech wants to
      // be shown as blocked by something still to discover.
      for (const skill of t.requiresSkills ?? []) {
        if (!gameState.hasSkill(skill)) {
          return t.skillLockedNote !== undefined;
        }
      }

      return true;
    });
  };

  /**
   * The visible techs bucketed by period, in period order, skipping
   * periods with nothing to show. A period keeps its place in the era
   * sequence even when its earlier techs are done and hidden.
   */
  const techsByPeriod = () => {
    const buckets = new Map<PeriodId, TechnologyEntry[]>();

    for (const tech of visibleTechs()) {
      const bucket = buckets.get(tech.period) ?? [];
      bucket.push(tech);
      buckets.set(tech.period, bucket);
    }

    return Object.entries(TECH_PERIODS)
      .filter(([id]) => buckets.has(id as PeriodId))
      .map(([id, period]) => ({
        id: id as PeriodId,
        name: period.name,
        techs: buckets.get(id as PeriodId)!,
      }));
  };

  return (
    <div class="research-panel">
      <div class="research-toolbar">
        <label class="research-toggle">
          <input
            type="checkbox"
            checked={showCompleted()}
            onChange={(e) => setShowCompleted(e.currentTarget.checked)}
          />
          Show completed
        </label>
        <Show when={DEBUG}>
          <label class="research-toggle">
            <input
              type="checkbox"
              checked={showAllDebug()}
              onChange={(e) => setShowAllDebug(e.currentTarget.checked)}
            />
            (debug) show all
          </label>
        </Show>
      </div>
      <For each={techsByPeriod()} keyed={(p) => p.id}>
        {(period) => (
          <div class="research-period">
            <div class="research-period-header">{period().name}</div>
            <div class="research-period-techs">
              <For each={period().techs} keyed={(t) => t.id}>
                {(tech) => {
                  const isResearched = () => researched(tech().id);
                  const prereqsMet = () => canResearchTech(tech().id);
                  // Shown, but blocked by a skill the avatar has yet to earn.
                  const skillBlocked = () => tech().skillLockedNote !== undefined
                    && (tech().requiresSkills ?? []).some((skill) => !gameState.hasSkill(skill));
                  const affordable = () => canAffordTech(tech().id);

                  const cost = (): Partial<Resource> => ({
                    research: tech().researchCost,
                    ...tech().materialCost,
                  });

                  const materialCosts = () => Object.entries(tech().materialCost ?? {})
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
                          <div class="tooltip-description">{tech().description}</div>
                          <Show when={skillBlocked()}>
                            <div class="tooltip-requirement">{tech().skillLockedNote}</div>
                          </Show>
                          <div class="tooltip-divider" />
                          <div class="tooltip-costs">
                            <Show when={tech().researchCost > 0}>
                              <span class="cost">{tech().researchCost} research</span>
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
                        onClick={() => doResearchTech(tech().id)}
                      >
                        <Show when={tech().aetherTech && !isResearched()}>
                          <span class="aether-corner">
                            <AetherParticles direction="in" radius={11} />
                          </span>
                        </Show>
                        <span class="research-name">{tech().name}</span>
                        <Show when={isResearched()}>
                          <span class="research-status">✓</span>
                        </Show>
                        <Show when={skillBlocked()}>
                          <span class="research-status">?</span>
                        </Show>
                      </button>
                    </Tooltip>
                  );
                }}
              </For>
            </div>
          </div>
        )}
      </For>
      <Show when={!showCompleted() && visibleTechs().length === 0}>
        <div class="research-empty">All technologies researched</div>
      </Show>
    </div>
  );
};

export default ResearchPanel;
