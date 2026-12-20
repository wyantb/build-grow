import { getIconAuthorFolders } from './icons.js';

/**
 * The data behind the About & Credits view. Keep it in step with the project:
 * a new dependency (runtime, or a notable dev tool), vendored asset or icon
 * set is added here in the same change (see AGENTS.md). Icon authors need no
 * edit once their folder is listed in `ICON_AUTHORS`: the list the player sees
 * is derived from the icons the game actually draws.
 */

export const SOURCE_URL = 'https://github.com/wyantb/build-grow';

/** The license the game's own source is released under. */
export const GAME_LICENSE = { name: 'MPL-2.0', url: 'https://www.mozilla.org/MPL/2.0/' } as const;

export interface CreditLink {
  name: string;
  url: string;
  /** A line on what the game took from it. */
  note: string;
}

/** The games that inspired this one. Players should play them too. */
export const INSPIRATIONS: readonly CreditLink[] = [
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'Evolve Idle', url: 'https://github.com/pmotschmann/Evolve', note: 'An idle game of growing a civilization from a puddle to the stars.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'Kittens Game', url: 'https://kittensgame.com/web/', note: 'The incremental classic of resources, jobs and endless numbers.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'Idling to Rule the Gods', url: 'https://store.steampowered.com/app/466170/Idling_to_Rule_the_Gods/', note: 'An idle game of rebirth, gods and the long climb.' },
];

export const ICON_SET = { name: 'game-icons.net', url: 'https://game-icons.net/' } as const;

export const ICON_LICENSE = {
  name: 'CC BY 3.0',
  url: 'https://creativecommons.org/licenses/by/3.0/',
} as const;

export interface IconAuthor {
  name: string;
  /** The author's page as given in the set's license file, when it names one. */
  url?: string;
}

/**
 * The game-icons.net authors, by the name of their folder in the set, with the
 * pages the set's license file links. A folder holding a CC0 author (Viscious
 * Speed, Zeromancer) is listed all the same.
 */
export const ICON_AUTHORS: Readonly<Record<string, IconAuthor>> = {
  'lorc': { name: 'Lorc', url: 'http://lorcblog.blogspot.com' },
  'delapouite': { name: 'Delapouite', url: 'http://delapouite.com' },
  'john-colburn': { name: 'John Colburn', url: 'http://ninmunanmu.com' },
  'felbrigg': { name: 'Felbrigg', url: 'http://blackdogofdoom.blogspot.co.uk' },
  'john-redman': { name: 'John Redman', url: 'http://www.uniquedicetowers.com' },
  'carl-olsen': { name: 'Carl Olsen', url: 'https://twitter.com/unstoppableCarl' },
  'sbed': { name: 'Sbed', url: 'http://opengameart.org/content/95-game-icons' },
  'priorblue': { name: 'PriorBlue' },
  'willdabeast': { name: 'Willdabeast', url: 'http://wjbstories.blogspot.com' },
  'viscious-speed': { name: 'Viscious Speed', url: 'http://viscious-speed.deviantart.com' },
  'lord-berandas': { name: 'Lord Berandas', url: 'http://berandas.deviantart.com' },
  'irongamer': { name: 'Irongamer', url: 'http://ecesisllc.wix.com/home' },
  'heavenly-dog': { name: 'HeavenlyDog', url: 'http://www.gnomosygoblins.blogspot.com' },
  'lucasms': { name: 'Lucas' },
  'faithtoken': { name: 'Faithtoken', url: 'http://fungustoken.deviantart.com' },
  'skoll': { name: 'Skoll' },
  'andymeneely': { name: 'Andy Meneely', url: 'http://www.se.rit.edu/~andy/' },
  'cathelineau': { name: 'Cathelineau' },
  'kier-heyl': { name: 'Kier Heyl' },
  'aussiesim': { name: 'Aussiesim' },
  'sparker': { name: 'Sparker', url: 'http://citizenparker.com' },
  'zeromancer': { name: 'Zeromancer' },
  'rihlsul': { name: 'Rihlsul' },
  'quoting': { name: 'Quoting' },
  'guard13007': { name: 'Guard13007', url: 'https://guard13007.com' },
  'darkzaitzev': { name: 'DarkZaitzev', url: 'http://darkzaitzev.deviantart.com' },
  'spencerdub': { name: 'SpencerDub' },
  'generalace135': { name: 'GeneralAce135' },
  'zajkonur': { name: 'Zajkonur' },
  'catsu': { name: 'Catsu' },
  'starseeker': { name: 'Starseeker' },
  'pepijn-poolman': { name: 'Pepijn Poolman' },
  'pierre-leducq': { name: 'Pierre Leducq' },
  'caro-asercion': { name: 'Caro Asercion' },
  'seregacthtuf': { name: 'SeregaCthtuf' },
};

/** The authors of the icons the game draws, each once, in the order their icons first appear. */
export const getUsedIconAuthors = (): IconAuthor[] =>
  getIconAuthorFolders().map((folder) => ICON_AUTHORS[folder] ?? { name: folder });

export interface LibraryCredit {
  name: string;
  url: string;
  /** The SPDX id, as the package's own `package.json` declares it. */
  license: string;
  licenseUrl: string;
  /** What the game uses it for. */
  note: string;
}

const MIT = { license: 'MIT', licenseUrl: 'https://opensource.org/license/mit' } as const;
const APACHE = { license: 'Apache-2.0', licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0' } as const;

/** The major libraries and tools the game is built with. */
export const LIBRARIES: readonly LibraryCredit[] = [
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'SolidJS (solid-js, @solidjs/web)', url: 'https://www.solidjs.com', ...MIT, note: 'The reactive UI framework.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'Vite', url: 'https://vite.dev', ...MIT, note: 'The dev server and bundler.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'Zod', url: 'https://zod.dev', ...MIT, note: 'Schemas for the world state and saves.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'pure-rand', url: 'https://github.com/dubzzz/pure-rand', ...MIT, note: 'Seeded random numbers.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'tsParticles (@tsparticles/slim, @tsparticles/engine)', url: 'https://particles.js.org', ...MIT, note: 'The particle effects.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'Solid Primitives drag-drop', url: 'https://primitives.solidjs.community/package/drag-drop', ...MIT, note: 'Dragging jobs into order.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'Vitest', url: 'https://vitest.dev', ...MIT, note: 'The test runner.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'TypeScript', url: 'https://www.typescriptlang.org', ...APACHE, note: 'The language.' },
  // TODO BRIAN: Claude-written copy, needs a flavor pass.
  { name: 'ESLint', url: 'https://eslint.org', ...MIT, note: 'Linting.' },
];
