import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getGameState, resetGameState } from '../../hooks/useGameState.js';

beforeEach(() => {
  resetGameState();
});

afterEach(() => {
  resetGameState();
});

describe('story unread store signal', () => {
  it('is unread when the log has unflagged entries', () => {
    expect.assertions(1);
    const gameState = getGameState();

    // The fresh engine has the intro entry with no `read` field.
    expect(gameState.hasUnreadStory()).toBe(true);
  });

  it('clears after markAllStoryRead', () => {
    expect.assertions(2);
    const gameState = getGameState();

    expect(gameState.hasUnreadStory()).toBe(true);

    gameState.markAllStoryRead();

    // The force-sync rewrites the store's log, so the reactive `read`
    // leaves flip and hasUnreadStory reads false. This is the regression
    // guard: syncStoryLog's head-id short-circuit would skip the update.
    expect(gameState.hasUnreadStory()).toBe(false);
  });

  it('is unread again after a new entry is added and mirrored', () => {
    expect.assertions(2);
    const gameState = getGameState();

    gameState.markAllStoryRead();
    expect(gameState.hasUnreadStory()).toBe(false);

    // addStoryEntry delegates to the engine and mirrors, which rewrites
    // the log (new head id), so the new unread entry shows up.
    gameState.addStoryEntry({ type: 'story', text: 'a new event', gameTime: 5 });

    expect(gameState.hasUnreadStory()).toBe(true);
  });
});
