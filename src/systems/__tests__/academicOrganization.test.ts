import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getPopulationCapacityState } from '../engineLogic.js';
import { JOBS } from '../../data/jobs.js';
import { TECHNOLOGIES, TECH_PERIODS } from '../../data/technologies.js';
import { getBuildingType } from '../../data/buildings.js';

const children = ['school_supply', 'dramatic_works', 'professional_explorers'] as const;
// Electricity and zinc share the era; the steam techs after them live in the Steam Age.
const steamLine = ['electricity', 'zinc_supply'] as const;
// The influence compaction tech shares the era too.
const compactionLine = ['influence_compaction'] as const;
// The diviner dedication tech and the two divinations it grants share it too.
const divinerLine = ['diviner_dedication', 'divination_heavens', 'divination_deep'] as const;

describe('the academic organization line', () => {
  it('sits in the era after the victorian age, behind three victorian-era techs', () => {
    expect.assertions(5);
    const root = TECHNOLOGIES.academic_organization;
    expect(root.prereqs).toEqual(expect.arrayContaining(['steel_press', 'medicine', 'research_lab']));
    expect(root.period).toBe('belle_epoque');
    expect(TECH_PERIODS.belle_epoque.order).toBeGreaterThan(TECH_PERIODS.victorian.order);
    expect(Object.values(TECHNOLOGIES).filter((t) => t.period === 'belle_epoque').map((t) => t.id).sort())
      .toEqual(['academic_organization', 'artisans', ...children, ...steamLine, ...compactionLine, ...divinerLine].sort());
    expect(root.researchCost).toBeGreaterThan(0);
  });

  it('opens three techs, each needing academic organization', () => {
    expect.assertions(children.length);
    for (const id of children) {
      expect(TECHNOLOGIES[id].prereqs).toContain('academic_organization');
    }
  });
});

describe('the school supply depot', () => {
  const techs = ['paper_making', 'school_supply'];

  it('adds a supply administrator and a paper maker slot beside the paper mill\'s own', () => {
    expect.assertions(3);
    const depot = getBuildingType('school_supply_depot')!;
    expect(depot.category).toBe('Crafts');

    const engine = new GameEngine(createTestWorld({
      buildings: ['paper_mill', 'school_supply_depot', 'school_supply_depot'],
      researchedTechs: techs,
    }));
    const jobs = engine.getState().jobs;
    expect(jobs['supply_administrator']!.capacity).toBe(2);
    expect(jobs['paper_maker']!.capacity).toBe(1 + 2 * depot.extraJobSlots!['paper_maker']!);
  });

  it('keeps the slots when another building is added later', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['paper_mill', 'school_supply_depot'],
      researchedTechs: techs,
      resources: { wood: 1000, stone: 1000 },
    }));
    const before = engine.getState().jobs['paper_maker']!.capacity;
    engine.addBuilding('paper_mill');
    expect(engine.getState().jobs['paper_maker']!.capacity).toBe(before + 1);
  });

  it('administrators lift paper makers, philosophers and scribes', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      workers: { supply_administrator: 2, paper_maker: 1, philosopher: 1, scribe: 1 },
      // The administrators eat manuscripts, which have no storage until Manuscript Binding.
      researchedTechs: [...techs, 'manuscript_binding', 'philosophy', 'clay_making'],
      resources: { wood: 100, paper: 100, clay: 100, discourse: 100, manuscript: 20 },
    }));
    const rates = JOBS['supply_administrator']!.boosts!.byTech!['school_supply'] as Record<string, number>;
    const cases: Array<[string, 'paper' | 'research' | 'manuscript']> = [
      ['paper_maker', 'paper'],
      ['philosopher', 'research'],
      ['scribe', 'manuscript'],
    ];
    for (const [job, resource] of cases) {
      expect(engine.getJobProductionBoosts(job, resource).tool).toBeCloseTo(1 + 2 * rates[job]!);
    }
  });
});

describe('dramatic works', () => {
  it('dramaturges lift painters and sculptors', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      workers: { dramaturge: 2, artist: 1, sculptor: 1 },
      researchedTechs: ['dramatic_works'],
      resources: { plays: 100, manuscript: 100, paper: 100, clay: 100 },
    }));
    const rates = JOBS['dramaturge']!.boosts!.byTech!['dramatic_works'] as Record<string, number>;
    expect(engine.getJobProductionBoosts('artist', 'painting').tool).toBeCloseTo(1 + 2 * rates['artist']!);
    expect(engine.getJobProductionBoosts('sculptor', 'sculpture').tool).toBeCloseTo(1 + 2 * rates['sculptor']!);
  });
});

describe('professional explorers', () => {
  const upgrade = JOBS['explorer']!.techUpgrades![0]!;

  it('triples the explorer\'s map making and charges paper for it', () => {
    expect.assertions(4);
    const plain = new GameEngine(createTestWorld({ workers: { explorer: 1 } })).getState().jobs['explorer']!;
    const pro = new GameEngine(createTestWorld({
      workers: { explorer: 1 },
      researchedTechs: ['professional_explorers'],
    })).getState().jobs['explorer']!;

    expect(plain.consumption.paper).toBe(0);
    expect(pro.consumption.paper).toBe(upgrade.consumption!.paper);
    expect(pro.production.geo_knowledge).toBeCloseTo(JOBS['explorer']!.production.geo_knowledge! * upgrade.productionMultiplier!);
    expect(plain.production.geo_knowledge).toBeCloseTo(JOBS['explorer']!.production.geo_knowledge!);
  });

  it('applies the upgrade the moment the tech is researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      workers: { explorer: 1 },
      researchedTechs: ['academic_organization'],
      resources: { research: TECHNOLOGIES.professional_explorers.researchCost },
    }));
    expect(engine.getState().jobs['explorer']!.consumption.paper).toBe(0);
    engine.researchTechnology('professional_explorers');
    expect(engine.getState().jobs['explorer']!.consumption.paper).toBe(upgrade.consumption!.paper);
  });

  it('adds housing at the explorer\'s guild', () => {
    expect.assertions(2);
    const world = (techs: string[]) => new GameEngine(createTestWorld({
      buildings: ['explorers_guild', 'explorers_guild'],
      researchedTechs: techs,
    })).getState();
    const base = getPopulationCapacityState(world([]));
    const housing = getBuildingType('explorers_guild')!.housingBonusUpgrades![0]!.housing;
    expect(getPopulationCapacityState(world(['professional_explorers']))).toBe(base + 2 * housing);
    expect(housing).toBeGreaterThan(0);
  });

  it('explorers that cannot afford their paper stop mapping', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      workers: { explorer: 1, brazier_tender: 1 },
      buildings: ['explorers_guild', 'brazier'],
      researchedTechs: ['bronze_alloy', 'exploration', 'bronze_machete', 'professional_explorers'],
      resources: { paper: 0, bronze: 100, geo_knowledge: 0 },
    }));
    engine.runTicks(5);
    expect(engine.getState().resources.geo_knowledge).toBe(0);

    engine.getState().resources.paper = 100;
    engine.runTicks(5);
    expect(engine.getState().resources.geo_knowledge).toBeGreaterThan(0);
  });
});
