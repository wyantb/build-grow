import { createMemo, createSignal, For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { SPECIES, STAT_LABELS } from '../../data/species.js';
import type { Stats } from '../../data/species.js';
import { REBIRTH_DISPLAY_STATS } from '../../systems/rebirth.js';
import { REBIRTH_LIVES } from '../../systems/gameEngine.js';
import Tooltip from '../ui/Tooltip.js';
import SettingsPanel from './SettingsPanel.js';
import StoryView from './StoryView.js';
import FaithPanel from './FaithPanel.js';
import AvatarSkills from './AvatarSkills.js';
import EquipmentView from './EquipmentView.js';
import { EQUIPMENT_SKILL_ID } from '../../data/equipment.js';
import { getAetherFloorCost } from '../../data/mana.js';
import { CancelChallengeControl, ChallengePickerDialog } from './ChallengeControls.js';

type RebirthTab = 'avatar' | 'species' | 'faith' | 'confirm' | 'settings';

const RebirthView: Component = () => {
  const gameState = getGameState();

  const pending = createMemo(() => gameState.getPendingRebirth());
  const pool = createMemo(() => gameState.getRebirthPool());

  /**
   * Total lives available for the next village. The number of lives per
   * village is fixed; it does not grow with the pool. The pool only caps how
   * many of each species may be chosen.
   */
  const totalLives = (): number => REBIRTH_LIVES;

  /** The species whose before/after stats are available. */
  const viewableSpecies = createMemo(() => {
    const rebirth = pending();
    if (!rebirth) return [];

    return SPECIES.filter((s) => rebirth.before[s.id] && rebirth.after[s.id]);
  });

  const [activeSpeciesTab, setActiveSpeciesTab] = createSignal<string>(
    viewableSpecies()[0]?.id ?? 'human',
  );

  /**
   * The composition: how many lives of each race the player chose.
   *
   * Read from the pending rebirth so it survives a save / reload.
   */
  const composition = createMemo<Record<string, number>>(() => {
    const rebirth = pending();

    if (!rebirth) {
      return { human: totalLives() };
    }

    return rebirth.composition ?? { human: totalLives() };
  });

  const usedLives = createMemo(() =>
    Object.values(composition()).reduce((s, c) => s + c, 0),
  );

  /**
   * Increase the count of one race.
   *
   * Must stay within the species' pool cap and the total lives budget.
   */
  const increaseRace = (raceId: string) => {
    const p = pool();
    const poolCount = p[raceId] ?? 0;

    if ((composition()[raceId] ?? 0) >= poolCount) {
      return;
    }

    if (usedLives() >= totalLives()) {
      return;
    }

    const comp = { ...composition() };

    comp[raceId] = (comp[raceId] ?? 0) + 1;

    gameState.setComposition(comp);
  };

  /**
   * Decrease the count of one race.
   */
  const decreaseRace = (raceId: string) => {
    const comp = { ...composition() };
    const current = comp[raceId] ?? 0;

    if (current <= 0) {
      return;
    }

    comp[raceId] = current - 1;

    gameState.setComposition(comp);
  };

  /**
   * Races the player can pick: any species with count > 0 in the pool.
   */
  const availableRaces = createMemo(() => {
    const p = pool();

    return Object.entries(p)
      .filter(([, count]) => count > 0)
      .map(([id]) => id);
  });

  /**
   * The after-stats for a race, for the tooltip on the confirm tab.
   */
  const raceAfterStats = createMemo(() => {
    const rebirth = pending();
    const result: Record<string, Stats> = {};

    for (const raceId of availableRaces()) {
      const after = rebirth?.after?.[raceId];
      if (after) {
        result[raceId] = after;
      }
    }

    return result;
  });

  /**
   * Carry out the rebirth and go back to the village.
   */
  const confirm = () => {
    gameState.confirmRebirth();
  };

  const [challengePickerOpen, setChallengePickerOpen] = createSignal(false);

  /** Carry out the rebirth as the start of a challenge. */
  const startChallenge = (challengeId: string) => {
    setChallengePickerOpen(false);
    gameState.confirmRebirth(challengeId);
  };

  const [activeTab, setActiveTab] = createSignal<RebirthTab>('avatar');
  const [confirmSection, setConfirmSection] = createSignal<'species' | 'equipment' | 'aether'>('species');
  const showEquipment = (): boolean =>
    gameState.hasSkill(EQUIPMENT_SKILL_ID) && confirmSection() === 'equipment';
  const hasAetherFloorSection = (): boolean => gameState.getAetherCrystals() > 0 || gameState.getPendingAetherFloor() > 0;
  const showAetherFloor = (): boolean => hasAetherFloorSection() && confirmSection() === 'aether';
  // The most floor up to `target` the crystals held can pay for.
  const furthestAffordableFloor = (target: number): number => {
    let floor = target;

    while (floor > 0 && getAetherFloorCost(floor) > gameState.getAetherCrystals()) {floor--;}

    return floor;
  };
  // The furthest floor the crystals held can pay for, searched upward from the pending floor.
  const maxAffordableFloor = (): number => {
    let floor = gameState.getPendingAetherFloor();

    while (getAetherFloorCost(floor + 1) <= gameState.getAetherCrystals()) {floor++;}

    return floor;
  };
  const crystalsLeft = (): number => gameState.getAetherCrystals() - getAetherFloorCost(gameState.getPendingAetherFloor());

  return (
    <div class="rebirth-view" id="rebirth-view">
      <div class="tabs">
        <button
          class={`tab ${activeTab() === 'avatar' ? 'active' : ''}`}
          type="button"
          onClick={() => setActiveTab('avatar')}
        >
          You
        </button>
        <button
          class={`tab ${activeTab() === 'species' ? 'active' : ''}`}
          type="button"
          onClick={() => setActiveTab('species')}
        >
          Species
        </button>
        <button
          class={`tab ${activeTab() === 'faith' ? 'active' : ''}`}
          type="button"
          onClick={() => setActiveTab('faith')}
        >
          Faith
        </button>
        <button
          class={`tab ${activeTab() === 'confirm' ? 'active' : ''}`}
          type="button"
          onClick={() => setActiveTab('confirm')}
        >
          Confirm
        </button>
        <button
          class={`tab ${activeTab() === 'settings' ? 'active' : ''}`}
          type="button"
          onClick={() => setActiveTab('settings')}
        >
          Settings
        </button>
      </div>

      <div class="tab-content">
        <div class={`tab-pane ${activeTab() === 'avatar' ? 'active' : ''}`} id="rebirth-avatar-tab">
          <h2>Dr Aether</h2>
          <div class="avatar-layout">
            <AvatarSkills />
            <div class="avatar-main">
              <StoryView embedded />
            </div>
          </div>
        </div>

        <div class={`tab-pane ${activeTab() === 'species' ? 'active' : ''}`} id="rebirth-species-tab">
          <div class="faith-tabs">
            <For each={viewableSpecies()}>
              {(species) => (
                <button
                  class={`tab ${activeSpeciesTab() === species.id ? 'active' : ''}`}
                  type="button"
                  onClick={() => setActiveSpeciesTab(species.id)}
                >
                  {species.name}
                </button>
              )}
            </For>
          </div>
          <p class="rebirth-hint">
            Each pop born in your village rolls for better genes on a more-or-less normally distributed bell curve. The best roll in each species becomes its new stat.
          </p>

          <For each={viewableSpecies()}>
            {(species) => {
              const rebirth = pending();
              const before = rebirth?.before?.[species.id];
              const after = rebirth?.after?.[species.id];

              if (!before || !after) return null;

              return (
                <div
                  class={`species-pane ${activeSpeciesTab() === species.id ? 'active' : ''}`}
                  id={`species-pane-${species.id}`}
                >
                  <h2>{species.name}</h2>
                  <div class="stat-table">
                    <div class="stat-table-header">
                      <span class="stat-name">Stat</span>
                      <span class="stat-before">Before</span>
                      <span class="stat-before" />
                      <span class="stat-after">After</span>
                    </div>
                    <For each={REBIRTH_DISPLAY_STATS}>
                      {(stat) => {
                        const gain = after[stat] - before[stat];

                        return (
                          <div class="stat-row">
                            <span class="stat-name">{STAT_LABELS[stat]}</span>
                            <span class="stat-before">{before[stat]}</span>
                            <span class="stat-after" />
                            <span class="stat-after">
                              {after[stat]}
                              {gain > 0 && <span class="stat-gain">(+{gain})</span>}
                            </span>
                          </div>
                        );
                      }}
                    </For>
                  </div>
                </div>
              );
            }}
          </For>
        </div>

        <div class={`tab-pane ${activeTab() === 'faith' ? 'active' : ''}`} id="rebirth-faith-tab">
          <FaithPanel />
        </div>

        <div class={`tab-pane ${activeTab() === 'confirm' ? 'active' : ''}`} id="rebirth-confirm-tab">
          <div class="equipment-panel">
            <h2>Confirm</h2>
            <p class="rebirth-hint">
              Confirm your species, and other allocations, before heading into your next loop.
            </p>

            <Show when={gameState.hasSkill(EQUIPMENT_SKILL_ID) || hasAetherFloorSection()}>
              <div class="faith-tabs">
                <button
                  class={`tab ${!showEquipment() && !showAetherFloor() ? 'active' : ''}`}
                  type="button"
                  onClick={() => setConfirmSection('species')}
                >
                  Species
                </button>
                <button
                  class={`tab ${showEquipment() ? 'active' : ''}`}
                  id="influence-equipment-tab"
                  type="button"
                  onClick={() => setConfirmSection('equipment')}
                >
                  Influence Equipment
                </button>
                <Show when={hasAetherFloorSection()}>
                  <button
                    class={`tab ${showAetherFloor() ? 'active' : ''}`}
                    id="aether-floor-tab"
                    type="button"
                    onClick={() => setConfirmSection('aether')}
                  >
                    Diffusing Aether
                  </button>
                </Show>
              </div>
            </Show>
            <Show when={showEquipment()}>
              <EquipmentView allocatable />
              <Show when={gameState.isCompactionAvailable() || gameState.getCompactionCompleted() > 0}>
                {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
                <p class="rebirth-hint">
                  Influence compaction: {gameState.getCompactionCompleted()} finished this loop, each ready to spend as compacted influence on equipment before you travel.
                </p>
            </Show>

            </Show>

            <Show when={showAetherFloor()}>
              {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
              <div class="equipment-view">
                <p class="rebirth-hint">
                  Spend aether crystals to settle aether into the next world: your pullers draw on the pool plus this floor. It holds for the first six hours of the loop, then diffuses away over about two weeks.
                  The first five points cost 1 crystal each, the next five 4 each, then 9, 16 and so on, and past forty points each one costs more again.
                </p>
                <div class="faith-buy-row">
                  <div class="faith-buy-info">
                    <span class="faith-buy-name">Diffusing aether</span>
                    <span class="faith-buy-owned">{Math.floor(gameState.getAetherCrystals())} crystals held, {Math.floor(crystalsLeft())} left after this</span>
                    <span class="faith-buy-desc">Next point costs {getAetherFloorCost(gameState.getPendingAetherFloor() + 1) - getAetherFloorCost(gameState.getPendingAetherFloor())} crystals.</span>
                  </div>
                  <div class="race-controls">
                    <button
                      class="race-btn"
                      type="button"
                      disabled={gameState.getPendingAetherFloor() <= 0}
                      onClick={() => gameState.setAetherFloor(0)}
                      title="Clear"
                      aria-label="Clear"
                    >
                      M
                    </button>
                    <button
                      class="race-btn"
                      type="button"
                      disabled={gameState.getPendingAetherFloor() <= 0}
                      onClick={() => gameState.setAetherFloor(Math.max(0, gameState.getPendingAetherFloor() - 5))}
                    >
                      {'«'}
                    </button>
                    <button
                      class="race-btn"
                      type="button"
                      disabled={gameState.getPendingAetherFloor() <= 0}
                      onClick={() => gameState.setAetherFloor(gameState.getPendingAetherFloor() - 1)}
                    >
                      {'‹'}
                    </button>
                    <span class="race-count">{gameState.getPendingAetherFloor()}</span>
                    <button
                      class="race-btn"
                      type="button"
                      disabled={getAetherFloorCost(gameState.getPendingAetherFloor() + 1) > gameState.getAetherCrystals()}
                      onClick={() => gameState.setAetherFloor(gameState.getPendingAetherFloor() + 1)}
                    >
                      {'›'}
                    </button>
                    <button
                      class="race-btn"
                      type="button"
                      disabled={getAetherFloorCost(gameState.getPendingAetherFloor() + 1) > gameState.getAetherCrystals()}
                      onClick={() => gameState.setAetherFloor(furthestAffordableFloor(gameState.getPendingAetherFloor() + 5))}
                    >
                      {'»'}
                    </button>
                    <button
                      class="race-btn"
                      type="button"
                      disabled={getAetherFloorCost(gameState.getPendingAetherFloor() + 1) > gameState.getAetherCrystals()}
                      onClick={() => gameState.setAetherFloor(maxAffordableFloor())}
                      title="Max"
                      aria-label="Max"
                    >
                      M
                    </button>
                  </div>
                </div>
              </div>
            </Show>

            <Show when={!showEquipment() && !showAetherFloor()}>
              <div class="race-selector">
                <p class="rebirth-hint">
                  Choose the {totalLives()} lives for your next village.
                  {' '}{usedLives()} / {totalLives()} chosen.
                </p>

                <For each={availableRaces()}>
                  {(raceId) => {
                    const species = SPECIES.find((s) => s.id === raceId);
                    if (!species) return null;

                    const after = createMemo(() => raceAfterStats()[raceId]);
                    const total = createMemo(() => {
                      const stats = after();

                      return stats
                        ? REBIRTH_DISPLAY_STATS.reduce((s, key) => s + stats[key], 0)
                        : 0;
                    });

                    const count = createMemo(() => composition()[raceId] ?? 0);
                    const poolCount = createMemo(() => {
                      const p = pool();

                      return p[raceId] ?? 0;
                    });

                    return (
                      <div class="race-row">
                        <Tooltip
                          content={
                            <div class="tooltip-job">
                              <For each={REBIRTH_DISPLAY_STATS}>
                                {(key) => (
                                  <div class="tooltip-stat">
                                    {`${STAT_LABELS[key]}: ${after()?.[key] ?? '?'}`}
                                  </div>
                                )}
                              </For>
                            </div>
                          }
                          placement="top"
                        >
                          <span class="race-name">
                            {species.name} ({total()})
                          </span>
                        </Tooltip>

                        <div class="race-controls">
                          <button
                            class="race-btn"
                            type="button"
                            disabled={count() <= 0}
                            onClick={() => decreaseRace(raceId)}
                          >
                            {'\u2039'}
                          </button>
                          <span class="race-count">
                            {count()} / {poolCount()}
                          </span>
                          <button
                            class="race-btn"
                            type="button"
                            disabled={usedLives() >= totalLives() || count() >= poolCount()}
                            onClick={() => increaseRace(raceId)}
                          >
                            {'\u203A'}
                          </button>
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </Show>

            <Show when={gameState.getUnallocatedCompactedInfluence() > 0}>
              <p class="rebirth-hint">Allocate all your compacted influence to equipment before you travel.</p>
            </Show>

            <div>&nbsp;</div>

            <div class="action-buttons">
              <Tooltip
                content="The village is thrown away and a new one starts with your chosen people."
                placement="top"
              >
                <button
                  class="action-button"
                  id="confirm-rebirth-button"
                  type="button"
                  disabled={usedLives() !== totalLives() || gameState.getUnallocatedCompactedInfluence() > 0}
                  onClick={confirm}
                >
                  Loop
                </button>
              </Tooltip>
              <Show when={gameState.canStartChallengeLoop()}>
                {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
                <Tooltip
                  content="Time travel under a challenge: nothing carries over but your skills, Faith Power and people."
                  placement="top"
                >
                  <button
                    class="action-button"
                    id="challenge-loop-button"
                    type="button"
                    disabled={usedLives() !== totalLives()}
                    onClick={() => setChallengePickerOpen(true)}
                  >
                    Challenge Loop
                  </button>
                </Tooltip>
              </Show>
              <CancelChallengeControl variant="action" />
            </div>
            <ChallengePickerDialog
              open={challengePickerOpen()}
              onClose={() => setChallengePickerOpen(false)}
              onStart={startChallenge}
            />
          </div>
        </div>

        <div class={`tab-pane ${activeTab() === 'settings' ? 'active' : ''}`} id="rebirth-settings-tab">
          <h2>Settings</h2>
          <div id="rebirth-settings-content">
            <SettingsPanel />
          </div>
        </div>
      </div>
    </div>
  );
};

export default RebirthView;
