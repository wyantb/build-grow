#!/usr/bin/env node
/**
 * Re-inject story copy into every debug state.
 *
 * Usage: npm run sync:story-debug
 *
 * Loops over `src/utils/debugStates/*.json` and, for each story-log entry
 * whose id matches a beat in `src/data/story.ts`, replaces its text with the
 * catalog text. A skill-gain entry (`skill-gained-<id>`) gets its
 * "Gained skill: <name>" line from `src/data/skills.ts`. Entries with any
 * other id (rebirth entries) are left alone. It does not add or remove
 * entries, so run it after editing story or skill copy.
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'src/utils/debugStates');

const { STORIES, SKILL_ENTRY_ID_PREFIX } = await import(join(root, 'src/data/story.ts'));
const { SKILLS } = await import(join(root, 'src/data/skills.ts'));

const textById = new Map(Object.values(STORIES).map((beat) => [beat.id, beat.text]));
for (const skill of Object.values(SKILLS)) {
  textById.set(`${SKILL_ENTRY_ID_PREFIX}${skill.id}`, `Gained skill: ${skill.name}`);
}

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const path = join(dir, file);
  const raw = readFileSync(path, 'utf8');
  const state = JSON.parse(raw);
  let changed = 0;

  for (const entry of state.storyLog ?? []) {
    const text = textById.get(entry.id);

    if (text !== undefined && entry.text !== text) {
      entry.text = text;
      changed++;
    }
  }

  if (changed > 0) {
    writeFileSync(path, JSON.stringify(state, null, 2) + (raw.endsWith('\n') ? '\n' : ''));
  }

  console.info(`${file}: ${changed} entr${changed === 1 ? 'y' : 'ies'} updated`);
}
