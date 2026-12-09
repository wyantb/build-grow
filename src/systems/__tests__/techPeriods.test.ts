import { describe, it, expect } from 'vitest';
import { TECHNOLOGIES, TECH_PERIODS } from '../../data/technologies.js';

describe('technology period tags', () => {
  it('every technology carries a known period', () => {
    expect.assertions(62);
    const known = Object.keys(TECH_PERIODS);

    for (const tech of Object.values(TECHNOLOGIES)) {
      expect(known).toContain(tech.period);
    }
  });

  it('a tech\'s period is never earlier than any of its prereqs\'', () => {
    expect.assertions(89);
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
