import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { FAITH_TAB_IDS, devotionBuyKey, lineageOptionId, DEVOTION_MONUMENT_IDS } from '../../data/faithBuys.js';
import { DEFAULT_SPECIES_ID, SPECIES } from '../../data/species.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { createTestWorld } from './testWorld.js';

const HUMAN_BASE_STATS = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!.baseStats;

const makeEngine = (skills?: string[]): GameEngine => new GameEngine(createTestWorld({
  buildings: ['observatory'],
  monuments: { temple_of_the_grand_forge: 1 },
  researchedTechs: ['astronomy'],
  friendlyVillages: 1,
  gameTime: REBIRTH_SPRING_DAY_TIME,
  species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
  ...(skills ? { skills } : {}),
}));

describe('Faith screen tabs and unseen options', () => {
  it('starts with every offered tab marked new', () => {
    expect.assertions(2);
    const engine = makeEngine();
    const offered = FAITH_TAB_IDS.filter((tab) => engine.getFaithTabOptions()[tab].length > 0);
    expect(offered.length).toBeGreaterThan(0);
    expect(engine.getFaithTabsWithNewOptions()).toEqual(offered);
  });

  it('shows a tab only when it offers something', () => {
    expect.assertions(2);
    const engine = makeEngine();
    expect(engine.getFaithTabOptions().trade).toEqual([]);
    engine.getState().prestige.skills.push('merchant_expertise');
    expect(engine.getFaithTabOptions().trade.length).toBeGreaterThan(0);
  });

  it('marks a tab seen when it is viewed, and only that tab', () => {
    expect.assertions(3);
    const engine = makeEngine();
    const before = engine.getFaithTabsWithNewOptions();
    engine.markFaithTabSeen('devotion');
    const after = engine.getFaithTabsWithNewOptions();
    expect(after).not.toContain('devotion');
    expect(after).toEqual(before.filter((tab) => tab !== 'devotion'));
    expect(engine.getState().prestige.faithSeenOptions).toEqual(
      DEVOTION_MONUMENT_IDS.map((id) => devotionBuyKey(id)),
    );
  });

  it('makes a tab new again when a later unlock adds an option', () => {
    expect.assertions(4);
    const engine = makeEngine();
    engine.markFaithTabSeen('lineage');
    expect(engine.getFaithTabsWithNewOptions()).not.toContain('lineage');
    engine.getState().prestige.skills.push('mana_knowledge');
    expect(engine.getFaithTabOptions().lineage).toContain(lineageOptionId('manaSensitivity'));
    expect(engine.getFaithTabsWithNewOptions()).toContain('lineage');
    engine.markFaithTabSeen('lineage');
    expect(engine.getFaithTabsWithNewOptions()).not.toContain('lineage');
  });

  it('keeps seen options through time travel', () => {
    expect.assertions(2);
    const engine = makeEngine();
    engine.markFaithTabSeen('vault');
    engine.beginRebirth();
    engine.confirmRebirth();
    expect(engine.getFaithTabsWithNewOptions()).not.toContain('vault');
    expect(engine.getState().prestige.faithSeenOptions.length).toBeGreaterThan(0);
  });

  it('round-trips through a save', () => {
    expect.assertions(1);
    const engine = makeEngine();
    engine.markFaithTabSeen('lineage');
    const loaded = deserializePayload(serializeState(engine.getState()));
    expect(loaded.prestige.faithSeenOptions).toEqual(engine.getState().prestige.faithSeenOptions);
  });

  it('defaults to nothing seen when a save lacks the field', () => {
    expect.assertions(1);
    const payload = serializeState(makeEngine().getState());
    delete (payload.prestige as { faithSeenOptions?: string[] }).faithSeenOptions;
    expect(deserializePayload(payload).prestige.faithSeenOptions).toEqual([]);
  });
});
