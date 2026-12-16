import { describe, expect, it } from 'vitest';
import { MONUMENTS } from '../monuments.js';

describe('monument base costs', () => {
  it('never charge less of a resource than any earlier monument that also uses it', () => {
    // One comparison per (monument, resource, earlier monument using that resource).
    const comparisons: { label: string; cost: number; earlierCost: number }[] = [];
    MONUMENTS.forEach((monument, index) => {
      for (const [resource, cost] of Object.entries(monument.baseCost)) {
        for (const earlier of MONUMENTS.slice(0, index)) {
          const earlierCost = (earlier.baseCost as Record<string, number | undefined>)[resource];
          if (earlierCost !== undefined) {
            comparisons.push({ label: `${monument.id} ${resource} vs ${earlier.id}`, cost: cost as number, earlierCost });
          }
        }
      }
    });

    expect.assertions(comparisons.length + 1);
    // Guards against the loop silently checking nothing (shared resources exist today).
    expect(comparisons.length).toBeGreaterThan(0);
    for (const { label, cost, earlierCost } of comparisons) {
      expect(cost, label).toBeGreaterThanOrEqual(earlierCost);
    }
  });
});
