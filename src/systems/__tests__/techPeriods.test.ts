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

  it('the Steam Age comes after the Belle Époque and holds the steam line', () => {
    expect.assertions(3);
    expect(TECH_PERIODS.steam_age.order).toBeGreaterThan(TECH_PERIODS.belle_epoque.order);
    const steamTechs = Object.values(TECHNOLOGIES).filter((t) => t.period === 'steam_age').map((t) => t.id).sort();
    expect(steamTechs).toEqual([
      'optimized_coal', 'steam_bronze', 'steam_brass', 'steam_concrete',
      'steam_engine', 'steam_iron', 'steam_paper', 'steam_parts', 'steam_steel',
    ].sort());
    expect(TECHNOLOGIES.zinc_supply.period).toBe('belle_epoque');
  });
});
