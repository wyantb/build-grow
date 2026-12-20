import { For } from 'solid-js';
import type { Component } from 'solid-js';
import {
  GAME_LICENSE, ICON_LICENSE, ICON_SET, INSPIRATIONS, LIBRARIES, SOURCE_URL, getCreditedIconAuthors,
} from '../../data/credits.js';

const ExternalLink: Component<{ href: string; children: string }> = (props) => (
  <a href={props.href} target="_blank" rel="noopener noreferrer">{props.children}</a>
);

/** The About & Credits tab of the Info dialog; its content is the data in `data/credits.ts`. */
const CreditsView: Component = () => {
  return (
    <div class="credits-view">
      {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
      <p>
        <b>Aether Rising Idle</b> is open source under the <ExternalLink href={GAME_LICENSE.url}>{GAME_LICENSE.name}</ExternalLink> license.
        The source is on github <ExternalLink href={SOURCE_URL}>here</ExternalLink>.
      </p>

      <h3>Inspiration</h3>
      {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
      <p>This game stands on the shoulders of these. Please play them too.</p>
      <ul>
        <For each={INSPIRATIONS}>
          {(game) => (
            <li><ExternalLink href={game.url}>{game.name}</ExternalLink>: {game.note}</li>
          )}
        </For>
      </ul>

      <h3>Icons</h3>
      {/* TODO BRIAN: Claude-written copy, needs a flavor pass. */}
      <p>
        Icons from <ExternalLink href={ICON_SET.url}>{ICON_SET.name}</ExternalLink>, used under
        the <ExternalLink href={ICON_LICENSE.url}>{ICON_LICENSE.name}</ExternalLink> license. Icons made by:
      </p>
      <ul>
        <For each={getCreditedIconAuthors()}>
          {(author) => (
            <li>{author.url ? <ExternalLink href={author.url}>{author.name}</ExternalLink> : author.name}</li>
          )}
        </For>
      </ul>

      <h3>Libraries</h3>
      <ul>
        <For each={LIBRARIES}>
          {(library) => (
            <li>
              <ExternalLink href={library.url}>{library.name}</ExternalLink>
              {' '}(<ExternalLink href={library.licenseUrl}>{library.license}</ExternalLink>): {library.note}
            </li>
          )}
        </For>
      </ul>
    </div>
  );
};

export default CreditsView;
