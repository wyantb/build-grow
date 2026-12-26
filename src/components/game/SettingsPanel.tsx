import { For, createMemo, createSignal, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { JOBS } from '../../data/jobs.js';
import { useSettings } from '../../hooks/useSettings.js';
import {
  DEFAULT_TOOLTIP_DELAY,
  MAX_TOOLTIP_DELAY,
  MIN_TOOLTIP_DELAY,
  BREAKPOINTS,
  MOBILE_MAX_WIDTH,
  TABLET_MAX_WIDTH,
  RESOURCE_VIEW_MODES,
  RESOURCE_VIEW_LABELS,
  isResourceViewMode,
  COLOR_PALETTES,
  COLOR_PALETTE_LABELS,
  isColorPalette,
  FONT_CHOICES,
  FONT_CHOICE_LABELS,
  isFontChoice,
} from '../../data/settings.js';
import { AUTOSAVE_INTERVAL_MS, useSaveActions } from '../../hooks/useSaveSystem.js';
import { getGameState } from '../../hooks/useGameState.js';
import { formatDateTime } from '../../utils/formatDateTime.js';
import {
  BOOSTABLE_DISTRICTS,
  SHAMAN_ATTUNEMENT_MODES,
  isAttunementMode,
  isBoostableDistrict,
  parseBoostableDistrict,
} from '../../data/mana.js';

type SettingsTab = 'gameplay' | 'accessibility' | 'data';

const SETTINGS_TABS: ReadonlyArray<{ id: SettingsTab; label: string }> = [
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'data', label: 'Saves & Data' },
];

const BREAKPOINT_LABELS = {
  mobile: 'Mobile width',
  tablet: 'Tablet width',
  desktop: 'Desktop width',
} as const;

