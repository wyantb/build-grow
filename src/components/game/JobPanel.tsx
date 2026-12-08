import { For, createMemo, Show, untrack } from 'solid-js';
import type { Component } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { createDragContext, createDraggable, createDroppable } from '@solid-primitives/drag-drop';
import { getGameState } from '../../hooks/useGameState.js';
import { getAvailableJobIds, JOB_STATS, getJobCategoryPills, jobProducesResource, jobUsesResource, JOBS } from '../../data/jobs.js';
import type { JobCategoryPill } from '../../data/jobs.js';
import { RESOURCES, RESOURCE_DISPLAY_ORDER } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import { getFocusedResource } from '../../hooks/useResourceFocus.js';
import {
  getJobResourceFilter,
  setJobFilter,
  isJobFilterableResource,
} from '../../hooks/useJobResourceFilter.js';
import { SPECIES } from '../../data/species.js';
import type { JobStats } from '../../systems/stats.js';
import { getWeightedStatFactor, getAverageStats, PRIMARY_WEIGHT, SECONDARY_WEIGHT } from '../../systems/stats.js';
import { NEUTRAL_STAT, STAT_LABELS } from '../../data/species.js';
import type { StatName } from '../../data/species.js';
import type GameEngine from '../../systems/gameEngine.js';
import { TICKS_PER_SECOND } from '../../systems/ticks.js';
import Tooltip from '../ui/Tooltip.js';
import { DragHandleIcon } from '../ui/icons.js';

/** The label shown inside a category pill. */
const PILL_LABELS: Record<JobCategoryPill['category'], string> = {
  raw: 'Raw',
  manufactured: 'Mfg',
  scientific: 'Sci',
  boost: 'Boost',
};

/**
 * The tooltip text for a category pill, explaining what the pill means and,
 * for manufactured, the tier.
 */
const pillTooltip = (pill: JobCategoryPill): string => {
  switch (pill.category) {
    case 'raw':
      return 'Produces raw materials';
    case 'manufactured':
      return `Produces manufactured goods (tier ${pill.tier ?? 1})`;
    case 'scientific':
      return 'Produces research or knowledge';
    case 'boost':
      return 'Boosts other jobs (no direct output)';
    default:
      return '';
  }
};

/** The CSS class for a pill, encoding its category and (for mfg) its tier. */
const pillClass = (pill: JobCategoryPill): string => {
  if (pill.category === 'manufactured') {
    return `pill pill-manufactured pill-tier-${pill.tier ?? 1}`;
  }

  return `pill pill-${pill.category}`;
};

/** The display text for a pill, with the tier shown for manufactured. */
const pillText = (pill: JobCategoryPill): string => {
  if (pill.category === 'manufactured') {
    return `${PILL_LABELS.manufactured} (${pill.tier ?? 1})`;
  }

  return PILL_LABELS[pill.category];
};

/** Render the category pills for a job, one per produced-resource category. */
const renderCategoryPills = (jobId: string): JSX.Element => {
  const pills = getJobCategoryPills(jobId);

  return (
    <div class="job-row-pills">
      <For each={pills}>
        {(pill) => (
          <Tooltip content={pillTooltip(pill)} placement="top">
            <span class={pillClass(pill)}>{pillText(pill)}</span>
          </Tooltip>
        )}
      </For>
    </div>
  );
};

/**
 * Jobs whose headline output is not the first entry of their production
 * table. The astronomer is a map-maker; its research is a side effect.
 */
const HEADLINE_RESOURCE: Record<string, string> = { astronomer: 'geo_knowledge' };

/**
 * Build the tooltip content for a job row.
 *
 * Shows the job description, the average stats of its workers (with a
 * species breakdown), and the net productivity calculation. Every stat
 * gets a line of its own, and the section breaks are rules rather than
 * text, so the tooltip reads the same however narrow the screen is.
 */
