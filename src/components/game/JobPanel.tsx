import { For, createMemo, Show, untrack } from 'solid-js';
import type { Component } from 'solid-js';
import { createDragContext, createDraggable, createDroppable } from '@solid-primitives/drag-drop';
import { getGameState } from '../../hooks/useGameState.js';
import { getAvailableJobIds, jobUsesResource } from '../../data/jobs.js';
import { RESOURCES, RESOURCE_DISPLAY_ORDER } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import {
  getJobResourceFilter,
  setJobFilter,
  isJobFilterableResource,
} from '../../hooks/useJobResourceFilter.js';
import Tooltip from '../ui/Tooltip.js';
import { DragHandleIcon } from '../ui/icons.js';
import JobRow, { JobTableHeader } from './JobRow.js';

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
      <JobTableHeader reorderable={!isFiltering()} />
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

            const extraClass = () => {
              const classes: string[] = [];

              if (draggable.isDragging()) {classes.push('job-row-dragging');}
              if (droppable.isOver()) {classes.push('job-row-over');}
              if (isFiltering()) {classes.push('job-row-filtering');}

              return classes.join(' ');
            };

            return (
              <JobRow
                job={job}
                rowRef={droppable.ref}
                extraClass={extraClass}
                rowStyle={dragStyle}
                leading={(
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
                )}
              />
            );
          }}
        </For>
      </dragContext.Provider>
    </div>
  );
};

export default JobPanel;
