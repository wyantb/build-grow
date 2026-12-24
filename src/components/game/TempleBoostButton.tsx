import { For, Show, createSignal, onCleanup } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import { isJobTempleBoostable } from '../../systems/engineLogic.js';
import type { TempleBoostSlot } from '../../systems/engineLogic.js';
import { JOBS } from '../../data/jobs.js';
import { getCurrentBreakpoint } from '../../hooks/useBreakpoint.js';
import Tooltip from '../ui/Tooltip.js';

/** A monument name shortened for the slot list: "Temple of the Grand Forge" reads as "Grand Forge". */
const shortName = (name: string): string => name.replace(/^(Temple|Monument) of the /, '');

/** One option's label: `Forge - 1.24x - Paper Maker`. */
const slotLabel = (slot: TempleBoostSlot): string =>
  `${shortName(slot.name)} - ${slot.factor.toFixed(2)}x - ${slot.jobId ? `${JOBS[slot.jobId]?.name ?? slot.jobId}${slot.locked ? ' (locked)' : ''}` : 'Unassigned'}`;

/**
 * The Temple Boost cell of a job row: a select-style button naming the temple
 * slot this job holds with its factor (`None` when it has none), and a dropdown of every temple boost slot. Picking a slot moves it
 * to this job; picking the slot this job holds unassigns it. A job with no
 * production of its own (a pure booster) lists one disabled "Cannot be
 * boosted" item. See `game_design/monuments.md`, "Temple Boost".
 */
const TempleBoostButton: Component<{ jobId: string }> = (props) => {
  const gameState = getGameState();
  const [open, setOpen] = createSignal(false);
  let rootRef: HTMLDivElement | undefined;

  const onDocPointer = (e: PointerEvent) => {
    if (open() && rootRef && !rootRef.contains(e.target as Node)) {setOpen(false);}
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {setOpen(false);}
  };
  document.addEventListener('pointerdown', onDocPointer);
  document.addEventListener('keydown', onKey);
  onCleanup(() => {
    document.removeEventListener('pointerdown', onDocPointer);
    document.removeEventListener('keydown', onKey);
  });

  const boost = () => gameState.getJobTempleBoost(props.jobId);
  const mobileLayout = () => getCurrentBreakpoint() === 'mobile';
  const boostable = () => isJobTempleBoostable(props.jobId);
  // The slot this job holds, so the button can name its temple.
  const heldSlot = () => gameState.getTempleBoostSlots().find((s) => s.jobId === props.jobId);
  const buttonLabel = () => {
    // The mobile button is a compact "B": gold when the job holds a boost.
    if (getCurrentBreakpoint() === 'mobile') {return 'B';}
    if (!boostable()) {return 'n/a';}
    const held = heldSlot();

    return held ? `${shortName(held.name)} ${held.factor.toFixed(2)}x` : 'None';
  };

  const pick = (slot: TempleBoostSlot) => {
    gameState.setTempleBoost(slot.monumentId, slot.slot, slot.jobId === props.jobId ? null : props.jobId);
    setOpen(false);
  };

  return (
    <div class={`temple-boost${getCurrentBreakpoint() === 'mobile' ? ' temple-boost-mobile' : ''}`} ref={rootRef}>
      <Tooltip content="Temple Boost: give this job one of your temples' boost slots." placement="top">
        <button
          type="button"
          class={`job-btn temple-boost-btn${boost() > 1 || (mobileLayout() && heldSlot()) ? ' temple-boost-active' : ''}${boostable() ? '' : ' temple-boost-na'}`}
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="true"
          aria-expanded={open() ? 'true' : 'false'}
          aria-label="Temple Boost"
        >
          <span class="temple-boost-label">{buttonLabel()}</span>
          <span class="temple-boost-caret" aria-hidden="true">{'\u25BE'}</span>
        </button>
      </Tooltip>
      <Show when={open()}>
        <div class="temple-boost-dropdown" role="menu">
          <Show
            when={boostable()}
            fallback={<div class="temple-boost-option temple-boost-disabled">Cannot be boosted</div>}
          >
            <Show
              when={gameState.getTempleBoostSlots().length > 0}
              fallback={<div class="temple-boost-option temple-boost-disabled">No temple boost slots yet</div>}
            >
              <For each={gameState.getTempleBoostSlots()} keyed={(s) => `${s.monumentId}:${s.slot}`}>
                {(slot) => (
                  <button
                    type="button"
                    role="menuitem"
                    class={`temple-boost-option${slot().jobId === props.jobId ? ' temple-boost-current' : ''}`}
                    onClick={() => pick(slot())}
                  >
                    {slotLabel(slot())}
                  </button>
                )}
              </For>
            </Show>
          </Show>
        </div>
      </Show>
    </div>
  );
};

export default TempleBoostButton;
