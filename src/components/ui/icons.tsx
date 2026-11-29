import type { JSX } from '@solidjs/web';

export interface IconProps {
  /** Width and height in pixels. */
  size?: number;
  /** Accessible name. Without one the icon is hidden from screen readers. */
  title?: string;
  class?: string;
}

/**
 * A grip of dots, the usual sign for "drag me".
 *
 * It is drawn with a plain SVG so it takes the color of the text around it
 * and needs no extra asset.
 */
export const DragHandleIcon = (props: IconProps): JSX.Element => {
  const size = () => props.size ?? 16;

  return (
    <svg
      class={props.class}
      width={size()}
      height={size()}
      viewBox="0 0 10 16"
      fill="currentColor"
      aria-hidden={props.title ? undefined : 'true'}
      role={props.title ? 'img' : undefined}
      >
      {props.title ? <title>{props.title}</title> : null}
      <circle cx="2" cy="3" r="1.4" />
      <circle cx="8" cy="3" r="1.4" />
      <circle cx="2" cy="8" r="1.4" />
      <circle cx="8" cy="8" r="1.4" />
      <circle cx="2" cy="13" r="1.4" />
      <circle cx="8" cy="13" r="1.4" />
    </svg>
  );
};

/**
 * A closed padlock, the sign for "capped / storage full".
 *
 * Drawn with a plain SVG so it takes the color of the text around it and
 * needs no extra asset.
 */
export const StorageFullIcon = (props: IconProps): JSX.Element => {
  const size = () => props.size ?? 12;

  return (
    <svg
      class={props.class}
      width={size()}
      height={size()}
      viewBox="0 0 12 14"
      aria-hidden={props.title ? undefined : 'true'}
      role={props.title ? 'img' : undefined}
      >
      {props.title ? <title>{props.title}</title> : null}
      <path
        d="M3 6.5 V4 a3 3 0 0 1 6 0 V6.5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.4"
        stroke-linecap="round"
      />
      <rect x="1.5" y="6.5" width="9" height="6" rx="1.2" fill="currentColor" />
    </svg>
  );
};
