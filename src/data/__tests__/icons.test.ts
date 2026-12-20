import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_ICON_IDS, getIconAuthorFolders } from '../icons.js';
import { ICON_AUTHORS, RETIRED_ICON_AUTHORS, getCreditedIconAuthors } from '../credits.js';
import { getBreakpoint, MOBILE_MAX_WIDTH, TABLET_MAX_WIDTH, DEFAULT_RESOURCE_VIEWS, RESOURCE_VIEW_MODES } from '../settings.js';

const ICON_ROOT = path.resolve(__dirname, '../../assets/icons');

describe('bundled icons', () => {
  it('has an SVG for every icon id and no unused SVG', () => {
    expect.assertions(2);
    const onDisk = readdirSync(ICON_ROOT, { withFileTypes: true })
      .filter((dir) => dir.isDirectory())
      .flatMap((dir) => readdirSync(path.join(ICON_ROOT, dir.name)).map((file) => `${dir.name}/${file.replace(/\.svg$/, '')}`));

    expect([...ALL_ICON_IDS].filter((id) => !onDisk.includes(id))).toEqual([]);
    expect(onDisk.filter((id) => !ALL_ICON_IDS.includes(id))).toEqual([]);
  });

  it('credits the author of every icon', () => {
    expect.assertions(1);

    expect(getIconAuthorFolders().filter((folder) => !(folder in ICON_AUTHORS))).toEqual([]);
  });
});

describe('icon authors', () => {
  const license = readFileSync(path.resolve(__dirname, '../../../vendor/game-icons.net.svg/license.txt'), 'utf8');
  const listed = license.split('\n').flatMap((line) => {
    const match = /^- ([^,]+?)(?:, (\S+))?(?: - CC0)?$/.exec(line.trim());

    return match ? [{ name: match[1] ?? '', url: match[2] }] : [];
  });
  const authors = Object.values(ICON_AUTHORS);

  it('credits the author of every icon in use, with the name and link the set license gives', () => {
    expect.assertions(1 + 2 * getIconAuthorFolders().length);
    const credited = getCreditedIconAuthors();

    expect(credited.length).toBeGreaterThanOrEqual(getIconAuthorFolders().length);
    for (const folder of getIconAuthorFolders()) {
      const author = ICON_AUTHORS[folder];

      expect(credited).toContainEqual(author);
      // A dead license link is carried as `formerUrl`: the credits show no link for it.
      expect(listed.find((entry) => entry.name === author?.name)?.url).toBe(author?.formerUrl ?? author?.url);
    }
  });

  it('lists only authors the set license names', () => {
    expect.assertions(authors.length);

    for (const author of authors) {
      expect(listed.map((entry) => entry.name)).toContain(author.name);
    }
  });
});

describe('retired icon authors', () => {
  it('are known authors and stay in the credits', () => {
    expect.assertions(2 * RETIRED_ICON_AUTHORS.length + 1);

    for (const folder of RETIRED_ICON_AUTHORS) {
      expect(folder in ICON_AUTHORS).toBe(true);
      expect(getCreditedIconAuthors()).toContainEqual(ICON_AUTHORS[folder]);
    }
    expect(getCreditedIconAuthors().length).toBeGreaterThanOrEqual(getIconAuthorFolders().length);
  });
});

describe('breakpoints', () => {
  it('pick a breakpoint from the width alone', () => {
    expect.assertions(4);

    expect(getBreakpoint(MOBILE_MAX_WIDTH)).toBe('mobile');
    expect(getBreakpoint(MOBILE_MAX_WIDTH + 1)).toBe('tablet');
    expect(getBreakpoint(TABLET_MAX_WIDTH)).toBe('tablet');
    expect(getBreakpoint(TABLET_MAX_WIDTH + 1)).toBe('desktop');
  });

  it('keeps the stylesheet media query on the mobile width', () => {
    expect.assertions(1);
    const css = readFileSync(path.resolve(__dirname, '../../styles/main.css'), 'utf8');

    expect(css).toContain(`@media (max-width: ${MOBILE_MAX_WIDTH}px)`);
  });

  it('defaults every breakpoint to a known view mode', () => {
    expect.assertions(3);

    for (const mode of Object.values(DEFAULT_RESOURCE_VIEWS)) {
      expect(RESOURCE_VIEW_MODES).toContain(mode);
    }
  });
});
