import type { JSX } from '@solidjs/web';
import GameIcon from './GameIcon.js';
import { UI_ICONS } from '../../data/icons.js';

export interface IconProps {
  /** Width and height in pixels. */
  size?: number;
  /** Accessible name. Without one the icon is hidden from screen readers. */
  title?: string;
  class?: string;
}

/**
 * The interface icons are game-icons.net icons (ids in `UI_ICONS`), drawn
 * with `GameIcon` so they take the color of the text around them.
 */

/** The usual sign for "drag me". */
export const DragHandleIcon = (props: IconProps): JSX.Element => (
  <GameIcon icon={UI_ICONS.dragHandle} size={props.size ?? 16} class={props.class} title={props.title} />
);

/** A warning sign, the sign for "attention". */
export const WarningIcon = (props: IconProps): JSX.Element => (
  <GameIcon icon={UI_ICONS.warning} size={props.size ?? 14} class={props.class} title={props.title} />
);

/** A wrench, the sign for "configure this". */
export const WrenchIcon = (props: IconProps): JSX.Element => (
  <GameIcon icon={UI_ICONS.configure} size={props.size ?? 16} class={props.class} title={props.title} />
);
