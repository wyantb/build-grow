import { For, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { getSkill } from '../../data/skills.js';
import Tooltip from '../ui/Tooltip.js';

/**
 * The avatar and its skills.
 *
 * Shared by the rebirth view's Avatar tab (its left column) and the Avatar
 * tab of the header's story dialog.
 */
const AvatarSkills: Component = () => {
  const gameState = getGameState();

  return (
    <aside class="avatar-column">
      <p class="rebirth-blob">Your projects and research have combined to produce measurable skills in this universe.</p>
      <h3>Skills</h3>
      <Show
        when={gameState.getVisibleSkills().length > 0}
        fallback={<p class="rebirth-blob">No skills yet.</p>}
      >
        <div class="skill-pills">
          <For each={gameState.getVisibleSkills()}>
            {(skillId) => (
              <Tooltip
                content={<div class="tooltip-description">{getSkill(skillId)?.description}</div>}
                placement="right"
              >
                <button class="skill-pill" type="button">
                  {getSkill(skillId)?.name ?? skillId}
                </button>
              </Tooltip>
            )}
          </For>
        </div>
      </Show>
    </aside>
  );
};

export default AvatarSkills;
