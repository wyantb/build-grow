import { getIconAuthorFolders } from './icons.js';

/**
 * The data behind the About & Credits view. Keep it in step with the project:
 * a new dependency (runtime, or a notable dev tool), vendored asset or icon
 * set is added here in the same change (see AGENTS.md). Icon authors need no
 * edit once their folder is listed in `ICON_AUTHORS`: the list the player sees
 * is the authors of the icons the game draws, plus `RETIRED_ICON_AUTHORS`.
 */

/** The year of the copyright notice. */
export const COPYRIGHT_YEAR = 2026;

export const COPYRIGHT_HOLDER = 'Brian Wyant';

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
  { name: 'Evolve Idle', url: 'https://github.com/pmotschmann/Evolve', note: 'An idle game of growing a civilization from a puddle to the stars. NOTE: I consider Aether Rising Idle a literal and spiritual fork of Evolve Idle; hence the MPL used in this project.' },
  { name: 'Kittens Game', url: 'https://store.steampowered.com/app/1097410/Kittens_Game/', note: 'A "Dark Souls" of incremental gaming. Has plenty of fun whimsical resources.' },
  { name: 'Idling to Rule the Gods', url: 'https://store.steampowered.com/app/466170/Idling_to_Rule_the_Gods/', note: 'An idle game of power escalation, fighting gods with your pets, building monuments, and a good mess of interlocking systems to approach infinity. My most played idle of all time for sure.' },
  { name: 'Dr. STONE', url: 'https://www.crunchyroll.com/series/GYEXQKJG6/dr-stone', note: 'A fun romp of SCIENCE. Dr Aether is implausibly competent in a wide variety of fields, just like the good Dr. STONE' },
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
  /**
   * The author's page from the set's license file when it no longer works:
   * the credits show no link, and note where the author used to be.
   */
  formerUrl?: string;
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
  'guard13007': { name: 'Guard13007', formerUrl: 'https://guard13007.com' },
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

/**
 * Author folders whose icons the game no longer draws. They stay credited:
 * when a replaced icon was the last of its author's, add the folder here
 * rather than dropping the link.
 */
export const RETIRED_ICON_AUTHORS: readonly string[] = [];

/** The credited icon authors, each once: those the game draws, in the order their icons first appear, then the retired ones. */
export const getCreditedIconAuthors = (): IconAuthor[] =>
  [...new Set([...getIconAuthorFolders(), ...RETIRED_ICON_AUTHORS])].map((folder) => ICON_AUTHORS[folder] ?? { name: folder });

/** The typeface the game bundles. */
export const FONT_CREDIT = {
  name: 'Atkinson Hyperlegible Next',
  url: 'https://github.com/googlefonts/atkinson-hyperlegible-next',
  author: 'The Atkinson Hyperlegible Next Project Authors, for the Braille Institute of America',
  license: 'SIL OFL 1.1',
  licenseUrl: 'https://openfontlicense.org',
} as const;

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
  { name: 'SolidJS (solid-js, @solidjs/web)', url: 'https://www.solidjs.com', ...MIT, note: 'The reactive UI framework.' },
  { name: 'Vite', url: 'https://vite.dev', ...MIT, note: 'The dev server and bundler.' },
  { name: 'Zod', url: 'https://zod.dev', ...MIT, note: 'Schemas for the world state, saves, validation, and helping build TS types.' },
  { name: 'pure-rand', url: 'https://github.com/dubzzz/pure-rand', ...MIT, note: 'Seeded random numbers.' },
  { name: 'tsParticles (@tsparticles/slim, @tsparticles/engine)', url: 'https://particles.js.org', ...MIT, note: 'The particle effects.' },
  { name: 'Solid Primitives drag-drop', url: 'https://primitives.solidjs.community/package/drag-drop', ...MIT, note: 'Dragging jobs into order.' },
  { name: 'Vitest', url: 'https://vitest.dev', ...MIT, note: 'The test runner.' },
  { name: 'TypeScript', url: 'https://www.typescriptlang.org', ...APACHE, note: 'The language.' },
  { name: 'ESLint', url: 'https://eslint.org', ...MIT, note: 'Linting.' },
];
