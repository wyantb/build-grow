import { describe, expect, it } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { getAetherEfficiencyState, getManaCaptures } from '../manaSystem.js';
import { getJobWarnings } from '../jobWarnings.js';
import { getBuildingType } from '../../data/buildings.js';
import { JOBS } from '../../data/jobs.js';
import { RESOURCES } from '../../data/resources.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { createInitialState } from '../../types/worldState.js';
import type { WorldState } from '../../types/worldState.js';

interface InfuserWorldOptions {
  infusers?: number;
  diviners?: number;
  shamans?: number;
  pool?: number;
  oil?: number;
}

/** A world with an infusion chamber and the infuser's aether chain unlocked. */
const infuserWorld = ({ infusers = 1, diviners = 0, shamans = 0, pool = 1000, oil = 100 }: InfuserWorldOptions = {}): WorldState => {
  const world = createTestWorld({
    population: 10,
    buildings: ['infusion_chamber', 'scrying_pavilion'],
    researchedTechs: ['aether_infusion'],
    skills: ['mana_knowledge'],
    workers: { infuser: infusers, diviner: diviners, shaman: shamans },
    resources: { oil, coal: 100, steam_parts: 100 },
  });
  world.worldMana = pool;
  world.lastPulseTime = 1e9;

  return world;
};

const infusedRate = (engine: GameEngine): number => engine.getTickRates().infused_oil;

describe('the infuser', () => {
  it('is unlocked by Aether Infusion, which needs the village 5 skill and Drill for Oil', () => {
    expect.assertions(4);
    expect(TECHNOLOGIES.aether_infusion.prereqs).toEqual(['drill_oil']);
    expect(TECHNOLOGIES.aether_infusion.requiresSkills).toEqual(['mana_knowledge']);
    expect(getBuildingType('infusion_chamber')?.requiresTechs).toEqual(['aether_infusion']);
    expect(JOBS['infuser']!.buildingId).toBe('infusion_chamber');
  });

  it('makes infused oil from oil, capped by the city center and oil tanks, never traded', () => {
    expect.assertions(4);
    const world = createInitialState();
    world.researchedTechnologies.push('aether_infusion');
    const engine = new GameEngine(world);

    expect(RESOURCES.infused_oil.tradeable).toBe(false);
    expect(RESOURCES.infused_oil.production).toBe('infuser');
    expect(engine.getMaxStorage('infused_oil')).toBe(world.cityCenter.storage.infused_oil);
    expect(JOBS['infuser']!.consumption.oil).toBeGreaterThan(0);
  });

  it('needs more aether than a diviner and starts at a lower minimum efficiency', () => {
    expect.assertions(3);
    expect(JOBS['infuser']!.aetherNeed!.need).toBeGreaterThan(JOBS['diviner']!.aetherNeed!.need);
    expect(JOBS['infuser']!.aetherNeed!.minEfficiency).toBeLessThan(JOBS['diviner']!.aetherNeed!.minEfficiency);
    expect(JOBS['infuser']!.aetherNeed!.fullMultiple).toBeGreaterThanOrEqual(JOBS['diviner']!.aetherNeed!.fullMultiple);
  });

  it('cannot fill ten oil tanks within a loop, even at full efficiency', () => {
    expect.assertions(1);
    const tank = getBuildingType('oil_tank')!;
    const cap = createInitialState().cityCenter.storage.infused_oil + 10 * tank.storageBonus!.infused_oil!;
    const fastestSeconds = cap / (JOBS['infuser']!.production.infused_oil! * TICKS_PER_SECOND);

    // A loop lasts about four hours of game time.
    expect(fastestSeconds).toBeGreaterThan(4 * 3600);
  });

  it('makes nothing while the pool is too small to feed it', () => {
    expect.assertions(3);
    const engine = new GameEngine(infuserWorld({ pool: 1 }));

    expect(getAetherEfficiencyState(engine.getState(), 'infuser')).toBe(0);
    expect(infusedRate(engine)).toBe(0);
    expect(getJobWarnings(engine.getState()).some((w) => w.kind === 'starved_infuser')).toBe(true);
  });

  it('works at full efficiency from a rich pool and burns oil for every unit made', () => {
    expect.assertions(4);
    const engine = new GameEngine(infuserWorld({ pool: 1e6 }));
    const idle = new GameEngine(infuserWorld({ pool: 1e6, infusers: 0 }));
    const rates = engine.getTickRates();
    const oilBurned = idle.getTickRates().oil - rates.oil;

    expect(getAetherEfficiencyState(engine.getState(), 'infuser')).toBe(1);
    expect(rates.infused_oil).toBeGreaterThan(0);
    expect(oilBurned / rates.infused_oil).toBeCloseTo(JOBS['infuser']!.consumption.oil! / JOBS['infuser']!.production.infused_oil!, 5);
    expect(getJobWarnings(engine.getState()).some((w) => w.kind === 'starved_infuser')).toBe(false);
  });

  it('scales its output with the aether efficiency', () => {
    expect.assertions(2);
    const need = JOBS['infuser']!.aetherNeed!.need;
    // One infuser captures pool × pull per second; size the pool for 2× its need.
    const rich = new GameEngine(infuserWorld({ pool: 1e6 }));
    const captured = getManaCaptures(rich.getState()).get('infuser')! / 1e6;
    const middling = new GameEngine(infuserWorld({ pool: (need * 2) / captured }));
    const efficiency = getAetherEfficiencyState(middling.getState(), 'infuser');

    expect(efficiency).toBeLessThan(1);
    expect(infusedRate(middling) / infusedRate(rich)).toBeCloseTo(efficiency, 5);
  });

  it('makes nothing without oil', () => {
    expect.assertions(1);
    expect(infusedRate(new GameEngine(infuserWorld({ pool: 1e6, oil: 0 })))).toBe(0);
  });

  it('captures less aether when a diviner is ahead of it in the job order', () => {
    expect.assertions(1);
    const alone = new GameEngine(infuserWorld({ pool: 200 }));
    const together = new GameEngine(infuserWorld({ diviners: 1, pool: 200 }));

    expect(getManaCaptures(together.getState()).get('infuser')!)
      .toBeLessThan(getManaCaptures(alone.getState()).get('infuser')!);
  });
});
