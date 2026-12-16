import { For } from 'solid-js';
import type { Component } from 'solid-js';
import { KEYBINDINGS } from '../../data/keybindings.js';

/**
 * The dialog's Controls tab: every keyboard shortcut, read from the same
 * catalog the key handlers' maps live beside. Shortcuts are ignored while a
 * text field has focus.
 */
const ControlsView: Component = () => (
  <div class="controls-view">
    <h3>Keybindings</h3>
    <ul class="controls-list">
      <For each={KEYBINDINGS}>
        {(binding) => (
          <li class="controls-row">
            <span class="controls-keys">
              <For each={binding.keys}>
                {(key, index) => (
                  <>
                    {index() > 0 ? ' / ' : ''}
                    <kbd>{key}</kbd>
                  </>
                )}
              </For>
            </span>
            <span class="controls-description">{binding.description}</span>
          </li>
        )}
      </For>
    </ul>
  </div>
);

export default ControlsView;
