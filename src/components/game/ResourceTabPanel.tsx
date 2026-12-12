import { For, Show, createMemo } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { getAvailableJobIds, getResourceTabEntries } from '../../data/jobs.js';
import type { ResourceEnum } from '../../data/resources.js';
import BuildingButton from './BuildingButton.js';
import JobRow from './JobRow.js';

/**
 * The resource tab's body: the buildings that house the jobs using the
 * resource, then those jobs.
 *
 * The buildings are one flat list, not grouped by district, and include
 * unlocked buildings that are not built yet (they would add a job using the
 * resource). The jobs are the
 * ones the Jobs tab filters to for the same resource, in the player's job
 * order, without the reorder controls.
 */
const ResourceTabPanel: Component<{ resource: ResourceEnum }> = (props) => {
  const gameState = getGameState();

  const entries = createMemo(() => getResourceTabEntries(
    props.resource,
    getAvailableJobIds(gameState.getBuildingCounts(), gameState.state.jobOrder),
  ));

  const buildings = createMemo(() =>
    gameState.getBuildingCatalog().filter((type) => entries().buildingIds.has(type.id)));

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
      <h3 class="category-heading">Jobs</h3>
      <Show
        when={jobs().length > 0}
        fallback={(
          <>
            <div class="resource-tab-empty">No jobs use this resource yet.</div>
          </>
        )}
      >
        <div class="job-panel">
          <For each={jobs()} keyed={(job) => job.id}>
            {(job) => <JobRow job={job} extraClass={() => 'job-row-filtering'} />}
          </For>
        </div>
      </Show>
    </div>
  );
};

export default ResourceTabPanel;
