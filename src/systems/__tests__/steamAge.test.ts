import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { isBoostTargetOnState, isJobSteamPoweredState } from '../engineLogic.js';
import { DEFAULT_SPECIES_ID, SPECIES } from '../../data/species.js';
import { createTestWorld } from './testWorld.js';
import { JOBS } from '../../data/jobs.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { STORIES, SKILL_ENTRY_ID_PREFIX } from '../../data/story.js';
import { isSkillHidden } from '../../data/skills.js';
import { RESOURCES } from '../../data/resources.js';
import { deserializePayload, serializeState } from '../saveSystem.js';

/**
 * The steam line: electricity fails and leaves a hidden skill, which opens
 * zinc and brass, then steam parts, then the steam engineer, whose boost the
 * player configures per target.
 */

const HUMAN_BASE_STATS = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!.baseStats;
const ENGINEER = JOBS['steam_engineer']!;
// A tech whose rates are all 0 only lets a job work (the oil driller); it is not a manufacturer boost.
const TARGET_TECHS = Object.entries(ENGINEER.boosts!.byTech!)
  .filter(([, targets]) => Object.values(targets).some((rate) => rate > 0))
  .map(([techId]) => techId);
const EXTRA = ENGINEER.targetConfig!.consumptionPerExtraTarget;

/** A world with the steam targets researched and an engineer on the clock. */
const engineerWorld = (techs: readonly string[], workers = 1): GameEngine =>
  new GameEngine(createTestWorld({
    buildings: ['steam_engine_house'],
    // Coal and steam parts have no storage until their techs are researched.
    // The powered jobs' inputs have no storage until their techs are researched.
    researchedTechs: ['coal_mining', 'steam_parts', 'mining', 'iron_mining', 'iron_smelting', 'steel_production', 'zinc_supply', 'masonry', ...techs],
    workers: { steam_engineer: workers },
    resources: { coal: 100, steam_parts: 100, copper: 100, tin: 100, iron_ore: 100, iron: 100, zinc: 100, lime: 100, stone: 100, wood: 100 },
  }));

const engineerConsumption = (engine: GameEngine): { coal: number; steam_parts: number } => {
  const consumption = engine.getState().jobs['steam_engineer']!.consumption;

  return { coal: consumption.coal, steam_parts: consumption.steam_parts };
};

describe('the steam tech line', () => {
  it('chains electricity and zinc in the Belle Époque into steam parts and the steam engine in the Steam Age', () => {
    expect.assertions(11);
    expect(TECHNOLOGIES.electricity.prereqs).toEqual(['professional_explorers']);
    expect(TECHNOLOGIES.zinc_supply.prereqs).toContain('professional_explorers');
    expect(TECHNOLOGIES.zinc_supply.requiresSkills).toEqual(['electric_useless']);
    expect(TECHNOLOGIES.steam_parts.prereqs).toEqual(['zinc_supply']);
    expect(TECHNOLOGIES.steam_engine.prereqs).toEqual(['steam_parts']);
    for (const id of ['electricity', 'zinc_supply']) {
      expect(TECHNOLOGIES[id as keyof typeof TECHNOLOGIES].period, id).toBe('belle_epoque');
    }
    for (const id of ['steam_parts', 'steam_engine']) {
      expect(TECHNOLOGIES[id as keyof typeof TECHNOLOGIES].period, id).toBe('steam_age');
    }
    expect(TARGET_TECHS).toHaveLength(6);
    expect(TARGET_TECHS.every((id) => (TECHNOLOGIES[id as keyof typeof TECHNOLOGIES].prereqs as string[]).includes('steam_engine'))).toBe(true);
  });

  it('every steam target tech is a steam age tech that costs more than steam parts', () => {
    expect.assertions(TARGET_TECHS.length * 2);
    for (const id of TARGET_TECHS) {
      const tech = TECHNOLOGIES[id as keyof typeof TECHNOLOGIES];
      expect(tech.period, id).toBe('steam_age');
      expect(tech.researchCost, id).toBeGreaterThan(TECHNOLOGIES.steam_parts.researchCost);
    }
  });
});

