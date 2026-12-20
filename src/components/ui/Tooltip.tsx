import { createSignal, onCleanup, Show } from 'solid-js';
import type { Component } from 'solid-js';
import { Portal } from '@solidjs/web';
import type { JSX } from '@solidjs/web';
import { getTooltipDelay } from '../../hooks/useSettings.js';

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps {
  /** Tooltip text. */
  content: JSX.Element;
  /** Preferred side. The tooltip flips when it would overflow the viewport. */
  placement?: TooltipPlacement;
  /** Extra class on the trigger wrapper. */
  class?: string;
  /** The element the tooltip describes. */
  children: JSX.Element;
}

interface Position {
  top: number;
  left: number;
  placement: TooltipPlacement;
}

const GAP = 8;
const EDGE_PADDING = 8;

/** How long a touch must be held before the tooltip reveals itself. */
const LONG_PRESS_MS = 500;
/**
 * Hover stays suppressed for this long after a touch ends, to swallow the
 * synthetic mouse events a tap dispatches after `touchend`.
 */
const TOUCH_HOVER_SUPPRESS_MS = 800;

/**
 * A tooltip that appears after the configured delay and follows its trigger.
 *
 * On a touch screen there is no hover, so a long press takes its place: the
 * default long-press behaviour (selection callout, context menu) is
 * suppressed and the tooltip is shown instead. A long-press tooltip is
 * "sticky" — it stays open until the next tap or scroll, so it can be read
 * without holding the finger down.
 *
 * The delay is app-wide and user-configurable, so a pending timer is
 * restarted when the delay changes while the pointer is still hovering.
 */
