import { describe, expect, it } from 'vitest';
import { getWiPanelRows } from '../engineLogic.js';
import { createTestWorld } from './testWorld.js';
import type { WorldState } from '../../types/worldState.js';

const FORGE = 'temple_of_the_grand_forge';
const UNKNOWN = 'monument_of_the_unknown';

const worldWith = (
  options: Parameters<typeof createTestWorld>[0],
  history: Record<string, number[]>,
): WorldState => {
  const state = createTestWorld(options);
  state.prestige.influenceHistory = history;

  return state;
};

describe('getWiPanelRows', () => {
  it('shows nothing without any history', () => {
    expect.assertions(1);
    expect(getWiPanelRows(createTestWorld({ monuments: { [FORGE]: 1 } }))).toEqual([]);
  });

  it('shows WI(1) with its per-type amounts even when no monument reads it', () => {
    expect.assertions(4);
    const rows = getWiPanelRows(worldWith({}, { production_influence: [100], cultural_influence: [50] }));

    expect(rows).toHaveLength(1);
    expect(rows[0]!.lookback).toBe(1);
    expect(rows[0]!.total).toBe(150);
    expect(rows[0]!.readBy).toEqual([]);
  });

  it('shows WI(2) for a built Temple of the Unknown and names it as the reader', () => {
    expect.assertions(4);
    const rows = getWiPanelRows(worldWith(
      { monuments: { [UNKNOWN]: 1 } },
      { cultural_influence: [0, 700], production_influence: [0, 300] },
    ));

    expect(rows.map((row) => row.lookback)).toEqual([2]);
    expect(rows[0]!.total).toBe(1000);
    expect(rows[0]!.readBy.map((reader) => reader.monumentId)).toEqual([UNKNOWN]);
    expect(rows[0]!.entries.find((entry) => entry.key === 'cultural_influence')?.amount).toBe(700);
  });

  it('shows WI(2) once the Unknown is only available (its techs researched)', () => {
    expect.assertions(1);
    const rows = getWiPanelRows(worldWith(
      { researchedTechs: ['research_lab'] },
      { cultural_influence: [0, 700] },
    ));

    expect(rows.map((row) => row.lookback)).toEqual([2]);
  });

  it('hides WI(2) when no monument in use reads it', () => {
    expect.assertions(1);
    const rows = getWiPanelRows(worldWith(
      { monuments: { [FORGE]: 1 } },
      { production_influence: [0, 900] },
    ));

    expect(rows).toEqual([]);
  });

  it('shows one row per lookback, listing every monument that reads it, nearest first', () => {
    expect.assertions(2);
    const rows = getWiPanelRows(worldWith(
      { monuments: { [FORGE]: 1, [UNKNOWN]: 1 } },
      { production_influence: [10, 20], cultural_influence: [5, 40] },
    ));

    expect(rows.map((row) => row.lookback)).toEqual([1, 2]);
    expect(rows[0]!.readBy.map((reader) => reader.monumentId)).toEqual([FORGE]);
  });
});
