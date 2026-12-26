import { For, Show, createMemo } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { getAvailableJobIds, getResourceTabEntries, getGoldTabEntries, getAetherTabEntries } from '../../data/jobs.js';
import { buildingProvidesHousing } from '../../data/buildings.js';
import { getPinnedTrades } from '../../hooks/useResourceTab.js';
import type { ResourceTabTarget } from '../../hooks/useResourceTab.js';
import { getListedTrades, getMaintainedTrades } from '../../data/market.js';
import InfluenceView from './InfluenceView.js';
import BuildingButton from './BuildingButton.js';
import BuildingQueueList from './BuildingQueueList.js';
import JobRow, { JobTableHeader } from './JobRow.js';
import MarketRow from './MarketRow.js';
import ResearchTechButton, { isUnresearchedTechVisible } from './ResearchTechButton.js';

/**
 * The resource tab's body: the buildings that house the jobs using the
 * resource, then those jobs.
 *
 * The buildings are one flat list, not grouped by district, and include
 * unlocked buildings that are not built yet (they would add a job using the
 * resource). The jobs are split into Producer Jobs and Consumer Jobs (a job
 * that does both is in both), in the player's job order, without the reorder
 * controls; a section with no jobs is left out.
 *
 * For gold the tab lists the market and the buildings that boost merchants,
 * the merchant job, and the trades: those active when the tab was opened
 * (which stay listed until the tab is removed) plus any the player starts
 * since.
 *
 * For research the tab also lists the technologies that are visible but not
 * yet researched, as the Research tab shows them (plus any queued tech whose
 * prerequisites are not met yet, which Instinctive Memory allows), then the `infinite` techs
 * already bought at least once, under the same visibility rule.
 *
 * For the aether the tab lists the jobs that draw on the world aether and
 * the buildings that house them.
 *
 * For the population the tab lists the unlocked buildings that provide
 * housing, built or not, and no jobs.
 */
const ResourceTabBody: Component<{ resource: Exclude<ResourceTabTarget, 'influence'> }> = (props) => {
  const gameState = getGameState();

  const isPopulation = () => props.resource === 'population';
  const isGold = () => props.resource === 'gold';

  const entries = createMemo(() => {
    const target = props.resource;

    if (target === 'population') {
      return { producerJobIds: [], consumerJobIds: [], jobIds: [], buildingIds: new Set<string>() };
    }

    const visibleJobIds = getAvailableJobIds(gameState.getBuildingCounts(), gameState.state.jobOrder);

    if (target === 'gold') {
      return getGoldTabEntries(visibleJobIds);
    }

    if (target === 'aether') {
      return getAetherTabEntries(visibleJobIds);
    }

    return getResourceTabEntries(target, visibleJobIds);
  });

  const buildings = createMemo(() => {
    const catalog = gameState.getBuildingCatalog();

    if (isPopulation()) {
      const techs = new Set(gameState.state.researchedTechnologies);

      return catalog.filter((type) => buildingProvidesHousing(type, techs));
    }

    return catalog.filter((type) => entries().buildingIds.has(type.id));
  });

  // The buildings above that are also in the building queue.
  const queuedHere = createMemo(() => {
    const listed = new Set(buildings().map((type) => type.id));

    return new Set(gameState.getBuildingQueue().filter((id) => listed.has(id)));
  });

  const jobsOf = (jobIds: string[]) => {
    const all = gameState.getJobs();

    return jobIds
      .map((jobId) => all[jobId])
      .filter((job) => job !== undefined);
  };

  const producerJobs = createMemo(() => jobsOf(entries().producerJobIds));
  const consumerJobs = createMemo(() => jobsOf(entries().consumerJobIds));

  const isResearch = () => props.resource === 'research';

  const techs = createMemo(() => gameState.getTechnologyCatalog().filter((tech) =>
    !gameState.isTechnologyResearched(tech.id)
    && (isUnresearchedTechVisible(tech, gameState) || gameState.getResearchQueuePosition(tech.id) > 0)));

  // An infinite tech stays buyable after its first level, so it moves from the
  // Research section into the list under the technologies.
  const infiniteTechs = createMemo(() => gameState.getTechnologyCatalog().filter((tech) =>
    tech.infinite && gameState.isTechnologyResearched(tech.id) && isUnresearchedTechVisible(tech, gameState)));

  const orders = createMemo(() => gameState.getMarketOrders());

  const trades = createMemo(() => getListedTrades(getPinnedTrades(), orders()));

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
      <Show when={queuedHere().size > 0}>
        <h3 class="category-heading">Building Queue</h3>
        <BuildingQueueList only={queuedHere()} />
      </Show>
      <Show when={!isPopulation() && producerJobs().length + consumerJobs().length === 0}>
        <h3 class="category-heading">Jobs</h3>
        <div class="resource-tab-empty">No jobs use this resource yet.</div>
      </Show>
      <Show when={producerJobs().length > 0}>
        <h3 class="category-heading">Producer Jobs</h3>
        <div class="job-panel">
          <JobTableHeader reorderable={false} />
          <For each={producerJobs()} keyed={(job) => job.id}>
            {(job) => <JobRow job={job} extraClass={() => 'job-row-filtering'} />}
          </For>
        </div>
      </Show>
      <Show when={consumerJobs().length > 0}>
        <h3 class="category-heading">Consumer Jobs</h3>
        <div class="job-panel">
          <JobTableHeader reorderable={false} />
          <For each={consumerJobs()} keyed={(job) => job.id}>
            {(job) => <JobRow job={job} extraClass={() => 'job-row-filtering'} />}
          </For>
        </div>
      </Show>
      <Show when={isResearch()}>
        <h3 class="category-heading">Research</h3>
        <Show
          when={techs().length > 0}
          fallback={<div class="resource-tab-empty">No technologies available.</div>}
        >
          <div class="research-period-techs">
            <For each={techs()} keyed={(tech) => tech.id}>
              {(tech) => <ResearchTechButton tech={tech()} />}
            </For>
          </div>
        </Show>
      </Show>
      <Show when={isResearch() && infiniteTechs().length > 0}>
        <h3 class="category-heading">Repeatable Research</h3>
        <div class="research-period-techs">
          <For each={infiniteTechs()} keyed={(tech) => tech.id}>
            {(tech) => <ResearchTechButton tech={tech()} />}
          </For>
        </div>
      </Show>
      <Show when={isGold()}>
        <h3 class="category-heading">Active Trades (Trades Maintained: {getMaintainedTrades(orders())}/{gameState.getMarketTradeCapacity()})</h3>
        <Show
          when={trades().length > 0}
          fallback={<div class="resource-tab-empty">No trades yet. Set them in the Market.</div>}
        >
          <div class="market-table">
            <For each={trades()}>{(resource) => <MarketRow resource={resource} />}</For>
          </div>
        </Show>
      </Show>
    </div>
  );
};

/** The resource tab's body for a target: the influences' own view, or a resource's buildings and jobs. */
const ResourceTabPanel: Component<{ resource: ResourceTabTarget }> = (props) => (
  <Show
    when={props.resource === 'influence'}
    fallback={<ResourceTabBody resource={props.resource as Exclude<ResourceTabTarget, 'influence'>} />}
  >
    <InfluenceView />
  </Show>
);

export default ResourceTabPanel;
