import { createMemo, For } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { SPECIES, STAT_LABELS } from '../../data/species.js';
import type { Stats } from '../../data/species.js';
import { REBIRTH_DISPLAY_STATS } from '../../systems/rebirth.js';
import { REBIRTH_LIVES } from '../../systems/gameEngine.js';
import Tooltip from '../ui/Tooltip.js';

/**
 * The people chosen for the next village: how many lives of each species,
 * read from the pending rebirth so the choice survives a save and reload.
 * The Loop tab and the challenge start dialog share one allocation.
 */
export const createSpeciesAllocation = () => {
  const gameState = getGameState();
  const pending = createMemo(() => gameState.getPendingRebirth());
  const pool = createMemo(() => gameState.getRebirthPool());

  /**
   * Total lives available for the next village. The number of lives per
   * village is fixed; it does not grow with the pool. The pool only caps how
   * many of each species may be chosen.
   */
  const totalLives = (): number => REBIRTH_LIVES;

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

  return { totalLives, usedLives, composition, pool, availableRaces, raceAfterStats, increaseRace, decreaseRace };
};

export type SpeciesAllocationState = ReturnType<typeof createSpeciesAllocation>;

/** The species picker: a row per species in the pool with its count and a stat tooltip. */
const SpeciesAllocation: Component<{ allocation: SpeciesAllocationState }> = (props) => {
  const totalLives = () => props.allocation.totalLives();
  const usedLives = () => props.allocation.usedLives();
  const composition = () => props.allocation.composition();
  const pool = () => props.allocation.pool();
  const availableRaces = () => props.allocation.availableRaces();
  const raceAfterStats = () => props.allocation.raceAfterStats();
  const increaseRace = (raceId: string) => props.allocation.increaseRace(raceId);
  const decreaseRace = (raceId: string) => props.allocation.decreaseRace(raceId);

  return (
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
  );
};

export default SpeciesAllocation;
