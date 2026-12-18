import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getDivinerEfficiencyState } from '../manaSystem.js';
import { getJobWarnings } from '../jobWarnings.js';
import { JOBS } from '../../data/jobs.js';
import { isSkillHidden } from '../../data/skills.js';
import { RESOURCES } from '../../data/resources.js';
import { STORIES } from '../../data/story.js';
import { TECHNOLOGIES, TECH_PERIODS } from '../../data/technologies.js';
import { DIVINER_AETHER_NEED, DIVINER_MIN_EFFICIENCY } from '../../data/mana.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import type { WorldState } from '../../types/worldState.js';

const OIL_TECHS = ['coal_mining', 'steam_parts', 'steam_engine', 'diviner_dedication', 'divination_deep', 'divination_oil', 'drill_oil'];

interface OilWorldOptions {
  drillers?: number;
  engineers?: number;
  diviners?: number;
  pool?: number;
  oil?: number;
  engineerOn?: boolean;
  divinerOn?: boolean;
}

/** A world with a derrick, an engine house, a pavilion and the oil techs. */
const oilWorld = ({ drillers = 1, engineers = 1, diviners = 1, pool = 1000, oil = 0, engineerOn = true, divinerOn = true }: OilWorldOptions = {}): WorldState => {
  const world = createTestWorld({
    population: 10,
    buildings: ['steam_drill_derrick', 'steam_engine_house', 'scrying_pavilion'],
    researchedTechs: OIL_TECHS,
    workers: { oil_driller: drillers, steam_engineer: engineers, diviner: diviners },
    resources: { coal: 100, steam_parts: 100, oil },
  });
  world.worldMana = pool;
  world.lastPulseTime = 1e9;
  world.prestige.boostPreferences = {
    steam_engineer: { drill_oil: engineerOn },
    diviner: { divination_oil: divinerOn },
  };

  return world;
};

const oilRate = (engine: GameEngine): number => engine.getTickRates().oil;

describe('the Fusion Age oil line', () => {
  it('puts Divine for Oil and Drill for Oil in the Fusion Age', () => {
    expect.assertions(6);
    expect(TECH_PERIODS.fusion_age.name).toBe('Fusion Age');
    expect(TECHNOLOGIES.divination_oil.period).toBe('fusion_age');
    expect(TECHNOLOGIES.drill_oil.period).toBe('fusion_age');
    expect(TECHNOLOGIES.divination_oil.prereqs).toEqual(['professional_explorers', 'steam_engine', 'divination_deep']);
    expect(TECHNOLOGIES.drill_oil.prereqs).toEqual(['divination_oil']);
    expect(TECHNOLOGIES.drill_oil.researchCost).toBeLessThan(TECHNOLOGIES.divination_oil.researchCost);
  });

  it('fires a story beat once when Divine for Oil is researched', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['professional_explorers', 'steam_engine', 'divination_deep'],
      resources: { research: 1e9 },
    }));

    expect(engine.hasStoryEntry(STORIES.divineOil.id)).toBe(false);
    engine.researchTechnology('divination_oil');
    expect(engine.hasStoryEntry(STORIES.divineOil.id)).toBe(true);
  });

  it('grants the hidden knows_oil_dissipates skill when Divine for Oil is researched', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['professional_explorers', 'steam_engine', 'divination_deep'],
      resources: { research: 1e9 },
    }));

    expect(engine.hasSkill('knows_oil_dissipates')).toBe(false);
    engine.researchTechnology('divination_oil');
    expect(engine.hasSkill('knows_oil_dissipates')).toBe(true);
    expect(isSkillHidden('knows_oil_dissipates')).toBe(true);
  });

  it('gives the oil driller no production without a steam engineer', () => {
    expect.assertions(1);
    expect(oilRate(new GameEngine(oilWorld({ engineers: 0 })))).toBe(0);
  });

  it('gives the oil driller no production without a diviner', () => {
    expect.assertions(1);
    expect(oilRate(new GameEngine(oilWorld({ diviners: 0 })))).toBe(0);
  });

  it('gives no oil while the engineer or the diviner has the oil option off', () => {
    expect.assertions(2);
    expect(oilRate(new GameEngine(oilWorld({ engineerOn: false })))).toBe(0);
    expect(oilRate(new GameEngine(oilWorld({ divinerOn: false })))).toBe(0);
  });

  it('is not powered by Divine the Deep, even though the derrick sits in the Mines district', () => {
    expect.assertions(2);
    const world = oilWorld();
    world.prestige.boostPreferences = {
      steam_engineer: { drill_oil: true },
      diviner: { divination_deep: true, divination_oil: false },
    };
    const engine = new GameEngine(world);

    expect(oilRate(engine)).toBe(0);
    expect(engine.getBoostTargets('diviner')?.targets.find((t) => t.techId === 'divination_deep')?.jobNames).not.toContain('Oil Driller');
  });

  it('counts Divine for Oil as an extra divination in the diviner\'s aether pull', () => {
    expect.assertions(1);
    const world = oilWorld();
    world.prestige.boostPreferences = {
      steam_engineer: { drill_oil: true },
      diviner: { divination_deep: true, divination_oil: true },
    };

    expect(new GameEngine(world).getBoostTargets('diviner')?.aetherPullMultiplier)
      .toBeCloseTo(1 + JOBS['diviner']!.targetConfig!.consumptionPerExtraTarget, 8);
  });

  it('produces oil with both boosters powering the driller, at the catalog rate when the diviners are well fed', () => {
    expect.assertions(2);
    const engine = new GameEngine(oilWorld());

    expect(getDivinerEfficiencyState(engine.getState())).toBe(1);
    expect(oilRate(engine)).toBeCloseTo(JOBS['oil_driller']!.production.oil!, 5);
  });

  it('takes a haircut when the diviners barely capture enough aether', () => {
    expect.assertions(3);
    // One diviner captures pool × 0.0045: size the pool so it just clears the need.
    const barely = new GameEngine(oilWorld({ pool: (DIVINER_AETHER_NEED / 0.0045) * 1.001 }));
    const efficiency = getDivinerEfficiencyState(barely.getState());

    expect(efficiency).toBeCloseTo(DIVINER_MIN_EFFICIENCY, 2);
    expect(efficiency).toBeLessThan(1);
    expect(oilRate(barely)).toBeCloseTo(JOBS['oil_driller']!.production.oil! * efficiency, 5);
  });

  it('gives no oil when the diviners are starved of aether', () => {
    expect.assertions(1);
    expect(oilRate(new GameEngine(oilWorld({ pool: 1 })))).toBe(0);
  });

  it('warns a staffed driller that lacks a booster', () => {
    expect.assertions(2);
    const unpowered = new GameEngine(oilWorld({ diviners: 0 }));
    const powered = new GameEngine(oilWorld());

    expect(getJobWarnings(unpowered.getState()).some((w) => w.kind === 'unpowered_driller')).toBe(true);
    expect(getJobWarnings(powered.getState()).some((w) => w.kind === 'unpowered_driller')).toBe(false);
  });
});

