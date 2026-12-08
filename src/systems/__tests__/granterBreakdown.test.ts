import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';

describe('getGranterBreakdown', () => {
  it('returns null for a non-granter job and a resource-mode granter', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 1 },
      resources: { paper: 100 },
    }));

    // farmer is a plain producer; librarian boosts via `resource` mode.
    expect(engine.getGranterBreakdown('farmer')).toBeNull();
    expect(engine.getGranterBreakdown('librarian')).toBeNull();
  });

  it('reports no entries when the granter has no workers', () => {
    expect.assertions(4);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier'],
      researchedTechs: ['bronze_pick', 'mining'],
      workers: {},
      resources: { bronze: 100 },
    }));

    const bd = engine.getGranterBreakdown('brazier_tender');
    expect(bd).not.toBeNull();
    expect(bd!.activeWorkers).toBe(0);
    expect(bd!.starved).toBe(false);
    expect(bd!.entries).toHaveLength(0);
  });

  it('lists each improved job with its boost for an active bronzesmith', () => {
    expect.assertions(8);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier'],
      researchedTechs: ['bronze_hoe', 'bronze_axe', 'bronze_pick', 'mining'],
      workers: { brazier_tender: 2 },
      resources: { bronze: 100 },
    }));

    const bd = engine.getGranterBreakdown('brazier_tender');
    expect(bd).not.toBeNull();
    expect(bd!.activeWorkers).toBe(2);
    expect(bd!.starved).toBe(false);

    // perWorker 0.25 × 2 workers = 0.50 → ×1.50 contribution per target.
    const byJob = new Map(bd!.entries.map((e) => [e.jobId, e]));
    expect(byJob.get('farmer')!.boost).toBeCloseTo(0.50, 5);
    expect(byJob.get('farmer')!.techName).toBe('Bronze Hoe');
    expect(byJob.get('lumberjack')!.boost).toBeCloseTo(0.50, 5);
    expect(byJob.get('copper_miner')!.boost).toBeCloseTo(0.50, 5);
    expect(byJob.get('tin_miner')!.boost).toBeCloseTo(0.50, 5);
  });

  it('omits techs the player has not researched', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier'],
      // bronze_hoe only; bronze_axe/bronze_pick unresearched.
      researchedTechs: ['bronze_hoe'],
      workers: { brazier_tender: 1 },
      resources: { bronze: 100 },
    }));

    const bd = engine.getGranterBreakdown('brazier_tender');
    expect(bd!.entries.map((e) => e.jobId)).toEqual(['farmer']);
  });

  it('is starved (and grants nothing) when it cannot afford its consumption', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier'],
      researchedTechs: ['bronze_pick', 'mining'],
      // 2 tenders need 0.4 × 2 = 0.8 bronze; only 0.5 on hand.
      workers: { brazier_tender: 2 },
      resources: { bronze: 0.5 },
    }));

    const bd = engine.getGranterBreakdown('brazier_tender');
    expect(bd!.activeWorkers).toBe(2);
    expect(bd!.starved).toBe(true);
    expect(bd!.entries).toHaveLength(0);
  });

  it('uses the per-target rate override for the dramaturge', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({
      buildings: ['drama_guild'],
      researchedTechs: ['drama_guild', 'dramatic_culture'],
      workers: { dramaturge: 2 },
      // dramaturge consumes plays + manuscript; stock both.
      resources: { plays: 100, manuscript: 100 },
    }));

    const bd = engine.getGranterBreakdown('dramaturge');
    expect(bd).not.toBeNull();
    expect(bd!.starved).toBe(false);

    const byJob = new Map(bd!.entries.map((e) => [e.jobId, e]));
    // playwright: 0.35 × 2 = 0.70 → ×1.70.
    expect(byJob.get('playwright')!.boost).toBeCloseTo(0.70, 5);
    // scribe: 0.35 × 2 = 0.70.
    expect(byJob.get('scribe')!.boost).toBeCloseTo(0.70, 5);
    // paper_maker: 0.05 × 2 = 0.10.
    expect(byJob.get('paper_maker')!.boost).toBeCloseTo(0.10, 5);
  });

  it('a blacksmith boosts iron-age miners and the two-eras-back jobs', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({
      buildings: ['blacksmith'],
      researchedTechs: ['iron_pick', 'iron_kiln', 'iron_press', 'mining', 'iron_mining'],
      workers: { blacksmith: 1 },
      resources: { iron: 100 },
    }));

    const bd = engine.getGranterBreakdown('blacksmith');
    expect(bd!.activeWorkers).toBe(1);
    expect(bd!.starved).toBe(false);

    const byJob = new Map(bd!.entries.map((e) => [e.jobId, e]));
    // perWorker 0.35 × 1 = 0.35.
    expect(byJob.get('iron_miner')!.boost).toBeCloseTo(0.35, 5);
    expect(byJob.get('ceramist')!.boost).toBeCloseTo(0.35, 5);
    expect(byJob.get('paper_maker')!.boost).toBeCloseTo(0.35, 5);
  });
});
