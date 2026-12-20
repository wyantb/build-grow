import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { getBuildingType } from '../../data/buildings.js';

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
