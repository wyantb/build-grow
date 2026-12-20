import type { Component } from 'solid-js';

/**
 * A game-icons.net icon, drawn inline so it takes the text color around it.
 *
 * The SVG files are bundled as raw text (only the ones in
 * `src/assets/icons/`, so the rest of the vendored set never ships). Each is
 * a single white path; the fill becomes `currentColor` so the icon tints with
 * the theme and with the heatmap.
 */
const RAW_ICONS = import.meta.glob('../../assets/icons/*/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const TINTABLE_ICONS: Record<string, string> = Object.fromEntries(
  Object.entries(RAW_ICONS).map(([path, svg]) => [
    path.slice(path.indexOf('/icons/') + '/icons/'.length, -'.svg'.length),
    svg.replace(/fill="#fff"/g, 'fill="currentColor"'),
  ]),
);

const GameIcon: Component<{
  /** An icon id: `<author folder>/<icon name>`. */
  icon: string;
  /** Width and height in pixels. */
  size?: number;
  class?: string | undefined;
  /** Accessible name. Without one the icon is hidden from screen readers. */
  title?: string | undefined;
}> = (props) => {
  const size = (): number => props.size ?? 20;

  return (
    <span
      class={props.class ? `game-icon ${props.class}` : 'game-icon'}
      style={{ width: `${size()}px`, height: `${size()}px` }}
      aria-hidden={props.title ? undefined : 'true'}
      role={props.title ? 'img' : undefined}
      aria-label={props.title}
      // eslint-disable-next-line solid/no-innerhtml -- the markup is the bundled game-icons.net SVG text, never user input
      innerHTML={TINTABLE_ICONS[props.icon] ?? ''}
    />
  );
};

export default GameIcon;