const Tooltip: Component<TooltipProps> = (props) => {
  const [open, setOpen] = createSignal(false);
  const [position, setPosition] = createSignal<Position>({ top: 0, left: 0, placement: 'top' });

  let trigger: HTMLSpanElement | undefined;
  let bubble: HTMLDivElement | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let measureTimer: ReturnType<typeof setTimeout> | undefined;
  let longPressTimer: ReturnType<typeof setTimeout> | undefined;
  let touchResetTimer: ReturnType<typeof setTimeout> | undefined;
  // True while a long-press tooltip is open; such a tooltip ignores the
  // hover/focus hide paths and is closed only by `dismissLongPress`.
  let longPressed = false;
  // True from a touch press until a short grace period after it ends, so
  // the synthetic mouse events of a tap do not trigger a hover tooltip.
  let touchActive = false;

  const clearTimers = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    if (measureTimer !== undefined) {
      clearTimeout(measureTimer);
      measureTimer = undefined;
    }
  };

  const clearLongPress = () => {
    if (longPressTimer !== undefined) {
      clearTimeout(longPressTimer);
      longPressTimer = undefined;
    }
  };

  /**
   * The trigger wrapper uses `display: contents`, so it has no box of its
   * own. A Range over its contents yields the real anchor rectangle.
   */
  const anchorRect = (): DOMRect | null => {
    if (!trigger) {
      return null;
    }

    const range = document.createRange();
    range.selectNodeContents(trigger);

    const rect = range.getBoundingClientRect();

    return rect.width === 0 && rect.height === 0 ? null : rect;
  };

  const place = () => {
    if (!bubble) {
      return;
    }

    const anchor = anchorRect();

    if (!anchor) {
      return;
    }

    const size = bubble.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    const preferred = props.placement ?? 'top';
    const opposite: Record<TooltipPlacement, TooltipPlacement> = {
      top: 'bottom',
      bottom: 'top',
      left: 'right',
      right: 'left',
    };

    const fits: Record<TooltipPlacement, boolean> = {
      top: anchor.top - size.height - GAP >= EDGE_PADDING,
      bottom: anchor.bottom + size.height + GAP <= viewportHeight - EDGE_PADDING,
      left: anchor.left - size.width - GAP >= EDGE_PADDING,
      right: anchor.right + size.width + GAP <= viewportWidth - EDGE_PADDING,
    };

    // Flip to the opposite side when the preferred side does not fit.
    let placement = preferred;
    if (!fits[preferred] && fits[opposite[preferred]]) {
      placement = opposite[preferred];
    }

    let top: number;
    let left: number;

    if (placement === 'top' || placement === 'bottom') {
      top = placement === 'top' ? anchor.top - size.height - GAP : anchor.bottom + GAP;
      left = anchor.left + (anchor.width / 2) - (size.width / 2);
    } else {
      top = anchor.top + (anchor.height / 2) - (size.height / 2);
      left = placement === 'left' ? anchor.left - size.width - GAP : anchor.right + GAP;
    }

    // Keep the bubble inside the viewport.
    left = Math.min(Math.max(left, EDGE_PADDING), Math.max(EDGE_PADDING, viewportWidth - size.width - EDGE_PADDING));
    top = Math.min(Math.max(top, EDGE_PADDING), Math.max(EDGE_PADDING, viewportHeight - size.height - EDGE_PADDING));

    setPosition({ top, left, placement });
  };

  const show = () => {
    // A long-press tooltip is sticky: hover does not open a second one,
    // and a touch suppresses hover entirely until it has settled.
    if (longPressed || touchActive) {
      return;
    }

    clearTimers();
    timer = setTimeout(() => {
      setOpen(true);
      // Measure once the bubble is in the DOM.
      measureTimer = setTimeout(place, 0);
      window.addEventListener('scroll', reposition, true);
      window.addEventListener('resize', reposition);
    }, getTooltipDelay());
  };

  const hide = () => {
    // Keep a sticky long-press tooltip open; it closes only on dismiss.
    if (longPressed) {
      return;
    }

    clearTimers();
    setOpen(false);
    stopTracking();
  };

  const stopTracking = () => {
    window.removeEventListener('scroll', reposition, true);
    window.removeEventListener('resize', reposition);
  };

  const reposition = () => {
    if (open()) {
      place();
    }
  };

  /**
   * Reveal the tooltip now, as a long-press result, and mark it sticky.
   * Unlike the hover path, it ignores the configured delay so a held
   * finger feels immediate.
   */
  const showLongPress = () => {
    longPressed = true;
    clearTimers();
    setOpen(true);
    measureTimer = setTimeout(place, 0);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    // The next pointerdown anywhere dismisses the sticky tooltip. This is
    // attached in the capture phase after the current press, so it fires on
    // the *next* tap, not the one that opened it.
    document.addEventListener('pointerdown', dismissLongPress, true);
  };

  /**
   * Close a sticky long-press tooltip. Called on a subsequent pointerdown
   * anywhere or on scroll, so the player can dismiss it with another tap.
   */
  const dismissLongPress = () => {
    if (!longPressed) {
      return;
    }

    longPressed = false;
    clearTimers();
    setOpen(false);
    stopTracking();
    document.removeEventListener('pointerdown', dismissLongPress, true);
  };

  const startTouchLongPress = (event: PointerEvent) => {
    if (event.pointerType !== 'touch') {
      return;
    }

    touchActive = true;
    clearLongPress();

    longPressTimer = setTimeout(() => {
      // The native long-press callout is suppressed by CSS
      // (-webkit-touch-callout: none); here we only reveal the tooltip.
      showLongPress();
    }, LONG_PRESS_MS);
  };

  const endTouch = () => {
    clearLongPress();

    // A sticky long-press tooltip stays open; it is dismissed by the next
    // tap, not by lifting the finger.
    if (longPressed) {
      return;
    }

    // Keep hover suppressed through the synthetic mouse events a tap
    // dispatches after touchend, so a tap does not flash a hover tooltip.
    touchResetTimer = setTimeout(() => {
      touchActive = false;
    }, TOUCH_HOVER_SUPPRESS_MS);
  };

  // The trigger is `display: contents`, which has no box, and Firefox does
  // not dispatch `mouseenter`/`mouseleave` on a boxless element. The
  // bubbling `mouseover`/`mouseout` pair reaches it from its children in
  // every browser; the related target tells a move between children (still
  // inside) from a real enter or leave.
  const enterTrigger = (event: MouseEvent) => {
    if (!(event.relatedTarget instanceof Node && trigger?.contains(event.relatedTarget))) {
      show();
    }
  };

  const leaveTrigger = (event: MouseEvent) => {
    if (!(event.relatedTarget instanceof Node && trigger?.contains(event.relatedTarget))) {
      hide();
    }
  };

  onCleanup(() => {
    clearTimers();
    clearLongPress();
    if (touchResetTimer !== undefined) {
      clearTimeout(touchResetTimer);
      touchResetTimer = undefined;
    }
    document.removeEventListener('pointerdown', dismissLongPress, true);
    stopTracking();
  });

  return (
    <span
      ref={trigger}
      class={`tooltip-trigger ${props.class ?? ''}`}
      onMouseOver={enterTrigger}
      onMouseOut={leaveTrigger}
      onFocusIn={show}
      onFocusOut={hide}
      onPointerDown={(event) => {
        // A touch begins a potential long press; a mouse press just hides
        // any hover tooltip, as before.
        if (event.pointerType === 'touch') {
          startTouchLongPress(event);
        } else {
          hide();
        }
      }}
      onPointerUp={endTouch}
      onPointerLeave={endTouch}
      onPointerCancel={endTouch}
      // Suppress the context menu the browser raises on a long press, so
      // the long-press tooltip is the only thing that appears.
      onContextMenu={(event) => {
        if (touchActive || longPressed) {
          event.preventDefault();
        }
      }}
      >
      {props.children}
      <Show when={open()}>
        <Portal>
          <div
            ref={bubble}
            class={`tooltip tooltip-${position().placement}`}
            role="tooltip"
            style={{ top: `${position().top}px`, left: `${position().left}px` }}
          >
            {props.content}
          </div>
        </Portal>
      </Show>
    </span>
  );
};

export default Tooltip;
