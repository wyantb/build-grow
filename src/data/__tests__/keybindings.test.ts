import { describe, expect, it } from 'vitest';
import {
  KEYBINDINGS, JUMP_KEY_TARGETS, STEP_KEY_DIRECTIONS, TAB_KEY_DIRECTIONS, HISTORY_KEY,
} from '../keybindings.js';

const listedKeys = KEYBINDINGS.flatMap((binding) => binding.keys);

describe('keybinding catalog', () => {
  it('gives every entry a key and a description', () => {
    expect.assertions(KEYBINDINGS.length * 2);
    for (const binding of KEYBINDINGS) {
      expect(binding.keys.length).toBeGreaterThan(0);
      expect(binding.description.length).toBeGreaterThan(0);
    }
  });

  it('lists every key the handler maps bind', () => {
    const bound = [
      ...Object.keys(JUMP_KEY_TARGETS),
      ...Object.keys(STEP_KEY_DIRECTIONS),
      ...Object.keys(TAB_KEY_DIRECTIONS),
      HISTORY_KEY,
    ];

    expect.assertions(bound.length);
    for (const key of bound) {
      expect(listedKeys).toContain(key);
    }
  });

  it('lists no key twice', () => {
    expect.assertions(1);
    expect(new Set(listedKeys).size).toBe(listedKeys.length);
  });
});
