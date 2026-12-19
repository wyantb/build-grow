import { For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { getAetherFloorCost, getDiffusedAetherFloor } from '../../data/mana.js';
import { formatTime } from '../../utils/formatTimeToAfford.js';

/** The hours of the loop the curve table lists. */
const CURVE_HOURS = [6, 12, 24, 48, 72, 96, 120, 144, 168, 252, 336];

const format = (amount: number): string => amount.toFixed(1);

/**
 * One line on the loop's aether floor, for the aether tooltip: what is left,
 * and when it next changes. Empty when no floor was bought.
 */
export const useDiffusingAetherSummary = (): (() => string) => {
  const gameState = getGameState();

  return () => {
    const schedule = gameState.getAetherFloorSchedule();

    if (schedule.purchased <= 0) {return '';}
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    if (schedule.gone) {return `Diffusing aether: gone (${format(schedule.purchased)} bought)`;}
    if (schedule.holding) {
      return `Diffusing aether: ${format(schedule.current)}, steady for ${formatTime(schedule.secondsToDiffusion)} more`;
    }

    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    return `Diffusing aether: ${format(schedule.current)} of ${format(schedule.purchased)}, next drop in ${formatTime(schedule.secondsToNextStep)}`;
  };
};

/**
 * The City Center's Diffusing Aether tab: the aether floor bought at time
 * travel, what is left of it, when it starts to diffuse, and the curve.
 */
const DiffusingAether: Component = () => {
  const gameState = getGameState();
  const schedule = () => gameState.getAetherFloorSchedule();

  return (
    <section class="city-section">
      <h3 class="city-section-heading">Diffusing Aether</h3>
      {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
      <p class="rebirth-hint">
        The aether you settled into this world with crystals. It holds steady for the first six hours of the loop, then diffuses: quickly at first, then slowly, and in a straight line to nothing after the seventh day. Your pullers draw on it alongside the pool, and it is never drawn down.
      </p>
      <Show
        when={schedule().purchased > 0}
        fallback={<p class="rebirth-hint">No aether floor was bought for this loop.</p>}
      >
        <div class="city-source-row">
          <div class="city-source-btn">
            <span class="city-source-name">Starting floor</span>
            <span class="city-source-value">{format(schedule().purchased)}</span>
          </div>
          <div class="city-source-btn">
            <span class="city-source-name">Current floor</span>
            <span class="city-source-value">{format(schedule().current)}</span>
          </div>
          <div class="city-source-btn">
            <span class="city-source-name">{schedule().holding ? 'Starts diffusing in' : 'Next drop in'}</span>
            <span class="city-source-value">
              {schedule().gone
                ? 'gone'
                : formatTime(schedule().holding ? schedule().secondsToDiffusion : schedule().secondsToNextStep)}
            </span>
          </div>
          <div class="city-source-btn">
            <span class="city-source-name">Crystals spent</span>
            <span class="city-source-value">{getAetherFloorCost(schedule().purchased)}</span>
          </div>
        </div>
        <table class="job-table">
          <thead>
            <tr><th>Hour of the loop</th><th>Floor</th><th>Left</th></tr>
          </thead>
          <tbody>
            <For each={CURVE_HOURS}>
              {(hour) => (
                <tr>
                  <td>{hour} h</td>
                  <td>{format(getDiffusedAetherFloor(schedule().purchased, hour * 3600))}</td>
                  <td>{Math.round(getDiffusedAetherFloor(schedule().purchased, hour * 3600) / schedule().purchased * 100)}%</td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </Show>
    </section>
  );
};

export default DiffusingAether;