const SettingsPanel: Component = () => {
  const {
    settings, setTooltipDelay, resetSettings, saveOnExit, setSaveOnExit, resourceViews, setResourceView, newLoopDefaultJob, setNewLoopDefaultJob,
    colorPalette, setColorPalette, font, setFont,
  } = useSettings();
  const gameState = getGameState();
  const {
    lastSavedAt,
    saveStatus,
    autosaveSuspended,
    busy,
    saveNow,
    loadNow,
    exportToFile,
    importFromFile,
    deleteSave,
    hardReset,
  } = useSaveActions();

  // The draft holds what the user typed, so a partially typed value (e.g. "2")
  // does not fight the user while they are still editing it. It stays
  // undefined until they type, which lets the input fall back to the stored
  // setting.
  const [activeTab, setActiveTab] = createSignal<SettingsTab>('gameplay');

  const [draft, setDraft] = createSignal<string | undefined>(undefined);
  const [error, setError] = createSignal('');

  // The hard reset takes two clicks, so a stray click cannot throw the world
  // away. The first click arms it; the second one does it.
  const [resetArmed, setResetArmed] = createSignal(false);

  // Trimming the story log also takes two clicks, for the same reason.
  const [trimArmed, setTrimArmed] = createSignal(false);

  // The rebirth-entry cap draft, so a partially typed value does not fight
  // the user while they are still editing it.
  const [capDraft, setCapDraft] = createSignal<string | undefined>(undefined);

  /** The current story log, read reactively. */
  const storyLog = () => gameState.getStoryLog();

  /** How many rebirth entries are currently in the log. */
  const rebirthEntryCount = createMemo(
    () => storyLog().filter((e) => e.type === 'rebirth').length,
  );

  /** The configured cap, read reactively. */
  const rebirthCap = () => gameState.getStorySettings().maxRebirthEntries;

  /** Commit the cap draft to the engine when it is a valid positive integer. */
  const commitCap = (raw: string) => {
    setCapDraft(raw);
    const trimmed = raw.trim();
    const parsed = Number(trimmed);
    if (trimmed !== '' && Number.isFinite(parsed) && parsed >= 0 && Number.isInteger(parsed)) {
      gameState.setStorySettings({ maxRebirthEntries: parsed });
    }
  };

  /** Trim the rebirth entries to the last 10, keeping all story entries. */
  const doTrim = () => {
    gameState.trimRebirthLog(10);
    setTrimArmed(false);
  };

  // Read inside JSX, which is a tracking scope. Reading it in the component
  // body would trip Solid's STRICT_READ_UNTRACKED diagnostic.
  const storedDelay = (): number => settings().tooltipDelay;

  // The save time is shown in the player's own timezone, with the UTC
  // offset, so the reading says which zone it belongs to.
  const lastSavedLabel = createMemo(() => {
    const savedAt = lastSavedAt();

    return savedAt ? formatDateTime(savedAt) : 'Not saved yet';
  });

  const commit = (raw: string) => {
    setDraft(raw);

    const trimmed = raw.trim();

    if (trimmed === '') {
      setError('Enter a delay in milliseconds.');

      return;
    }

    const parsed = Number(trimmed);

    if (!Number.isFinite(parsed)) {
      setError('Enter a number of milliseconds.');

      return;
    }

    if (parsed < MIN_TOOLTIP_DELAY || parsed > MAX_TOOLTIP_DELAY) {
      setError(`Use a value between ${MIN_TOOLTIP_DELAY} and ${MAX_TOOLTIP_DELAY} ms.`);

      return;
    }

    setError('');
    setTooltipDelay(parsed);
  };

  const reset = () => {
    resetSettings();
    setDraft(undefined);
    setError('');
  };

  const armReset = () => {
    setResetArmed(true);
  };

  const confirmReset = () => {
    hardReset();
    setResetArmed(false);
  };

  return (
    <div class="settings-panel">
      <p class="settings-help">
        Preferences are saved to this browser and apply immediately.
      </p>

      <div class="faith-tabs">
        <For each={SETTINGS_TABS}>
          {(tab) => (
            <button
              class={`tab ${activeTab() === tab.id ? 'active' : ''}`}
              id={`settings-tab-${tab.id}`}
              type="button"
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          )}
        </For>
      </div>

      <Show when={activeTab() === 'accessibility'}>
      <div class="settings-section">
        <h3>Tabs</h3>

        <div class="settings-row">
          <label class="settings-label" for="short-tab-labels">
            Use shorter tab labels
          </label>
          <input
            id="short-tab-labels"
            class="settings-checkbox"
            type="checkbox"
            checked={gameState.getSettings().shortTabLabels}
            onChange={(event) => gameState.setShortTabLabels(event.currentTarget.checked)}
          />
        </div>

        <div class="settings-row">
          <label class="settings-label" for="resource-tab-icons">
            Show the resource icon on the resource tab
          </label>
          <input
            id="resource-tab-icons"
            class="settings-checkbox"
            type="checkbox"
            checked={gameState.getSettings().resourceTabIcons}
            onChange={(event) => gameState.setResourceTabIcons(event.currentTarget.checked)}
          />
        </div>

        {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
        <p class="settings-help">
          Shorter labels read Build for Buildings, Res for Research and CC for City Center, to make room for more tabs.
          With the icon on, the resource tab shows the resource's icon in place of its name.
        </p>
      </div>

      <div class="settings-section">
        <h3>Tooltips</h3>

        <div class="settings-row">
          <label class="settings-label" for="tooltip-delay">
            Tooltip delay
          </label>

          <div class="settings-input-group">
            <input
              id="tooltip-delay"
              class="settings-input"
              type="number"
              inputmode="numeric"
              min={MIN_TOOLTIP_DELAY}
              max={MAX_TOOLTIP_DELAY}
              step="10"
              value={draft() ?? storedDelay()}
              onInput={(event) => commit(event.currentTarget.value)}
              aria-describedby="tooltip-delay-help"
            />
            <span class="settings-unit">ms</span>
          </div>
        </div>

        <p id="tooltip-delay-help" class="settings-help">
          How long to wait before a tooltip appears when hovering or focusing.
          The default is {DEFAULT_TOOLTIP_DELAY} ms. Set it to 0 to show tooltips immediately.
        </p>

        <Show when={error()}>
          <p class="settings-error" role="alert">{error()}</p>
        </Show>

        <div class="settings-actions">
          <button class="settings-button" type="button" onClick={reset}>
            Reset to default
          </button>
        </div>
      </div>

      <div class="settings-section">
        <h3>Font</h3>

        <div class="settings-row">
          <label class="settings-label" for="font-choice">
            Interface font
          </label>
          <select
            id="font-choice"
            class="settings-select"
            value={font()}
            onChange={(event) => {
              const value = event.currentTarget.value;

              if (isFontChoice(value)) {
                setFont(value);
              }
            }}
          >
            <For each={FONT_CHOICES}>
              {(choice) => <option value={choice}>{FONT_CHOICE_LABELS[choice]}</option>}
            </For>
          </select>
        </div>

        <p class="settings-help">
          Atkinson Hyperlegible Next is a typeface designed by the Braille Institute for
          legibility, with letterforms that are easy to tell apart.
        </p>
      </div>

      <div class="settings-section">
        <h3>Colors</h3>

        <div class="settings-row">
          <label class="settings-label" for="color-palette">
            Positive and negative colors
          </label>
          <select
            id="color-palette"
            class="settings-select"
            value={colorPalette()}
            onChange={(event) => {
              const value = event.currentTarget.value;

              if (isColorPalette(value)) {
                setColorPalette(value);
              }
            }}
          >
            <For each={COLOR_PALETTES}>
              {(palette) => <option value={palette}>{COLOR_PALETTE_LABELS[palette]}</option>}
            </For>
          </select>
        </div>

        <p class="settings-help">
          Rates, shortages and warnings use green and red by default. The colorblind-safe
          palette uses blue and orange instead, for red/green color blindness.
        </p>
      </div>

      </Show>

      <Show when={activeTab() === 'gameplay'}>
      <div class="settings-section">
        <h3>Jobs</h3>

        <div class="settings-row">
          <label class="settings-label" for="new-loop-default-job">
            Default job on a new loop
          </label>
          <select
            id="new-loop-default-job"
            class="settings-select"
            value={newLoopDefaultJob()}
            onChange={(event) => setNewLoopDefaultJob(event.currentTarget.value)}
          >
            <For each={Object.values(JOBS).filter((job) => job.canDefault)}>
              {(job) => <option value={job.id}>{job.name}</option>}
            </For>
          </select>
        </div>

        <p class="settings-help">
          Where people with no other job go when a new loop or a fresh start begins.
        </p>
      </div>

      <div class="settings-section">
        <h3>Resource View</h3>

        <p class="settings-help">
          Which resource view each screen width uses. The width alone decides, so resizing the
          window switches views.
        </p>

        <For each={BREAKPOINTS}>
          {(breakpoint) => (
            <div class="settings-row">
              <label class="settings-label" for={`resource-view-${breakpoint}`}>
                {BREAKPOINT_LABELS[breakpoint]}
              </label>
              <select
                id={`resource-view-${breakpoint}`}
                class="settings-select"
                value={resourceViews()[breakpoint]}
                onChange={(event) => {
                  const mode = event.currentTarget.value;

                  if (isResourceViewMode(mode)) {
                    setResourceView(breakpoint, mode);
                  }
                }}
              >
                <For each={RESOURCE_VIEW_MODES}>
                  {(mode) => <option value={mode}>{RESOURCE_VIEW_LABELS[mode]}</option>}
                </For>
              </select>
            </div>
          )}
        </For>

        <p class="settings-help">
          Mobile is up to {MOBILE_MAX_WIDTH}px wide, tablet up to {TABLET_MAX_WIDTH}px, and desktop
          is wider. On mobile a tapped resource opens as a dialog instead of switching tabs.
        </p>
      </div>

      <Show when={gameState.hasResearchQueue()}>
        <div class="settings-section">
          <h3>Research Queue</h3>

          <div class="settings-row">
            <label class="settings-label" for="research-queue-any-order">
              Research in any order
            </label>
            <input
              id="research-queue-any-order"
              class="settings-checkbox"
              type="checkbox"
              checked={gameState.getResearchQueueAnyOrder()}
              onChange={(event) => gameState.setResearchQueueAnyOrder(event.currentTarget.checked)}
            />
          </div>

          <p class="settings-help">
            Off, queued research is bought strictly in queue order, so a tech waits for the ones
            queued ahead of it. On, any queued tech whose costs are met is bought right away, whatever its place.
          </p>
        </div>
      </Show>

      <Show when={gameState.hasBuildingQueue()}>
        <div class="settings-section">
          <h3>Building Queue</h3>

          <div class="settings-row">
            <label class="settings-label" for="building-queue-any-order">
              Build in any order
            </label>
            <input
              id="building-queue-any-order"
              class="settings-checkbox"
              type="checkbox"
              checked={gameState.getBuildingQueueAnyOrder()}
              onChange={(event) => gameState.setBuildingQueueAnyOrder(event.currentTarget.checked)}
            />
          </div>

          {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
          <p class="settings-help">
            Off, queued buildings are built strictly in queue order, so a building waits for the ones
            queued ahead of it. On, any queued building whose costs are met is built right away, whatever its place.
          </p>
        </div>
      </Show>

      <Show when={gameState.hasSkill('mana_instinct')}>
        <div class="settings-section">
          <h3>Shaman Prioritization</h3>

          <p class="settings-help">
            Shamans boost the district that would produce the largest share of the chosen
            monument's next 1% progress chunk.
          </p>

          <div class="settings-row">
            <label class="settings-label" for="shaman-attunement-mode">
              Prioritization
            </label>
            <select
              id="shaman-attunement-mode"
              class="settings-select"
              value={gameState.getShamanAttunement().mode}
              onChange={(event) => {
                const mode = event.currentTarget.value;

                if (isAttunementMode(mode)) {
                  gameState.setShamanAttunement({ mode });
                }
              }}
            >
              <For each={SHAMAN_ATTUNEMENT_MODES}>
                {(mode) => <option value={mode.id}>{mode.label}</option>}
              </For>
            </select>
          </div>

          <div class="settings-row">
            <label class="settings-label" for="shaman-fallback-district">
              When no monument is being built, boost:
            </label>
            <select
              id="shaman-fallback-district"
              class="settings-select"
              value={gameState.getShamanAttunement().fallbackDistrict}
              onChange={(event) => {
                const fallbackDistrict = event.currentTarget.value;

                if (isBoostableDistrict(fallbackDistrict)) {
                  gameState.setShamanAttunement({ fallbackDistrict });
                }
              }}
            >
              <For each={BOOSTABLE_DISTRICTS}>
                {(district) => <option value={district}>{district}</option>}
              </For>
            </select>
          </div>

          <div class="settings-row">
            <label class="settings-label" for="shaman-next-loop-fallback">
              At the start of the next loop, boost:
            </label>
            <select
              id="shaman-next-loop-fallback"
              class="settings-select"
              value={gameState.getShamanAttunement().nextLoopFallbackDistrict ?? ''}
              onChange={(event) => {
                const value = event.currentTarget.value;
                const district = value === '' ? undefined : parseBoostableDistrict(value);

                gameState.setShamanAttunement({ nextLoopFallbackDistrict: district });
              }}
            >
              <option value="">Keep this loop's choice</option>
              <For each={BOOSTABLE_DISTRICTS}>
                {(district) => <option value={district}>{district}</option>}
              </For>
            </select>
          </div>

          <p class="settings-help">
            A monument counts as being built once its first step is paid, while its build is
            switched on. The boost only moves to a new district when that district leads the
            current one by 10% or more.
          </p>
          <p class="settings-help">
            "At the start of the next loop" resets the fallback above to the chosen district when
            a new loop begins, so a mid-loop switch does not carry over. "Keep this loop's choice"
            carries the fallback across loops.
          </p>
        </div>
      </Show>

      </Show>

      <Show when={activeTab() === 'data'}>
      <div class="settings-section">
        <h3>Data</h3>

        <p class="settings-help">
          The game saves itself to this browser every {AUTOSAVE_INTERVAL_MS / 1000} seconds.
          You can also save by hand, move a game between browsers with a file, or start over.
        </p>

        <div class="settings-row">
          <label class="settings-label" for="save-on-exit">
            Save on close or refresh
          </label>
          <input
            id="save-on-exit"
            class="settings-checkbox"
            type="checkbox"
            checked={saveOnExit()}
            onChange={(event) => setSaveOnExit(event.currentTarget.checked)}
          />
        </div>

        <p class="settings-help">
          When on, the game attempts a save the moment before the tab is closed or refreshed, so a
          session that ends between two autosaves loses less time. Turn it off to keep
          the world exactly as the last autosave left it.
        </p>

        <div class="settings-row">
          <span class="settings-label">Last saved</span>
          <span class="settings-value">{lastSavedLabel()}</span>
        </div>

        <div class="settings-actions">
          <button
            class="settings-button"
            type="button"
            disabled={busy()}
            onClick={() => void saveNow()}
          >
            Save now
          </button>

          <button
            class="settings-button"
            type="button"
            disabled={busy()}
            onClick={() => void loadNow()}
          >
            Load saved game
          </button>

          <button
            class="settings-button"
            type="button"
            disabled={busy()}
            onClick={() => void exportToFile()}
          >
            Export to file
          </button>

          <label class={{ 'settings-button': true, 'settings-file-button': true, 'settings-button-disabled': busy() }}>
            Import from file
            <input
              id="save-file-input"
              class="settings-file-input"
              type="file"
              accept=".gz,.json,application/gzip,application/json"
              disabled={busy()}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];

                if (file) {
                  void importFromFile(file);
                }

                event.currentTarget.value = '';
              }}
            />
          </label>

          <button class="settings-button settings-button-danger" type="button" onClick={deleteSave}>
            Delete saved game
          </button>
        </div>

        <Show when={saveStatus()}>
          {(status) => (
            <p
              class={`settings-status settings-status-${status().kind}`}
              role="status"
            >
              {status().text}
            </p>
          )}
        </Show>

        <p class="settings-help">
          Loading a saved game replaces the world you are playing now. Exporting writes a
          compressed file you can keep or move to another browser; importing reads it back.
        </p>
      </div>

      <div class="settings-section">
        <h3>Story log</h3>

        <p class="settings-help">
          The story history grows with every loop. Loop entries are capped to keep the
          save from growing without end; story entries are always kept.
        </p>

        <div class="settings-row">
          <span class="settings-label">Loop entries</span>
          <span class="settings-value">{rebirthEntryCount()} / {rebirthCap()}</span>
        </div>

        <div class="settings-row">
          <label class="settings-label" for="story-rebirth-cap">
            Loop entry cap
          </label>
          <div class="settings-input-group">
            <input
              id="story-rebirth-cap"
              class="settings-input"
              type="number"
              inputmode="numeric"
              min={0}
              step={10}
              value={capDraft() ?? rebirthCap()}
              onInput={(event) => commitCap(event.currentTarget.value)}
            />
            <span class="settings-unit">entries</span>
          </div>
        </div>

        <Show
          when={trimArmed()}
          fallback={
            <div class="settings-actions">
              <button
                class="settings-button settings-button-danger"
                type="button"
                disabled={rebirthEntryCount() <= 10}
                onClick={() => setTrimArmed(true)}
              >
                Trim to last 10 loop entries
              </button>
            </div>
          }
        >
          <div class="settings-actions">
            <button
              class="settings-button settings-button-danger"
              type="button"
              onClick={doTrim}
            >
              Really trim?
            </button>

            <button
              class="settings-button"
              type="button"
              onClick={() => setTrimArmed(false)}
            >
              Cancel
            </button>
          </div>
        </Show>

        <div class="settings-actions">
          <button
            class="settings-button"
            type="button"
            onClick={() => gameState.restoreStoryHints()}
          >
            Restore all hints
          </button>
        </div>

        <p class="settings-help">
          Trimming keeps the 10 most recent loop entries and all story entries, discarding
          older loop records. Lowering the cap takes effect immediately.
        </p>
      </div>

      <div class="settings-section">
        <h3>Hard reset</h3>

        <p class="settings-help">
          Start the world over from nothing. The saved game is kept, so you can load it back
          if you change your mind.
        </p>

        <Show
          when={resetArmed()}
          fallback={
            <div class="settings-actions">
              <button
                class="settings-button settings-button-danger"
                type="button"
                onClick={armReset}
              >
                Hard reset
              </button>
            </div>
          }
        >
          <div class="settings-actions">
            <button
              class="settings-button settings-button-danger"
              type="button"
              onClick={confirmReset}
            >
              Really hard reset?
            </button>

            <button
              class="settings-button"
              type="button"
              onClick={() => setResetArmed(false)}
            >
              Cancel
            </button>
          </div>

          <p class="settings-help">
            This empties the world you are playing. The saved game stays in this browser
            until you save over it.
          </p>
        </Show>

        <Show when={autosaveSuspended()}>
          <p class="settings-status settings-status-warning" role="status">
            The autosave is on hold until you save or load by hand.
          </p>
        </Show>
      </div>
      </Show>
    </div>
  );
};

export default SettingsPanel;
