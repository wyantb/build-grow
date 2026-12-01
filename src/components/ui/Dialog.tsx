import { Show, createEffect, onCleanup } from 'solid-js';
import type { Component } from 'solid-js';
import type { JSX } from '@solidjs/web';

/**
 * A reusable modal dialog.
 *
 * Renders into a fixed overlay that covers the viewport, with a centered
 * panel. Clicking the overlay (outside the panel) or pressing Escape closes
 * it. The panel uses the `.dialog-*` CSS classes already shared by the city
 * center breakdowns, so every dialog looks the same.
 */
interface DialogProps {
  /** Whether the dialog is open. */
  open: boolean;
  /** Called when the dialog requests to close (overlay click or Escape). */
  onClose: () => void;
  /** The title shown in the header. */
  title: string;
  /** The dialog body. */
  children: JSX.Element;
  /**
   * An optional id for the panel element, so tests and a11y can find it.
   */
  panelId?: string;
}

const Dialog: Component<DialogProps> = (props) => {
  // Close on Escape. The effect only adds the listener while open, and
  // removes it on close or cleanup, so two dialogs do not both react.
  createEffect(
    () => props.open,
    (open) => {
      if (!open) return;

      const handler = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          props.onClose();
        }
      };

      document.addEventListener('keydown', handler);

      onCleanup(() => {
        document.removeEventListener('keydown', handler);
      });
    },
  );

  return (
    <Show when={props.open}>
      <div class="dialog-overlay" onClick={() => props.onClose()}>
        <div
          class="dialog-panel"
          id={props.panelId}
          onClick={(e) => e.stopPropagation()}
        >
          <div class="dialog-header">
            <h3>{props.title}</h3>
            <button
              class="dialog-close"
              onClick={() => props.onClose()}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          <div class="dialog-body">
            {props.children}
          </div>
        </div>
      </div>
    </Show>
  );
};

export default Dialog;
