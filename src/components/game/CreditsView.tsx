import { For } from 'solid-js';
import type { Component } from 'solid-js';
import {
  COPYRIGHT_HOLDER, COPYRIGHT_YEAR, FONT_CREDIT, GAME_LICENSE, ICON_LICENSE, ICON_SET, INSPIRATIONS, LIBRARIES, SOURCE_URL, getCreditedIconAuthors,
} from '../../data/credits.js';

const ExternalLink: Component<{ href: string; children: string }> = (props) => (
  <a href={props.href} target="_blank" rel="noopener noreferrer">{props.children}</a>
);

/** The About & Credits tab of the Info dialog; its content is the data in `data/credits.ts`. */
const CreditsView: Component = () => {
  return (
    <div class="credits-view">
      <p>
        <b>Aether Rising Idle</b> is open source under the <ExternalLink href={GAME_LICENSE.url}>{GAME_LICENSE.name}</ExternalLink> license.
        The source is on github <ExternalLink href={SOURCE_URL}>here</ExternalLink>.
      </p>

      <h3>Inspiration</h3>
      <p>This game stands on the shoulders of these games and media. Please buy and play/watch them too. Note these media belong to their respective creators; I link them as inspiration only, with no affiliation or implied endorsement.</p>
      <ul>
        <For each={INSPIRATIONS}>
          {(game) => (
            <li><ExternalLink href={game.url}>{game.name}</ExternalLink>: {game.note}</li>
          )}
        </For>
      </ul>

      <h3>Icons</h3>
      <p>
        Icons from <ExternalLink href={ICON_SET.url}>{ICON_SET.name}</ExternalLink>, used under
        the <ExternalLink href={ICON_LICENSE.url}>{ICON_LICENSE.name}</ExternalLink> license. Icons made by:
      </p>
      <ul>
        <For each={getCreditedIconAuthors()}>
          {(author) => (
            <li>
              {author.url ? <ExternalLink href={author.url}>{author.name}</ExternalLink> : author.name}
              {author.formerUrl ? ` (formerly at ${new URL(author.formerUrl).hostname})` : null}
            </li>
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

      <h3>Font</h3>
      <p>
        <ExternalLink href={FONT_CREDIT.url}>{FONT_CREDIT.name}</ExternalLink> by {FONT_CREDIT.author}
        {' '}(<ExternalLink href={FONT_CREDIT.licenseUrl}>{FONT_CREDIT.license}</ExternalLink>), bundled with the game.
      </p>

      <p class="credits-copyright">{`\u00A9 ${COPYRIGHT_YEAR} ${COPYRIGHT_HOLDER}`}</p>
    </div>
  );
};

export default CreditsView;
