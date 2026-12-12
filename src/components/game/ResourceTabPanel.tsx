import { For, Show, createMemo } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { getAvailableJobIds, getResourceTabEntries } from '../../data/jobs.js';
import { buildingProvidesHousing } from '../../data/buildings.js';
import type { ResourceTabTarget } from '../../hooks/useResourceTab.js';
import BuildingButton from './BuildingButton.js';
import JobRow from './JobRow.js';

/**
 * The resource tab's body: the buildings that house the jobs using the
 * resource, then those jobs.
 *
 * The buildings are one flat list, not grouped by district, and include
 * unlocked buildings that are not built yet (they would add a job using the
 * resource). The jobs are the ones the Jobs tab filters to for the same
 * resource, in the player's job order, without the reorder controls.
 *
 * For the population the tab lists the unlocked buildings that provide
 * housing, built or not, and no jobs.
 */
const ResourceTabPanel: Component<{ resource: ResourceTabTarget }> = (props) => {
  const gameState = getGameState();

  const isPopulation = () => props.resource === 'population';

  const entries = createMemo(() => {
    const target = props.resource;

    if (target === 'population') {
      return { jobIds: [], buildingIds: new Set<string>() };
    }

    return getResourceTabEntries(
      target,
      getAvailableJobIds(gameState.getBuildingCounts(), gameState.state.jobOrder),
    );
  });

  const buildings = createMemo(() => {
    const catalog = gameState.getBuildingCatalog();

    if (isPopulation()) {
      const techs = new Set(gameState.state.researchedTechnologies);

      return catalog.filter((type) => buildingProvidesHousing(type, techs));
    }

    return catalog.filter((type) => entries().buildingIds.has(type.id));
  });

  const jobs = createMemo(() => {
    const all = gameState.getJobs();

    return entries().jobIds
      .map((jobId) => all[jobId])
      .filter((job) => job !== undefined);
  });

  return (
    <div class="resource-tab-panel">
      <Show when={buildings().length > 0}>
        <h3 class="category-heading">Buildings</h3>
        <div class="building-list">
          <For each={buildings()} keyed={(type) => type.id}>
            {(type) => <BuildingButton type={type()} />}
          </For>
        </div>
      </Show>
      <Show when={!isPopulation()}>
        <h3 class="category-heading">Jobs</h3>
        <Show
          when={jobs().length > 0}
          fallback={<div class="resource-tab-empty">No jobs use this resource yet.</div>}
        >
          <div class="job-panel">
            <For each={jobs()} keyed={(job) => job.id}>
              {(job) => <JobRow job={job} extraClass={() => 'job-row-filtering'} />}
            </For>
          </div>
        </Show>
      </Show>
    </div>
  );
};

export default ResourceTabPanel;