describe('electricity and the electric_useless skill', () => {
  it('researching electricity fires the story once and grants the hidden skill without a log entry', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['professional_explorers'],
      resources: { research: TECHNOLOGIES.electricity.researchCost },
    }));

    expect(engine.researchTechnology('electricity')).toBe(true);
    expect(engine.hasSkill('electric_useless')).toBe(true);
    expect(isSkillHidden('electric_useless')).toBe(true);
    expect(engine.hasStoryEntry(STORIES.electricity.id)).toBe(true);
    expect(engine.getStoryLog().some((e) => e.id === `${SKILL_ENTRY_ID_PREFIX}electric_useless`)).toBe(false);
  });

  it('a world that knows the skill cannot research electricity and does not count it', () => {
    expect.assertions(3);
    const base = {
      researchedTechs: ['professional_explorers'],
      resources: { research: TECHNOLOGIES.electricity.researchCost },
    };
    const without = new GameEngine(createTestWorld(base));
    const known = new GameEngine(createTestWorld({ ...base, skills: ['electric_useless'] }));

    expect(known.canResearch('electricity')).toBe(false);
    expect(known.researchTechnology('electricity')).toBe(false);
    expect(known.getResearchableTechCount().visible).toBe(without.getResearchableTechCount().visible - 1);
  });

  it('the skill survives a save, and zinc supply is gated by it', () => {
    expect.assertions(4);
    const world = {
      researchedTechs: ['professional_explorers'],
      resources: { research: TECHNOLOGIES.zinc_supply.researchCost },
    };
    const lacking = new GameEngine(createTestWorld(world));
    expect(lacking.canResearch('zinc_supply')).toBe(false);

    const known = new GameEngine(createTestWorld({ ...world, skills: ['electric_useless'] }));
    expect(known.canResearch('zinc_supply')).toBe(true);
    expect(known.researchTechnology('zinc_supply')).toBe(true);

    const loaded = deserializePayload(serializeState(known.getState()));
    expect(loaded.prestige.skills).toContain('electric_useless');
  });
});

describe('zinc, brass and steam parts', () => {
  it('the zinc miner is slower than the copper miner', () => {
    expect.assertions(1);
    expect(JOBS['zinc_miner']!.production.zinc).toBeLessThan(JOBS['copper_miner']!.production.copper!);
  });

  it('the brass caster consumes copper and zinc to make brass', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['brass_foundry'],
      researchedTechs: ['zinc_supply', 'mining'],
      workers: { brass_caster: 1 },
      resources: { copper: 50, zinc: 50 },
    }));
    engine.runTicks(1);
    const resources = engine.getState().resources;

    expect(resources.brass).toBeCloseTo(JOBS['brass_caster']!.production.brass!);
    expect(resources.copper).toBeCloseTo(50 - JOBS['brass_caster']!.consumption.copper!);
    expect(resources.zinc).toBeCloseTo(50 - JOBS['brass_caster']!.consumption.zinc!);
  });

  it('the steam fitter turns its metals and coal straight into steam parts', () => {
    expect.assertions(5);
    const fitter = JOBS['steam_fitter']!;
    expect(Object.keys(fitter.consumption)).toEqual(expect.arrayContaining(['brass', 'copper', 'steel']));
    expect(Object.keys(fitter.production)).toEqual(['steam_parts']);
    const engine = new GameEngine(createTestWorld({
      buildings: ['steam_works'],
      researchedTechs: ['steam_parts', 'zinc_supply', 'mining', 'steel_production'],
      workers: { steam_fitter: 1 },
      resources: Object.fromEntries(Object.keys(fitter.consumption).map((key) => [key, 50])),
    }));
    engine.runTicks(1);
    const resources = engine.getState().resources;

    expect(resources.steam_parts).toBeCloseTo(fitter.production.steam_parts!);
    expect(resources.steel).toBeCloseTo(50 - fitter.consumption.steel!);
    expect(resources.brass).toBeCloseTo(50 - fitter.consumption.brass!);
  });

  it('steam parts are worth more than the goods a fitter eats', () => {
    expect.assertions(1);
    const fitter = JOBS['steam_fitter']!;
    const eaten = Object.entries(fitter.consumption)
      .reduce((sum, [key, amount]) => sum + amount * RESOURCES[key as keyof typeof RESOURCES].baseFactor, 0);
    const made = fitter.production.steam_parts! * RESOURCES.steam_parts.baseFactor;

    expect(made).toBeGreaterThan(eaten);
  });
});

