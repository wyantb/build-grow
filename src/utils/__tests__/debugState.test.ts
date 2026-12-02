import { describe, expect, it } from 'vitest';
import { WorldStateSchema } from '../../types/worldState.js';
import { DEBUG_PRESETS, buildDebugState, loadDebugStatePayload } from '../debugState.js';
import brianIronPayload from '../debugStates/brianIron.json';

/**
 * Every debug state must load to a WorldState the schema accepts.
 *
 * A debug-state JSON is a faithful extract of a period save, so it may
 * predate the current game version and omit fields the catalog now requires.
 * The loader (`loadDebugStatePayload`) polyfills the straightforward gaps
 * (missing resource keys); this test guards that the result still parses, so
 * a debug state cannot silently drift out of schema as the game evolves.
 *
 * Add a case here for each new debug-state JSON wired into debugState.ts.
 */
describe('debug states load to a schema-valid WorldState', () => {
  it.each(DEBUG_PRESETS)('preset %s builds a schema-valid WorldState', (preset) => {
    const state = buildDebugState(preset);

    const result = WorldStateSchema.safeParse(state);

    expect(
      result.success,
      result.success ? '' : JSON.stringify(result.error.issues, null, 2),
    ).toBe(true);
  });

  it('the brianIron debug state carries its Iron-Age progress', () => {
    // A smoke check that the period save actually loaded, not just that some
    // state parsed: the save had researched iron_smelting and held iron.
    const state = loadDebugStatePayload(brianIronPayload as unknown as Parameters<typeof loadDebugStatePayload>[0]);

    expect(state.researchedTechnologies).toContain('iron_smelting');
    expect(state.resources.iron).toBeGreaterThan(0);
  });
});
