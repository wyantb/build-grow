import { describe, it, expect } from 'vitest';
import { STORIES } from '../story.js';
import { createInitialVillages } from '../villages.js';

const beats = Object.values(STORIES);

describe('village story beats', () => {
  it('open with the village name in parentheses', () => {
    const storyIds = createInitialVillages().flatMap((village) =>
      [village.discoveryStoryId, village.friendlyStoryId]
        .filter((id): id is string => id !== undefined)
        .map((id) => ({ id, name: village.name })));

    expect.assertions(1 + storyIds.length);
    expect(storyIds.length).toBeGreaterThan(0);
    for (const { id, name } of storyIds) {
      const beat = beats.find((b) => b.id === id);

      expect(beat?.text.startsWith(`(${name}) `)).toBe(true);
    }
  });
});
