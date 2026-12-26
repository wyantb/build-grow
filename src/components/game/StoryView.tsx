import { For, Show, createSignal, createMemo, onSettled } from 'solid-js';
import type { Component } from 'solid-js';
import { getGameState } from '../../hooks/useGameState.js';
import type { StoryLogEntry } from '../../types/worldState.js';
import { getStoryHint, SKILL_ENTRY_ID_PREFIX } from '../../data/story.js';
import { getChallenge } from '../../data/challenges.js';
import { formatCalendarDateLong, formatLoopLabel } from '../../systems/calendar.js';
import { getSkill } from '../../data/skills.js';
import Dialog from '../ui/Dialog.js';
import Tooltip from '../ui/Tooltip.js';

/**
 * The story history view.
 *
 * Shows the story log with the most recent entry on top. Text-only entries
 * render as plain lines; rebirth entries are clickable and open a second
 * dialog with the run's stats snapshot.
 *
 * Used in two places: as the body of the header's "Story History" dialog,
 * and embedded in the rebirth view's Avatar tab. When `embedded` is true
 * the list renders inline (no outer dialog); the stats sub-dialog still
 * pops over everything.
 */
interface StoryViewProps {
  /** Render inline instead of inside a dialog shell. */
  embedded?: boolean;
}

const StoryView: Component<StoryViewProps> = (props) => {
  const gameState = getGameState();
  const [selectedEntry, setSelectedEntry] = createSignal<StoryLogEntry | null>(null);

  const entries = createMemo(() => gameState.getStoryLog());

  // Opening the story dialog or landing on the rebirth Avatar tab counts as
  // seeing every entry, so mark them all read. The component is mounted
  // fresh each time either view opens (the dialog renders StoryView only
  // while open; the rebirth view mounts it on the Avatar tab).
  onSettled(() => gameState.markAllStoryRead());

  const closeStats = () => setSelectedEntry(null);

  /** The stats rows for the selected rebirth entry. */
  const statsRows = createMemo(() => {
    const entry = selectedEntry();
    if (!entry?.stats) return [];

    const s = entry.stats;

    const rows: { label: string; value: string | number }[] = [
      { label: 'Peak population', value: s.peakPopulation },
      { label: 'Game-days this run', value: s.gameDays },
      { label: 'Cumulative game-days', value: s.cumulativeGameDays },
    ];

    if (s.cumulativeFaithPower !== undefined) {
      rows.push({ label: 'Faith Power earned (all loops)', value: s.cumulativeFaithPower });
    }

    if (s.weightedAvgStatTotal !== undefined) {
      rows.push({
        label: 'Weighted avg stat total',
        value: Math.round(s.weightedAvgStatTotal * 10) / 10,
      });
    }

    if (s.speciesInVillage && s.speciesInVillage.length > 0) {
      rows.push({ label: 'Species in village', value: s.speciesInVillage.join(', ') });
    }

    if (s.challenge) {
      rows.push({ label: 'Challenge', value: getChallenge(s.challenge)?.name ?? s.challenge });
    }

    if (s.challengesCompleted && s.challengesCompleted.length > 0) {
      rows.push({
        label: 'Challenge completed',
        value: s.challengesCompleted.map((id) => getChallenge(id)?.name ?? id).join(', '),
      });
    }

    return rows;
  });

  /** The entry list, rendered the same way in both modes. */
  const List: Component = () => (
    <div class="story-list" role="log" aria-label="Story history">
      <For each={entries()} fallback={<p class="story-empty">No story yet.</p>}>
        {(entry) => (
          <div
            class={`story-entry story-entry-${entry.type}${entry.type === 'rebirth' ? ' story-entry-clickable' : ''}`}
            role="listitem"
            tabindex={entry.type === 'rebirth' ? 0 : undefined}
            onClick={() => entry.type === 'rebirth' && setSelectedEntry(entry)}
            onKeyDown={(e) => {
              if (entry.type === 'rebirth' && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                setSelectedEntry(entry);
              }
            }}
          >
            <Show
              when={entry.type === 'skill' && getSkill(entry.id.slice(SKILL_ENTRY_ID_PREFIX.length))}
              fallback={<div class="story-entry-text">{entry.text}</div>}
            >
              {(skill) => (
                <Tooltip content={skill().description} placement="top">
                  <div class="story-entry-text" tabindex={0}>{entry.text}</div>
                </Tooltip>
              )}
            </Show>
            <Show when={entry.type === 'story' && getStoryHint(entry.id) && !gameState.isStoryHintDismissed(entry.id)}>
              <div class="story-entry-text story-entry-hintbox">
                {'\n\n'}{getStoryHint(entry.id)}
                <button
                  class="story-hint-close"
                  type="button"
                  aria-label="Dismiss hint"
                  onClick={(e) => {
                    e.stopPropagation();
                    gameState.dismissStoryHint(entry.id);
                  }}
                >
                  ×
                </button>
              </div>
            </Show>
            <div class="story-entry-date">{entry.stats?.challenge ? `${getChallenge(entry.stats.challenge)?.shortName ?? entry.stats.challenge} || ` : ''}{formatCalendarDateLong(entry.gameTime)}{entry.rebirthNumber !== undefined ? ` || ${formatLoopLabel(entry.type === 'rebirth' ? entry.rebirthNumber - 1 : entry.rebirthNumber)}` : ''}</div>
            <Show when={entry.type === 'rebirth'}>
              <span class="story-entry-hint" aria-hidden="true">Tap for stats</span>
            </Show>
          </div>
        )}
      </For>
    </div>
  );

  // The list is shared by both modes. The embedded mode renders it inline
  // (for the rebirth Avatar tab); the dialog mode wraps it in a scrollable
  // pane (for the header Story History button). The stats sub-dialog is
  // shared by both.
  return (
    <>
      <Show
        when={props.embedded}
        fallback={<div class="story-scroll"><List /></div>}
      >
        <List />
      </Show>

      <Dialog
        open={selectedEntry() !== null}
        onClose={closeStats}
        title="Loop Stats"
      >
        <Show when={selectedEntry()?.stats}>
          <div class="story-stats-text">{selectedEntry()?.text}</div>
          <div class="dialog-divider" />
          <For each={statsRows()}>
            {(row) => (
              <div class="dialog-row">
                <span class="dialog-label">{row.label}</span>
                <span class="dialog-value">{row.value}</span>
              </div>
            )}
          </For>
        </Show>
      </Dialog>
    </>
  );
};

export default StoryView;
