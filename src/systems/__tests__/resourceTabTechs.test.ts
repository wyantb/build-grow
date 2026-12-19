import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import type { Technology } from '../../data/technologies.js';
import { createTestWorld } from './testWorld.js';

describe('Infinite techs on the research tab', () => {
  it('keeps an infinite tech researched after its first level', () => {
    expect.assertions(2);
    const tech = (Object.values(TECHNOLOGIES) as Technology[]).find((t) => t.infinite)!;
    const engine = new GameEngine(createTestWorld({ researchedTechs: [tech.id] }));
    expect(engine.isTechnologyResearched(tech.id)).toBe(true);
    expect(tech.infinite).toBe(true);
  });
});
