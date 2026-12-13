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

/**
 * A triangle with an exclamation mark, the usual sign for "attention".
 *
 * Drawn with a plain SVG so it takes the color of the text around it and
 * needs no extra asset.
 */
export const WarningIcon = (props: IconProps): JSX.Element => {
  const size = () => props.size ?? 12;

  return (
    <svg
      class={props.class}
      width={size()}
      height={size()}
      viewBox="0 0 12 12"
      aria-hidden={props.title ? undefined : 'true'}
      role={props.title ? 'img' : undefined}
      >
      {props.title ? <title>{props.title}</title> : null}
      <path d="M6 1 L11.5 11 H0.5 Z" fill="currentColor" />
      <line x1="6" y1="4.2" x2="6" y2="7.2" stroke="#1a1a1a" stroke-width="1.3" stroke-linecap="round" />
      <circle cx="6" cy="9.1" r="0.75" fill="#1a1a1a" />
    </svg>
  );
};

/**
 * A wrench, the sign for "configure this".
 *
 * Drawn with a plain SVG stroke so it takes the color of the text around it
 * and needs no extra asset.
 */
export const WrenchIcon = (props: IconProps): JSX.Element => {
  const size = () => props.size ?? 14;

  return (
    <svg
      class={props.class}
      width={size()}
      height={size()}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden={props.title ? undefined : 'true'}
      role={props.title ? 'img' : undefined}
      >
      {props.title ? <title>{props.title}</title> : null}
      <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
    </svg>
  );
};
