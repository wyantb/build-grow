import { describe, it, expect } from 'vitest';
import { TECHNOLOGIES, TECH_PERIODS } from '../../data/technologies.js';

describe('technology period tags', () => {
  it('a tech\'s period is never earlier than any of its prereqs\'', () => {
    const pairs = Object.values(TECHNOLOGIES).reduce((n, tech) => n + (tech.prereqs?.length ?? 0), 0);

    expect.assertions(pairs);
    const order = (id: string): number => TECH_PERIODS[
      TECHNOLOGIES[id as keyof typeof TECHNOLOGIES].period
    ].order;

    for (const tech of Object.values(TECHNOLOGIES)) {
      for (const prereq of tech.prereqs ?? []) {
        expect(order(prereq)).toBeLessThanOrEqual(order(tech.id));
      }
    }
  });
});
