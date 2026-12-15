import { describe, expect, it } from 'vitest';
import { RESOURCES } from '../resources.js';

describe('resource visibility gates', () => {
  it('gates every influence behind faith instinct', () => {
    expect.assertions(4);
    for (const key of ['cultural_influence', 'production_influence', 'scientific_influence', 'world_influence'] as const) {
      expect(RESOURCES[key].requiresSkills).toContain('faith_instinct');
    }
  });

  it('gates aetheric influence behind faith instinct and mana knowledge', () => {
    expect.assertions(1);
    expect(RESOURCES.aetheric_influence.requiresSkills).toEqual(['faith_instinct', 'mana_knowledge']);
  });

  it('reveals maps with the exploration tech', () => {
    expect.assertions(1);
    expect(RESOURCES.geo_knowledge.unlocksTech).toBe('exploration');
  });

  it('reveals gold with exploration or merchant expertise', () => {
    expect.assertions(2);
    expect(RESOURCES.gold.unlocksTech).toBe('exploration');
    expect(RESOURCES.gold.revealedBySkills).toContain('merchant_expertise');
  });
});
