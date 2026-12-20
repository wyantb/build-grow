import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { createTestWorld } from './testWorld.js';
import { DEFAULT_RESOURCE_VIEWS, DEFAULT_GRID_SCHEME, DEFAULT_COLOR_PALETTE, DEFAULT_FONT_CHOICE, FONT_CHOICES } from '../../data/settings.js';

describe('resource view settings', () => {
  it('start at the defaults, change per breakpoint, and survive a save', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({}));
    expect(engine.getSettings().resourceViews).toEqual(DEFAULT_RESOURCE_VIEWS);

    engine.setResourceView('desktop', 'grid-above-tabs');
    engine.setResourceGridScheme('time');
    expect(engine.getSettings().resourceViews.desktop).toBe('grid-above-tabs');
    expect(engine.getSettings().resourceViews.mobile).toBe(DEFAULT_RESOURCE_VIEWS.mobile);

    const loaded = deserializePayload(serializeState(engine.getState()));
    expect(loaded.settings.resourceViews.desktop).toBe('grid-above-tabs');
    expect(loaded.settings.resourceGridScheme).toBe('time');
  });

  it('are filled in when a save predates them', () => {
    expect.assertions(2);
    const payload = JSON.parse(JSON.stringify(serializeState(new GameEngine(createTestWorld({})).getState()))) as { settings: Record<string, unknown> };
    delete payload.settings['resourceViews'];
    delete payload.settings['resourceGridScheme'];
    const loaded = deserializePayload(payload as never);

    expect(loaded.settings.resourceViews).toEqual(DEFAULT_RESOURCE_VIEWS);
    expect(loaded.settings.resourceGridScheme).toBe(DEFAULT_GRID_SCHEME);
  });
});

describe('color palette setting', () => {
  it('defaults, changes through the engine and survives a save', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({}));
    expect(engine.getSettings().colorPalette).toBe(DEFAULT_COLOR_PALETTE);

    engine.setColorPalette('colorblind');
    expect(engine.getSettings().colorPalette).toBe('colorblind');
    expect(deserializePayload(serializeState(engine.getState())).settings.colorPalette).toBe('colorblind');
  });
});

describe('font setting', () => {
  it('defaults, changes through the engine and survives a save', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({}));
    const other = FONT_CHOICES.find((choice) => choice !== DEFAULT_FONT_CHOICE) ?? DEFAULT_FONT_CHOICE;
    expect(engine.getSettings().font).toBe(DEFAULT_FONT_CHOICE);

    engine.setFont(other);
    expect(engine.getSettings().font).toBe(other);
    expect(deserializePayload(serializeState(engine.getState())).settings.font).toBe(other);
  });
});