const getJobTooltip = (
  jobId: string,
  species: Record<string, number>,
  state: ReturnType<typeof getGameState>['state'],
  engine: GameEngine,
): JSX.Element => {
  const job = state.jobs[jobId];

  if (!job) {
    return '';
  }

  const jobStats: JobStats | undefined = JOB_STATS[jobId] || undefined;
  const hasWorkers = Object.values(species).some((c) => c > 0);

  // Smiths (brazier_tender, blacksmith) and the dramaturge are `byTech`
  // granters: they lift other jobs' productivity rather than producing
  // goods, so the stats/net-productivity tooltip does not fit. Show the
  // boosts they are currently granting to the jobs they improve instead. A
  // granter that also produces goods (the research assistant) keeps the
  // production tooltip and lists its boosts under it.
  const producesGoods = Object.keys(JOBS[jobId]?.production ?? {})
    .some((key) => RESOURCES[key as keyof typeof RESOURCES]?.category !== 'influence');
  const isByTechGranter = Boolean(JOBS[jobId]?.boosts?.byTech) && !producesGoods;
  if (isByTechGranter) {
    const breakdown = engine.getGranterBreakdown(jobId);

    // The consumed resource, for the "forge is cold" message.
    const consumedName = Object.keys(JOBS[jobId]?.consumption ?? {})
      .map((key) => RESOURCES[key as keyof typeof RESOURCES]?.name ?? key)
      .join(', ');

    if (!breakdown || breakdown.activeWorkers <= 0) {
      return (
        <div class="tooltip-job">
          <div class="tooltip-description">{job.description}</div>
          <div class="tooltip-divider" />
          <div class="tooltip-stat">No workers assigned.</div>
          <div class="tooltip-stat">Grants tool boosts when staffed.</div>
        </div>
      );
    }

    if (breakdown.starved) {
      return (
        <div class="tooltip-job">
          <div class="tooltip-description">{job.description}</div>
          <div class="tooltip-divider" />
          <div class="tooltip-stat">
            {breakdown.activeWorkers} worker{breakdown.activeWorkers > 1 ? 's' : ''} assigned.
          </div>
          <div class="tooltip-stat">
            {`Cold — cannot afford ${consumedName}. No boosts granted.`}
          </div>
        </div>
      );
    }

    return (
      <div class="tooltip-job">
        <div class="tooltip-description">{job.description}</div>
        <div class="tooltip-divider" />
        <div class="tooltip-stat">
          {breakdown.activeWorkers} worker{breakdown.activeWorkers > 1 ? 's' : ''} assigned.
        </div>
        <div class="tooltip-divider" />
        <div class="tooltip-stat">Boosts granted:</div>
        <For each={breakdown.entries}>
          {(entry) => (
            <div class="tooltip-stat">
              {`${entry.jobName}: ×${(1 + entry.boost).toFixed(2)} (${entry.techName})`}
            </div>
          )}
        </For>
        {breakdown.entries.length === 0 && (
          <div class="tooltip-stat">None yet — research tool techs.</div>
        )}
      </div>
    );
  }

  if (!jobStats && jobId !== 'chief' && !hasWorkers) {
    return <div class="tooltip-description">{job.description}</div>;
  }

  const avg = getAverageStats(species, (speciesId) =>
    state.species[speciesId]?.stats ?? {
      strength: NEUTRAL_STAT,
      dexterity: NEUTRAL_STAT,
      constitution: NEUTRAL_STAT,
      intelligence: NEUTRAL_STAT,
      wisdom: NEUTRAL_STAT,
      charisma: NEUTRAL_STAT,
      manaSensitivity: NEUTRAL_STAT,
    },
  );

  const parts = Object.entries(species)
    .filter(([, c]) => c > 0)
    .map(([id, c]) => {
      const name = state.species[id]?.name ?? id;

      return `${c} ${name}`;
    })
    .join(' + ');

  const statLine = (statName: StatName): string => {
    const label = STAT_LABELS[statName] ?? statName;
    const value = Math.round(avg[statName]);

    return `Avg ${label}: ${value} (from ${parts})`;
  };

  const primaryFactor = jobStats?.primary
    ? getWeightedStatFactor(avg[jobStats.primary], PRIMARY_WEIGHT)
    : 1;
  const secondaryFactor = jobStats?.secondary
    ? getWeightedStatFactor(avg[jobStats.secondary], SECONDARY_WEIGHT)
    : 1;

  // Find the resource this job produces (first non-zero entry).
  // The first resource in the job's production table is the headline unless
  // the job names one (HEADLINE_RESOURCE); the others are side products,
  // shown as "Also" lines.
  const producedEntries = Object.entries(job.production).filter(([, rate]) => rate > 0);
  const headlineKey = HEADLINE_RESOURCE[jobId];
  const producedResource = producedEntries.find(([key]) => key === headlineKey)
    ?? producedEntries[0];
  const sideProduced = producedEntries.filter(([key]) => key !== producedResource?.[0]);

  // Resources this job consumes each tick, in catalog order, with their
  // display names. Consumption is a flat per-worker cost (not stat-scaled),
  // so the rate shown is the catalog value as-is.
  const consumedResources = RESOURCE_DISPLAY_ORDER
    .map((key) => ({ key, name: RESOURCES[key].name, rate: job.consumption[key] ?? 0 }))
    .filter((entry) => entry.rate > 0);

  // Explorers roll a per-tick cache-find chance that scales with the same
  // stat factor and tool boost as their geo-knowledge production. Show the
  // effective chance (per worker, per tick) and the per-second rate below a
  // divider, so the player can see what raises it. The gate must be open for
  // any find to happen, so the section says so when it is closed.
  const isExplorer = jobId === 'explorer';
  const cacheChancePerTick = isExplorer && hasWorkers
    ? engine.getCacheChancePerTick(jobId)
    : 0;
  const cacheChancePerSecond = cacheChancePerTick * 5;

  // Chief special case: shows stats and research bonus based on pop.
  if (jobId === 'chief' && hasWorkers) {
    const chiefFactor = getWeightedStatFactor(avg['wisdom'], PRIMARY_WEIGHT)
      * getWeightedStatFactor(avg['charisma'], SECONDARY_WEIGHT);

    // Compute natural research from the whole population.
    // baseResearch is on the catalog SPECIES array, not on state species.
    let naturalResearch = 0;
    for (const [speciesId, entry] of Object.entries(state.species)) {
      if (entry.count <= 0) {continue;}
      const catalog = SPECIES.find((s) => s.id === speciesId);
      if (catalog) {
        naturalResearch += catalog.baseResearch * entry.count;
      }
    }
    const bonus = naturalResearch * job.workers * chiefFactor;

    return (
      <div class="tooltip-job">
        <div class="tooltip-description">{job.description}</div>
        <div class="tooltip-divider" />
        <div class="tooltip-stat">{statLine('wisdom')}</div>
        <div class="tooltip-stat">{statLine('charisma')}</div>
        <div class="tooltip-divider" />
        <div class="tooltip-stat">Net research bonus:</div>
        <div class="tooltip-stat">
          {`${(naturalResearch * TICKS_PER_SECOND).toFixed(2)} natural/sec`}
        </div>
        <div class="tooltip-stat">
          {`× ${chiefFactor.toFixed(2)} (wisdom ${primaryFactor.toFixed(2)}, charisma ${secondaryFactor.toFixed(2)})`}
        </div>
        <div class="tooltip-stat">
          {`= +${(bonus * TICKS_PER_SECOND).toFixed(2)}/sec`}
        </div>
      </div>
    );
  }

  // World Influence production boost (Pillar D): a terminal multiplier on
  // raw + manufactured net rates, derived from prior births' influence
  // history. Only shown when it actually lifts output above the stat-only
  // result, so a fresh player with no rebirth history sees no extra line.
  const boosts = producedResource
    ? engine.getJobProductionBoosts(jobId, producedResource[0] as ResourceEnum)
    : { tool: 1, faith: 1, worldInfluence: 1 };
  const resourceBoost = engine.getJobResourceBoost(jobId);
  const granted = JOBS[jobId]?.boosts?.byTech ? engine.getGranterBreakdown(jobId) : null;
  const perSecond = (perTick: number): string => (perTick * TICKS_PER_SECOND).toFixed(2);
  const netPerWorker = producedResource
    ? producedResource[1] * primaryFactor * secondaryFactor
      * boosts.tool * boosts.faith * boosts.worldInfluence
    : 0;
  // Each side product gets one line with the same stat factors and the
  // engine's boosts for that resource.
  const sideLines = sideProduced.map(([key, rate]) => {
    const b = engine.getJobProductionBoosts(jobId, key as ResourceEnum);

    return {
      name: RESOURCES[key as ResourceEnum]?.name ?? key,
      perTick: rate * primaryFactor * secondaryFactor * b.tool * b.faith * b.worldInfluence,
    };
  });

  return (
    <div class="tooltip-job">
      <div class="tooltip-description">{job.description}</div>
      <div class="tooltip-divider" />
      {jobStats?.primary && (
        <div class="tooltip-stat">{statLine(jobStats.primary)}</div>
      )}
      {jobStats?.secondary && (
        <div class="tooltip-stat">{statLine(jobStats.secondary)}</div>
      )}
      <div class="tooltip-divider" />
      {resourceBoost && (
        <div class="tooltip-stat">
          {job.workers > 0 && resourceBoost.factor > 1
            ? `Boosts ${RESOURCES[resourceBoost.resource].name}: ×${resourceBoost.factor.toFixed(2)}`
            : `Boosts ${RESOURCES[resourceBoost.resource].name} when staffed.`}
        </div>
      )}
      {producedResource && (
        <>
          <div class="tooltip-stat">Net productivity (per worker):</div>
          <div class="tooltip-stat">
            {`${perSecond(producedResource[1])} ${RESOURCES[producedResource[0] as ResourceEnum]?.name ?? producedResource[0]}/sec`}
          </div>
          {jobStats?.primary && (
            <div class="tooltip-stat">
              {`× ${primaryFactor.toFixed(2)} (from ${STAT_LABELS[jobStats.primary]})`}
            </div>
          )}
          {jobStats?.secondary && (
            <div class="tooltip-stat">
              {`× ${secondaryFactor.toFixed(2)} (from ${STAT_LABELS[jobStats.secondary]})`}
            </div>
          )}
          {boosts.tool > 1 && (
            <div class="tooltip-stat">
              {`× ${boosts.tool.toFixed(2)} (smith tools)`}
            </div>
          )}
          {boosts.faith > 1 && (
            <div class="tooltip-stat">
              {`× ${boosts.faith.toFixed(2)} (faith buys)`}
            </div>
          )}
          {boosts.worldInfluence > 1 && (
            <div class="tooltip-stat">
              {`× ${boosts.worldInfluence.toFixed(2)} (monuments)`}
            </div>
          )}
          <div class="tooltip-stat">
            {`= ${perSecond(netPerWorker)}/sec`}
          </div>
          <For each={sideLines}>
            {(line) => (
              <div class="tooltip-stat">
                {`Also: +${perSecond(line.perTick)} ${line.name}/sec`}
              </div>
            )}
          </For>
        </>
      )}
      {consumedResources.length > 0 && (
        <>
          <div class="tooltip-divider" />
          <div class="tooltip-stat">Consumes:</div>
          <For each={consumedResources}>
            {(entry) => (
              <div class="tooltip-stat">
                {`${perSecond(entry.rate)} ${entry.name}/sec`}
              </div>
            )}
          </For>
        </>
      )}
      {granted && granted.entries.length > 0 && (
        <>
          <div class="tooltip-divider" />
          <div class="tooltip-stat">Boosts granted:</div>
          <For each={granted.entries}>
            {(entry) => (
              <div class="tooltip-stat">{`${entry.jobName}: ×${(1 + entry.boost).toFixed(2)}`}</div>
            )}
          </For>
        </>
      )}
      {isExplorer && hasWorkers && (
        <>
          <div class="tooltip-divider" />
          <div class="tooltip-stat">Resource cache finds:</div>
          {engine.isExplorerGateOpen() ? (
            <>
              <div class="tooltip-stat">
                {`${(cacheChancePerSecond * 100).toFixed(2)}% / worker / sec`}
              </div>
              <div class="tooltip-stat">
                {'Boosted by wisdom, constitution & smith tools'}
              </div>
            </>
          ) : (
            <div class="tooltip-stat">Gate closed — needs smithed tools.</div>
          )}
        </>
      )}
    </div>
  );
};