describe('oil dissipation', () => {
  it('halves an idle stock over the half-life', () => {
    expect.assertions(1);
    const engine = new GameEngine(oilWorld({ drillers: 0, oil: 400 }));

    engine.runTicks(RESOURCES.oil.halfLifeSeconds * TICKS_PER_SECOND);
    expect(engine.getState().resources.oil).toBeCloseTo(200, 3);
  });

  it('reports the dissipation in the rate, so a full stock of idle oil shows a loss', () => {
    expect.assertions(2);
    const engine = new GameEngine(oilWorld({ drillers: 0, oil: 400 }));
    const share = 1 - 0.5 ** (1 / (RESOURCES.oil.halfLifeSeconds * TICKS_PER_SECOND));

    expect(oilRate(engine)).toBeCloseTo(-400 * share, 6);
    expect(engine.getResourceBreakdown('oil').consumers.some((c) => c.label === 'Dissipation')).toBe(true);
  });

  it('settles drilled oil where production balances dissipation', () => {
    expect.assertions(2);
    // A huge pool keeps the diviner at full efficiency for the whole run.
    const engine = new GameEngine(oilWorld({ pool: 1e12 }));
    const share = 1 - 0.5 ** (1 / (RESOURCES.oil.halfLifeSeconds * TICKS_PER_SECOND));
    const equilibrium = JOBS['oil_driller']!.production.oil! / share;

    // Keep the engineer's upkeep topped up.
    for (let i = 0; i < 40; i++) {
      Object.assign(engine.getState().resources, { coal: 100, steam_parts: 100 });
      engine.runTicks(50);
    }
    expect(equilibrium).toBeLessThan(500);
    expect(engine.getState().resources.oil).toBeCloseTo(equilibrium, 1);
  });

  it('drains a small stock to nothing instead of shrinking forever', () => {
    expect.assertions(1);
    const engine = new GameEngine(oilWorld({ drillers: 0, oil: 0.5 }));

    engine.runTicks(5000);
    expect(engine.getState().resources.oil).toBe(0);
  });

  it('leaves stable resources alone', () => {
    expect.assertions(1);
    const engine = new GameEngine(oilWorld({ drillers: 0 }));
    engine.getState().resources.stone = 100;

    engine.runTicks(50);
    expect(engine.getState().resources.stone).toBeCloseTo(100, 5);
  });
});
