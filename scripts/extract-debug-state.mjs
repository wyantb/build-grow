#!/usr/bin/env node
/**
 * One-off extractor: turn a gzipped save envelope into a debug-state JSON.
 *
 * Usage:
 *   node scripts/extract-debug-state.mjs <save.json.gz> <out-name>
 *
 * Reads a save envelope (the gzip+JSON form produced by the game's export),
 * drops the envelope wrapper, and writes just the `state` payload to
 * `src/utils/debugStates/<out-name>.json`. The payload is a faithful extract
 * of the save; the debug-state loader polyfills any fields the current game
 * version requires that the save predates (missing resource keys, the story
 * log, etc.).
 *
 * The output JSON is committed so a debug state survives without the binary
 * .gz and is diffable. Re-run this whenever a new period save should be
 * captured as a debug state.
 */
import { gunzipSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

const [,, inPath, outName] = process.argv;

if (!inPath || !outName) {
  console.error('Usage: node scripts/extract-debug-state.mjs <save.json.gz> <out-name>');
  process.exit(1);
}

const absIn = resolve(root, inPath);
const compressed = readFileSync(absIn);

// The gzip magic number. A plain JSON file is accepted too.
const isGzip = compressed.length > 2 && compressed[0] === 0x1f && compressed[1] === 0x8b;
const text = isGzip ? gunzipSync(compressed).toString('utf8') : compressed.toString('utf8');

const envelope = JSON.parse(text);

// A save envelope wraps the payload in { format, saveVersion, gameVersion,
// savedAt, state }. A bare payload (no wrapper) is accepted too, so a
// hand-edited state still extracts.
const payload = envelope.state ?? envelope;

const outDir = join(root, 'src', 'utils', 'debugStates');
mkdirSync(outDir, { recursive: true });

const outPath = join(outDir, `${outName}.json`);
writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`);

console.info(`Wrote ${outPath}`);
console.info(`  gameVersion: ${envelope.gameVersion ?? '(none)'}`);
console.info(`  saveVersion: ${envelope.saveVersion ?? '(none)'}`);
console.info(`  tick: ${payload.tick}`);