describe('the steam engineer', () => {
  it('is a heavy consumer: one engineer eats more coal than a coal miner digs', () => {
    expect.assertions(2);
    expect(ENGINEER.consumption.coal!).toBeGreaterThan(JOBS['coal_miner']!.production.coal!);
    expect(ENGINEER.consumption.steam_parts!).toBeGreaterThan(JOBS['steam_fitter']!.production.steam_parts!);
  });

  it('scales its consumption 1.0, 1.75, 2.5, 3.25, 4.0, 4.75 by the number of targets', () => {
    expect.assertions(TARGET_TECHS.length * 2);
    const engine = engineerWorld(TARGET_TECHS);
    // Start from nothing chosen, then switch targets on one at a time.
    for (const tech of TARGET_TECHS) {engine.setBoostTarget('steam_engineer', tech, false);}

    TARGET_TECHS.forEach((tech, index) => {
      engine.setBoostTarget('steam_engineer', tech, true);
      const scale = [1, 1.75, 2.5, 3.25, 4, 4.75][index]!;
      expect(engineerConsumption(engine).coal).toBeCloseTo(ENGINEER.consumption.coal! * scale);
      expect(engineerConsumption(engine).steam_parts).toBeCloseTo(ENGINEER.consumption.steam_parts! * (1 + EXTRA * index));
    });
  });

  it('boosts only the enabled targets, and only researched ones can be enabled', () => {
    expect.assertions(6);
    const engine = engineerWorld(['steam_bronze', 'steam_brass']);
    engine.setBoostTarget('steam_engineer', 'steam_bronze', false);
    engine.setBoostTarget('steam_engineer', 'steam_brass', true);
    const jobsBoosted = () => engine.getGranterBreakdown('steam_engineer')!.entries.map((e) => e.jobId);

    expect(jobsBoosted()).toEqual(['brass_caster']);
    // A target whose tech is not researched is ignored.
    engine.setBoostTarget('steam_engineer', 'steam_iron', true);
    expect(jobsBoosted()).toEqual(['brass_caster']);

    engine.setBoostTarget('steam_engineer', 'steam_bronze', true);
    expect(jobsBoosted().sort()).toEqual(['brass_caster', 'bronze_caster']);
    // Only the brass caster's tech is paid for beyond the first target.
    expect(engineerConsumption(engine).coal).toBeCloseTo(ENGINEER.consumption.coal! * (1 + EXTRA));
    engine.setBoostTarget('steam_engineer', 'steam_brass', false);
    engine.setBoostTarget('steam_engineer', 'steam_bronze', false);
    expect(jobsBoosted()).toEqual([]);
    expect(engineerConsumption(engine).coal).toBe(0);
  });

  it('with every target unchecked it consumes nothing, boosts nothing and warns', () => {
    expect.assertions(6);
    const engine = engineerWorld(['steam_bronze']);
    expect(engine.getJobWarnings()).toEqual([]);
    engine.setBoostTarget('steam_engineer', 'steam_bronze', false);
    engine.runTicks(1);
    const resources = engine.getState().resources;

    expect(engineerConsumption(engine)).toEqual({ coal: 0, steam_parts: 0 });
    expect(resources.coal).toBeCloseTo(100);
    expect(resources.steam_parts).toBeCloseTo(100);
    expect(engine.getJobWarnings()).toEqual([{ kind: 'idle_booster', jobId: 'steam_engineer' }]);
    engine.setBoostTarget('steam_engineer', 'steam_bronze', true);
    expect(engine.getJobWarnings()).toEqual([]);
  });

  it('an unstaffed engineer, or one with a target, does not warn', () => {
    expect.assertions(2);
    const unstaffed = engineerWorld([], 0);
    expect(unstaffed.getJobWarnings()).toEqual([]);
    const working = engineerWorld(['steam_iron']);
    expect(working.getJobWarnings()).toEqual([]);
  });

  it('a disabled target runs at its plain rate, an enabled one at the boosted rate', () => {
    expect.assertions(2);
    const world = (enabled: boolean): GameEngine => {
      const engine = new GameEngine(createTestWorld({
        buildings: ['steam_engine_house', 'copper_kiln'],
        researchedTechs: ['steam_bronze', 'bronze_alloy', 'mining'],
        workers: { steam_engineer: 1, bronze_caster: 1 },
        resources: { coal: 100, steam_parts: 100, copper: 100, tin: 100 },
      }));
      engine.setBoostTarget('steam_engineer', 'steam_bronze', enabled);

      return engine;
    };
    const on = world(true);
    const off = world(false);
    on.runTicks(1);
    off.runTicks(1);

    expect(off.getState().resources.bronze).toBeCloseTo(JOBS['bronze_caster']!.production.bronze!);
    const rate = (ENGINEER.boosts!.byTech!['steam_bronze'] as Record<string, number>)['bronze_caster']!;
    expect(on.getState().resources.bronze).toBeCloseTo(JOBS['bronze_caster']!.production.bronze! * (1 + rate));
  });

  it('pays the scaled upkeep out of the stockpile each tick', () => {
    expect.assertions(2);
    const engine = engineerWorld(['steam_bronze', 'steam_iron']);
    engine.setBoostTarget('steam_engineer', 'steam_iron', true);
    engine.runTicks(1);
    const resources = engine.getState().resources;

    expect(resources.coal).toBeCloseTo(100 - ENGINEER.consumption.coal! * (1 + EXTRA));
    expect(resources.steam_parts).toBeCloseTo(100 - ENGINEER.consumption.steam_parts! * (1 + EXTRA));
  });

  it('a powered job consumes by the consumptive rate and produces by the output rate, per engineer', () => {
    expect.assertions(4);
    const mixer = JOBS['concrete_mixer_job']!;
    const rate = (ENGINEER.boosts!.byTech!['steam_concrete'] as Record<string, number>)['concrete_mixer_job']!;
    const consRate = ENGINEER.consumptiveBoost!.byTech['steam_concrete']!['concrete_mixer_job']!;
    const run = (engineers: number): { concrete: number; lime: number } => {
      const engine = new GameEngine(createTestWorld({
        buildings: ['steam_engine_house', 'concrete_mixer'],
        researchedTechs: ['coal_mining', 'steam_parts', 'masonry', 'steam_concrete'],
        workers: { steam_engineer: engineers, concrete_mixer_job: 2 },
        resources: { coal: 100, steam_parts: 100, lime: 100, stone: 100 },
      }));
      engine.runTicks(1);
      const resources = engine.getState().resources;

      return { concrete: resources.concrete, lime: 100 - resources.lime };
    };
    const one = run(1);
    const two = run(2);

    // Each scales additively per engineer by its own rate.
    expect(one.concrete).toBeCloseTo(2 * mixer.production.concrete! * (1 + rate));
    expect(one.lime).toBeCloseTo(2 * mixer.consumption.lime! * (1 + consRate));
    expect(two.concrete).toBeCloseTo(2 * mixer.production.concrete! * (1 + 2 * rate));
    expect(two.lime).toBeCloseTo(2 * mixer.consumption.lime! * (1 + 2 * consRate));
  });

  it('gives every powered target a consumptive rate that sits just below its output rate', () => {
    expect.assertions(12);
    const output = ENGINEER.boosts!.byTech as Record<string, Record<string, number>>;
    const consumptive = ENGINEER.consumptiveBoost!.byTech;

    for (const [tech, targets] of Object.entries(output)) {
      for (const [jobId, rate] of Object.entries(targets).filter(([, r]) => r > 0)) {
        expect(consumptive[tech]![jobId]!).toBeGreaterThan(0);
        expect(consumptive[tech]![jobId]!).toBeLessThan(rate);
      }
    }
  });

  it('leaves the smiths output-only', () => {
    expect.assertions(3);
    for (const smith of ['brazier_tender', 'blacksmith']) {
      expect(JOBS[smith]?.consumptiveBoost).toBeUndefined();
    }
    const engine = new GameEngine(createTestWorld({
      buildings: ['steam_engine_house'],
      researchedTechs: ['bronze_hoe'],
      workers: { farmer: 1 },
    }));

    expect(engine.getJobConsumptionBoost('farmer')).toBe(1);
  });

  it('only the steam boost scales consumption, and a target that is off consumes normally', () => {
    expect.assertions(2);
    const mixer = JOBS['concrete_mixer_job']!;
    const engine = new GameEngine(createTestWorld({
      buildings: ['steam_engine_house', 'concrete_mixer'],
      researchedTechs: ['coal_mining', 'steam_parts', 'masonry', 'steam_concrete', 'steel_mixer', 'steel_production'],
      workers: { steam_engineer: 1, concrete_mixer_job: 1 },
      resources: { coal: 100, steam_parts: 100, lime: 100, stone: 100 },
    }));
    engine.setBoostTarget('steam_engineer', 'steam_concrete', false);
    engine.runTicks(1);

    expect(100 - engine.getState().resources.lime).toBeCloseTo(mixer.consumption.lime!);
    expect(engine.getJobProductionBoosts('concrete_mixer_job', 'concrete').tool).toBeCloseTo(1);
  });

  it('a powered job that cannot pay its scaled inputs stalls', () => {
    expect.assertions(2);
    const mixer = JOBS['concrete_mixer_job']!;
    const consRate = ENGINEER.consumptiveBoost!.byTech['steam_concrete']!['concrete_mixer_job']!;
    // Enough lime for the plain rate, not for the boosted one.
    const lime = mixer.consumption.lime! * (1 + consRate / 2);
    const engine = new GameEngine(createTestWorld({
      buildings: ['steam_engine_house', 'concrete_mixer'],
      researchedTechs: ['coal_mining', 'steam_parts', 'masonry', 'steam_concrete'],
      workers: { steam_engineer: 1, concrete_mixer_job: 1 },
      resources: { coal: 100, steam_parts: 100, lime, stone: 100 },
    }));
    engine.runTicks(1);

    expect(engine.getState().resources.concrete).toBe(0);
    expect(engine.getState().resources.lime).toBeCloseTo(lime);
  });

  it('with no target on, the engineer consumes nothing at all', () => {
    expect.assertions(1);
    const engine = engineerWorld(['steam_bronze', 'steam_steel']);
    engine.setBoostTarget('steam_engineer', 'steam_bronze', false);
    engine.setBoostTarget('steam_engineer', 'steam_steel', false);

    expect(Object.values(engine.getState().jobs['steam_engineer']!.consumption).every((amount) => amount === 0)).toBe(true);
  });

  it('in the first loop every researched target is on, including ones researched later', () => {
    expect.assertions(4);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['steam_engine', 'iron_smelting', 'bronze_alloy', 'steel_production'],
      resources: { research: 100000 },
    }));
    const enabled = () => engine.getBoostTargets('steam_engineer')!.targets.map((t) => t.enabled);
    engine.researchTechnology('steam_iron');
    expect(enabled()).toEqual([true]);
    engine.researchTechnology('steam_bronze');
    expect(enabled()).toEqual([true, true]);
    // Each first sight is recorded as a preference.
    expect(engine.getState().prestige.boostPreferences['steam_engineer']).toEqual({ steam_iron: true, steam_bronze: true });
    expect(engineerConsumption(engine).coal).toBeCloseTo(ENGINEER.consumption.coal! * (1 + EXTRA));
  });

  it('unchecking a target records the preference and leaves the others on', () => {
    expect.assertions(2);
    const engine = engineerWorld(['steam_bronze', 'steam_iron']);
    engine.setBoostTarget('steam_engineer', 'steam_iron', false);

    expect(engine.getBoostTargets('steam_engineer')!.targets.map((t) => [t.techId, t.enabled])).toEqual([
      ['steam_bronze', true],
      ['steam_iron', false],
    ]);
    expect(engine.getState().prestige.boostPreferences['steam_engineer']!['steam_iron']).toBe(false);
  });

  it('the preferences survive time travel; a target never seen before is off in later loops', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      researchedTechs: ['astronomy', 'steam_bronze', 'steam_iron'],
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }));
    engine.setBoostTarget('steam_engineer', 'steam_bronze', true);
    engine.setBoostTarget('steam_engineer', 'steam_iron', false);
    engine.beginRebirth();
    engine.confirmRebirth();

    const prefs = engine.getState().prestige.boostPreferences['steam_engineer'];
    expect(prefs).toEqual({ steam_bronze: true, steam_iron: false });
    expect(engine.getState().prestige.rebirthCount).toBe(1);

    // Back in a later loop, the recorded choices apply as targets are researched.
    engine.getState().researchedTechnologies.push('steam_bronze', 'steam_iron', 'steam_paper');
    const on = (id: string) => isBoostTargetOnState(engine.getState(), 'steam_engineer', id);
    expect(on('steam_bronze')).toBe(true);
    expect(on('steam_iron')).toBe(false);
    // Never seen: off after the first loop.
    expect(on('steam_paper')).toBe(false);
  });

  it('offers no configuration for an ordinary job', () => {
    expect.assertions(2);
    const engine = engineerWorld(TARGET_TECHS);

    expect(engine.getBoostTargets('steelsmith')).toBeNull();
    engine.setBoostTarget('steelsmith', 'steel_hoe', true);
    expect(engine.getState().prestige.boostPreferences['steelsmith']).toBeUndefined();
  });

  it('the choice survives a save and a load', () => {
    expect.assertions(2);
    const engine = engineerWorld(TARGET_TECHS);
    engine.setBoostTarget('steam_engineer', 'steam_iron', true);
    const loaded = deserializePayload(serializeState(engine.getState()));
    const restored = new GameEngine(loaded);

    expect(loaded.prestige.boostPreferences['steam_engineer']).toEqual(engine.getState().prestige.boostPreferences['steam_engineer']);
    expect(engineerConsumption(restored).coal).toBeCloseTo(engineerConsumption(engine).coal);
  });
});

describe('isJobSteamPoweredState', () => {
  const powered = (engine: GameEngine, jobId: string) => isJobSteamPoweredState(engine.getState(), jobId);

  it('is true for a target job of a researched, switched-on tech while an engineer works', () => {
    expect.assertions(2);

    const engine = engineerWorld(['steam_engine', 'steam_bronze']);

    expect(powered(engine, 'bronze_caster')).toBe(true);
    expect(powered(engine, 'steelworker')).toBe(false);
  });

  it('is false with no engineer working', () => {
    expect.assertions(1);
    expect(powered(engineerWorld(['steam_engine', 'steam_bronze'], 0), 'bronze_caster')).toBe(false);
  });

  it('is false when the target is switched off or its tech is not researched', () => {
    expect.assertions(2);

    const engine = engineerWorld(['steam_engine', 'steam_bronze']);

    engine.setBoostTarget('steam_engineer', 'steam_bronze', false);
    expect(powered(engine, 'bronze_caster')).toBe(false);
    expect(powered(engineerWorld(['steam_engine']), 'bronze_caster')).toBe(false);
  });
});