const JobPanel: Component = () => {
  const gameState = getGameState();

  // The jobs the player sees, in the priority order they have set.
  const jobs = createMemo(() => {
    const all = gameState.getJobs();
    const visible = getAvailableJobIds(
      gameState.getBuildingCounts(),
      gameState.state.jobOrder,
    );

    const result = visible
      .map((jobId) => all[jobId])
      .filter((job) => job !== undefined);

    // When a resource filter is active, narrow to the jobs that produce or
    // consume it. The filter is read as a reactive leaf so the list rebuilds
    // the moment the player picks (or clears) a resource.
    const filter = getJobResourceFilter();
    if (filter !== null) {
      return result.filter((job) => jobUsesResource(job.id, filter));
    }

    return result;
  });

  // The job that is dragged goes to the place of the job it is dropped on.
  const dragContext = createDragContext({
    onDragEnd: (dragged, over) => {
      if (!over) {return;}

      const targetIndex = jobs().findIndex((job) => job.id === over.id);

      if (targetIndex < 0) {return;}

      gameState.reorderJob(String(dragged.id), targetIndex);
    },
  });

  // True when the job has a neighbour to move towards.
  const canMove = (jobId: string, direction: -1 | 1): boolean => {
    const index = jobs().findIndex((job) => job.id === jobId);

    if (index < 0) {return false;}

    return index + direction >= 0 && index + direction < jobs().length;
  };

  const isDefaultJob = (jobId: string): boolean =>
    gameState.state.defaultJob === jobId;

  const capacityLabel = (w: number, cap: number): string => {
    if (cap === 0) { return `${w}`; }

    return `${w} / ${cap}`;
  };

  // Calculate how many workers can actually be added to a job
  const canAddToJob = (jobId: string, requested: number): number => {
    const job = gameState.getJobs()[jobId];
    if (!job) {return 0;}

    const jobs = gameState.getJobs();
    const defaultJobId = gameState.state.defaultJob;
    const totalAssigned = Object.values(jobs)
      .filter((j) => j.id !== defaultJobId)
      .reduce((sum, j) => sum + j.workers, 0);
    const available = Math.max(0, gameState.state.population - totalAssigned);

    // Room in job (0 capacity = unlimited)
    const roomInJob = job.capacity > 0
      ? Math.max(0, job.capacity - job.workers)
      : Infinity;

    // available already includes what's in the default job
    const canMove = Math.min(available, roomInJob);

    return Math.min(canMove, requested);
  };

  const addWorkersTooltip = (jobId: string, count: number): string => {
    const actual = canAddToJob(jobId, count);
    if (actual === 0) {return `No workers available to add ${count}`;}
    if (actual < count) {return `Add ${actual} worker${actual > 1 ? 's' : ''} (${count} requested)`;}

    return `Add ${count} worker${count > 1 ? 's' : ''}`;
  };

  const isAddDisabled = (jobId: string, count: number): boolean =>
    canAddToJob(jobId, count) <= 0;

  // The filter select: every filterable resource the player can currently
  // see (a resource whose gating tech is researched), in catalog order.
  const filterOptions = createMemo<ResourceEnum[]>(() =>
    RESOURCE_DISPLAY_ORDER.filter((key) => {
      if (!isJobFilterableResource(key)) {return false;}
      const techId = RESOURCES[key].unlocksTech;

      return (!techId || gameState.isTechnologyResearched(techId))
        && gameState.isResourceRevealedByVillage(key);
    }),
  );

  // True while a resource filter narrows the list. The drag handle and the
  // up/down arrows are hidden in this mode (reordering a filtered list would
  // be confusing), so the row's grid collapses those two columns away.
  const isFiltering = createMemo(() => getJobResourceFilter() !== null);

  return (
    <div class="job-panel">
      <div class="job-filter-bar">
        <label class="job-filter-label" for="job-resource-filter">Filter</label>
        <select
          id="job-resource-filter"
          class="job-filter-select"
          value={getJobResourceFilter() ?? ''}
          onChange={(e) => setJobFilter(e.currentTarget.value === '' ? null : (e.currentTarget.value as ResourceEnum))}
        >
          <option value="">All resources</option>
          <For each={filterOptions()}>
            {(key) => <option value={key}>{RESOURCES[key].name}</option>}
          </For>
        </select>
      </div>
      <dragContext.Provider>
        <For each={jobs()} keyed={(j) => j.id}>
          {(job) => {
            // The handle is what the player grabs. The row is the drop
            // target, so the arrows and the worker buttons stay clickable.
            // The id never changes for a row, so it is read once.
            const jobId = untrack(() => job().id);
            const draggable = createDraggable(jobId);
            const droppable = createDroppable(jobId);

            // The dragged row follows the pointer.
            const dragStyle = () => {
              const transform = draggable.transform();

              if (!transform) {return undefined;}

              return {
                transform: `translate(${transform.x}px, ${transform.y}px)`,
                'z-index': '10',
              };
            };

            const rowClass = () => {
              const classes = ['job-row'];

              if (draggable.isDragging()) {classes.push('job-row-dragging');}
              if (droppable.isOver()) {classes.push('job-row-over');}
              if (isFiltering()) {classes.push('job-row-filtering');}

              const focused = getFocusedResource();
              if (focused !== null && jobProducesResource(job().id, focused)) {
                classes.push('job-row-focused');
              }

              return classes.join(' ');
            };

            return (
              <div
                ref={droppable.ref}
                class={rowClass()}
                style={dragStyle()}
              >
                <Show when={!isFiltering()}>
                  <Tooltip content="Drag to reorder" placement="top">
                    <button
                      ref={draggable.ref}
                      class="job-drag-handle"
                      aria-label={`Reorder ${job().name}`}
                    >
                      <DragHandleIcon size={14} />
                    </button>
                  </Tooltip>
                  <div class="job-row-order">
                    <Tooltip content="Move up" placement="top">
                      <button
                        class="job-order-btn"
                        onClick={() => gameState.moveJob(job().id, -1)}
                        disabled={!canMove(job().id, -1)}
                        aria-label={`Move ${job().name} up`}
                      >
                        {'\u25B2'}
                      </button>
                    </Tooltip>
                    <Tooltip content="Move down" placement="top">
                      <button
                        class="job-order-btn"
                        onClick={() => gameState.moveJob(job().id, 1)}
                        disabled={!canMove(job().id, 1)}
                        aria-label={`Move ${job().name} down`}
                      >
                        {'\u25BC'}
                      </button>
                    </Tooltip>
                  </div>
                </Show>
                <div class="job-row-name">
                  <Tooltip content={getJobTooltip(job().id, job().species, gameState.state, gameState.gameEngine)} placement="top">
                    <span class="job-label">{job().name}</span>
                  </Tooltip>
                </div>
                {renderCategoryPills(jobId)}
                <div class="job-row-count">
                  {capacityLabel(job().workers, job().capacity)}
                </div>
                <div class="job-row-controls">
                  <Tooltip content="Remove 5 workers" placement="top">
                    <button
                      class="job-btn"
                      onClick={() => gameState.assignWorkers(job().id, -5)}
                      disabled={isDefaultJob(job().id) || job().workers <= 0}
                    >
                      {'\u00AB'}
                    </button>
                  </Tooltip>
                  <Tooltip content="Remove 1 worker" placement="top">
                    <button
                      class="job-btn"
                      onClick={() => gameState.assignWorkers(job().id, -1)}
                      disabled={isDefaultJob(job().id) || job().workers <= 0}
                    >
                      {'\u2039'}
                    </button>
                  </Tooltip>
                  {job().canDefault ? (
                    <Tooltip content="Set as default job" placement="top">
                      <button
                        class="job-btn job-btn-default"
                        onClick={() => gameState.setDefaultJob(job().id)}
                        disabled={isDefaultJob(job().id)}
                      >
                        D
                      </button>
                    </Tooltip>
                  ) : (
                    <div class="job-btn job-btn-default" aria-hidden="true">
                      {'\u00A0'}
                    </div>
                  )}
                  <Tooltip content={addWorkersTooltip(job().id, 1)} placement="top">
                    <button
                      class="job-btn"
                      onClick={() => gameState.assignWorkers(job().id, 1)}
                      disabled={isDefaultJob(job().id) || isAddDisabled(job().id, 1)}
                    >
                      {'\u203A'}
                    </button>
                  </Tooltip>
                  <Tooltip content={addWorkersTooltip(job().id, 5)} placement="top">
                    <button
                      class="job-btn"
                      onClick={() => gameState.assignWorkers(job().id, 5)}
                      disabled={isDefaultJob(job().id) || isAddDisabled(job().id, 5)}
                    >
                      {'\u00BB'}
                    </button>
                  </Tooltip>
                </div>
              </div>
            );
          }}
        </For>
      </dragContext.Provider>
    </div>
  );
};

export default JobPanel;
