#!/usr/bin/env node
/**
 * Sync story entries in saved worlds with the game data: backfill beats a world has earned but never logged, and refresh the text of entries it has.
 *
 * Usage: npm run sync:story-debug [-- <file> ...]
 *
 * With no arguments it covers every `src/utils/debugStates/*.json` and every
 * `*.json.gz` save in the repo root. A `.json.gz` is a save envelope: it is
 * gunzipped, patched, and gzipped again with the envelope intact.
 *
 * The conditions come from the village catalog (`src/data/villages.ts`): a
 * village that is discovered or friendly is owed its `discoveryStoryId`, and a
 * friendly one its `friendlyStoryId` as well (and its `secondLifeFriendlyStoryId`
 * when the world has done exactly one rebirth). Each beat is looked up in
 * `src/data/story.ts`. A missing entry is added at the top of the log, marked
 * read so it does not pop up. An entry already in the log has its text
 * refreshed from `story.ts` (or `skills.ts` for a skill-gain entry) by matching
 * id; its read state and timestamps are kept. A second run changes nothing.
 */
import { gunzipSync, gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, resolve, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const debugDir = join(root, 'src/utils/debugStates');

// The sources import each other with `.js` extensions that name `.ts` files
// (moduleResolution node16). Node does not map those, so a resolve hook does.
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && specifier.endsWith('.js')) {
      try {
        return next(specifier.replace(/\.js$/, '.ts'), context);
      } catch {
        // Fall through to the specifier as written.
      }
    }

    return next(specifier, context);
  },
});

const { STORIES } = await import(join(root, 'src/data/story.ts'));
const { createInitialVillages } = await import(join(root, 'src/data/villages.ts'));

const { SKILL_ENTRY_ID_PREFIX } = await import(join(root, 'src/data/story.ts'));
const { SKILLS } = await import(join(root, 'src/data/skills.ts'));

const beatById = new Map(Object.values(STORIES).map((beat) => [beat.id, beat]));
const textById = new Map(Object.values(STORIES).map((beat) => [beat.id, beat.text]));

for (const skill of Object.values(SKILLS)) {
  textById.set(`${SKILL_ENTRY_ID_PREFIX}${skill.id}`, `Gained skill: ${skill.name}`);
}

/** The [villageId, storyId] pairs a world's village statuses entitle it to, oldest beat first. */
function owedBeats(state) {
  const owed = [];
  const statusById = new Map((state.exploration?.villages ?? []).map((v) => [v.id, v.status]));

  for (const def of createInitialVillages()) {
    const status = statusById.get(def.id);

    if (status === 'discovered' || status === 'friendly') {
      if (def.discoveryStoryId) {owed.push(def.discoveryStoryId);}
    }
    if (status === 'friendly' && def.friendlyStoryId) {owed.push(def.friendlyStoryId);}
    // Only a world still in its second life can be owed the second-life beat.
    if (status === 'friendly' && def.secondLifeFriendlyStoryId && state.prestige?.rebirthCount === 1) {
      owed.push(def.secondLifeFriendlyStoryId);
    }
  }

  return owed;
}

/** Add missing beats and refresh stale text in `state.storyLog` in place; returns the change notes. */
function backfill(state) {
  const log = state.storyLog ?? [];
  const added = [];

  for (const entry of log) {
    const text = textById.get(entry.id);

    if (text !== undefined && entry.text !== text) {
      entry.text = text;
      added.push(`refreshed ${entry.id}`);
    }
  }
  const have = new Set(log.map((e) => e.id));

  for (const id of owedBeats(state)) {
    const beat = beatById.get(id);

    if (!beat || have.has(id)) {continue;}
    // Newest first, like the engine: later beats sit above earlier ones.
    log.unshift({
      id: beat.id,
      type: 'story',
      text: beat.text,
      gameTime: state.gameTime ?? 0,
      rebirthNumber: state.prestige?.rebirthCount ?? 0,
      autoShow: true,
      read: true,
    });
    have.add(id);
    added.push(`added ${id}`);
  }
  state.storyLog = log;

  return added;
}

const args = process.argv.slice(2).map((p) => resolve(root, p));
const files = args.length > 0
  ? args
  : [
    ...readdirSync(debugDir).filter((f) => f.endsWith('.json')).sort().map((f) => join(debugDir, f)),
    ...readdirSync(root).filter((f) => f.endsWith('.json.gz')).sort().map((f) => join(root, f)),
  ];

for (const path of files) {
  const bytes = readFileSync(path);
  const gz = bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
  const doc = JSON.parse((gz ? gunzipSync(bytes) : bytes).toString('utf8'));
  // A save envelope wraps the payload in `state`; a debug state is bare.
  const state = doc.state ?? doc;
  const added = backfill(state);

  if (added.length > 0) {
    if (gz) {
      writeFileSync(path, gzipSync(JSON.stringify(doc)));
    } else {
      writeFileSync(path, `${JSON.stringify(doc, null, 2)}\n`);
    }
  }
  console.info(`${basename(path)}: ${added.length > 0 ? added.join(', ') : 'nothing to add'}`);
}
