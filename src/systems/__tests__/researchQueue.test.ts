import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { FAITH_BUYS } from '../../data/faithBuys.js';
import { TECHNOLOGIES, getTechnology } from '../../data/technologies.js';
import type { TechnologyEntry } from '../../data/technologies.js';
import type { CappedResource } from '../../data/resources.js';
import { MAX_TOOLTIP_DELAY, MIN_TOOLTIP_DELAY } from '../../data/settings.js';
import { DEFAULT_SPECIES_ID, SPECIES } from '../../data/species.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { createTestWorld, type WorldOverrides } from './testWorld.js';

const HUMAN_BASE_STATS = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!.baseStats;

// A chain with two bare prerequisites: alloy needs both, reinforcement needs alloy.
const ALLOY = 'bronze_alloy';
const REINFORCEMENT = 'bronze_reinforcement';
const ALLOY_PREREQS = getTechnology(ALLOY)!.prereqs;
const [FIRST_PREREQ, SECOND_PREREQ] = ALLOY_PREREQS as [string, string];

const queueEngine = (overrides: WorldOverrides = {}, discovered: string[] = []): GameEngine => {
  const engine = new GameEngine(createTestWorld({ skills: ['instinctive_memory'], ...overrides }));
  for (const techId of discovered) {
    engine.getState().prestige.discoveredTechnologies.push(techId);
  }

  return engine;
};

describe('Instinctive Memory buy', () => {
  it('grants the hidden skill that opens the queue', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({ skills: [] }));
    engine.getState().prestige.faithPower = FAITH_BUYS.instinctive_memory.cost;
    expect(engine.hasSkill('instinctive_memory')).toBe(false);
    expect(engine.purchaseFaithBuy('instinctive_memory')).toBe(true);
    expect(engine.hasSkill('instinctive_memory')).toBe(true);
  });
});

describe('discovered technologies', () => {
  it('records a tech the first time it is researched', () => {
    expect.assertions(2);
    const engine = queueEngine({ resources: { research: 1000 } });
    expect(engine.getDiscoveredTechnologies()).not.toContain(FIRST_PREREQ);
    engine.researchTechnology(FIRST_PREREQ);
    expect(engine.getDiscoveredTechnologies()).toContain(FIRST_PREREQ);
  });

  it('folds the techs a loaded world has researched into the ledger', () => {
    expect.assertions(1);
    const engine = queueEngine({ researchedTechs: [FIRST_PREREQ] });
    expect(engine.getDiscoveredTechnologies()).toContain(FIRST_PREREQ);
  });

  it('survives time travel while the researched list resets', () => {
    expect.assertions(3);
    const engine = new GameEngine(createTestWorld({
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      researchedTechs: ['astronomy', FIRST_PREREQ],
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }));
    engine.beginRebirth();
    engine.confirmRebirth();
    expect(engine.isTechnologyResearched(FIRST_PREREQ)).toBe(false);
    expect(engine.getDiscoveredTechnologies()).toContain(FIRST_PREREQ);
    expect(engine.getDiscoveredTechnologies()).toContain('astronomy');
  });

  it('round-trips through a save, with the queue and the order preference', () => {
    expect.assertions(3);
    const engine = queueEngine({}, [ALLOY, ...ALLOY_PREREQS]);
    engine.queueTechnology(ALLOY);
    engine.setResearchQueueAnyOrder(true);
    const loaded = deserializePayload(serializeState(engine.getState()));
    expect(loaded.prestige.discoveredTechnologies).toEqual(engine.getDiscoveredTechnologies());
    expect(loaded.researchQueue).toEqual([...engine.getResearchQueue()]);
    expect(loaded.settings.researchQueueAnyOrder).toBe(true);
  });
});

describe('queueing a technology', () => {
  it('queues the missing prerequisites first, then the tech', () => {
    expect.assertions(2);
    const engine = queueEngine({}, [ALLOY, ...ALLOY_PREREQS]);
    expect(engine.queueTechnology(ALLOY)).toBe(true);
    expect(engine.getResearchQueue()).toEqual([...ALLOY_PREREQS, ALLOY]);
  });

  it('adds a later tech after the ones already queued', () => {
    expect.assertions(2);
    const engine = queueEngine({}, [REINFORCEMENT, ALLOY, ...ALLOY_PREREQS]);
    engine.queueTechnology(ALLOY);
    expect(engine.queueTechnology(REINFORCEMENT)).toBe(true);
    expect(engine.getResearchQueue()).toEqual([...ALLOY_PREREQS, ALLOY, REINFORCEMENT]);
  });

  it('skips prerequisites that are already researched', () => {
    expect.assertions(1);
    const engine = queueEngine({ researchedTechs: [FIRST_PREREQ] }, [ALLOY]);
    engine.queueTechnology(ALLOY);
    expect(engine.getResearchQueue()).toEqual([SECOND_PREREQ, ALLOY]);
  });

  it('refuses without the skill', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({ skills: [] }));
    engine.getState().prestige.discoveredTechnologies.push(ALLOY, ...ALLOY_PREREQS);
    expect(engine.canQueueTechnology(ALLOY)).toBe(false);
    expect(engine.queueTechnology(ALLOY)).toBe(false);
  });

  it('refuses a tech never discovered whose prerequisites are unmet', () => {
    expect.assertions(2);
    const engine = queueEngine();
    expect(engine.canQueueTechnology(ALLOY)).toBe(false);
    expect(engine.queueTechnology(ALLOY)).toBe(false);
  });

  it('refuses a researched tech', () => {
    expect.assertions(1);
    const engine = queueEngine({ researchedTechs: [FIRST_PREREQ] });
    expect(engine.canQueueTechnology(FIRST_PREREQ)).toBe(false);
  });

  it('removes a tech and the queued techs that depend on it', () => {
    expect.assertions(2);
    const engine = queueEngine({}, [ALLOY, ...ALLOY_PREREQS]);
    engine.queueTechnology(ALLOY);
    expect(engine.dequeueTechnology(FIRST_PREREQ)).toBe(true);
    expect(engine.getResearchQueue()).toEqual([SECOND_PREREQ]);
  });

  it('clears the queue', () => {
    expect.assertions(1);
    const engine = queueEngine({}, [ALLOY, ...ALLOY_PREREQS]);
    engine.queueTechnology(ALLOY);
    engine.clearResearchQueue();
    expect(engine.getResearchQueue()).toEqual([]);
  });

  it('drops a tech from the queue when it is researched by hand', () => {
    expect.assertions(2);
    const engine = queueEngine({ resources: { research: 1000 } }, [ALLOY, ...ALLOY_PREREQS]);
    engine.queueTechnology(ALLOY);
    expect(engine.researchTechnology(FIRST_PREREQ)).toBe(true);
    expect(engine.getResearchQueue()).toEqual([SECOND_PREREQ, ALLOY]);
  });

  it('ignores the order preference without the skill', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({ skills: [] }));
    engine.setResearchQueueAnyOrder(true);
    expect(engine.getResearchQueueAnyOrder()).toBe(false);
  });
});

describe('auto-research', () => {
  it('buys the front of the queue once its research cost is met', () => {
    expect.assertions(3);
    const engine = queueEngine({ resources: { research: getTechnology(FIRST_PREREQ)!.researchCost } }, [ALLOY, ...ALLOY_PREREQS]);
    engine.queueTechnology(ALLOY);
    expect(engine.isTechnologyResearched(FIRST_PREREQ)).toBe(false);
    engine.runTicks(1);
    expect(engine.isTechnologyResearched(FIRST_PREREQ)).toBe(true);
    expect(engine.getResearchQueue()).toEqual([SECOND_PREREQ, ALLOY]);
  });

  it('waits behind an unaffordable head in the default order', () => {
    expect.assertions(2);
    const cheap = getTechnology(FIRST_PREREQ)!.researchCost;
    const engine = queueEngine({ resources: { research: cheap } }, [SECOND_PREREQ, FIRST_PREREQ]);
    // The second prerequisite costs more than the research held.
    expect(getTechnology(SECOND_PREREQ)!.researchCost).toBeGreaterThan(cheap);
    engine.queueTechnology(SECOND_PREREQ);
    engine.queueTechnology(FIRST_PREREQ);
    engine.runTicks(1);
    expect(engine.isTechnologyResearched(FIRST_PREREQ)).toBe(false);
  });

  it('buys any queued tech that is ready when the order preference is on', () => {
    expect.assertions(3);
    const cheap = getTechnology(FIRST_PREREQ)!.researchCost;
    const engine = queueEngine({ resources: { research: cheap } }, [SECOND_PREREQ, FIRST_PREREQ]);
    engine.setResearchQueueAnyOrder(true);
    engine.queueTechnology(SECOND_PREREQ);
    engine.queueTechnology(FIRST_PREREQ);
    engine.runTicks(1);
    expect(engine.isTechnologyResearched(FIRST_PREREQ)).toBe(true);
    expect(engine.isTechnologyResearched(SECOND_PREREQ)).toBe(false);
    expect(engine.getResearchQueue()).toEqual([SECOND_PREREQ]);
  });

  it('still needs the material cost, not only research', () => {
    expect.assertions(2);
    const tech = getTechnology(REINFORCEMENT)!;
    const engine = queueEngine(
      { researchedTechs: [...ALLOY_PREREQS, ALLOY], resources: { research: tech.researchCost } },
      [REINFORCEMENT],
    );
    engine.queueTechnology(REINFORCEMENT);
    engine.runTicks(1);
    expect(Object.keys(tech.materialCost ?? {}).length).toBeGreaterThan(0);
    expect(engine.isTechnologyResearched(REINFORCEMENT)).toBe(false);
  });

  it('does nothing with an empty queue', () => {
    expect.assertions(1);
    const engine = queueEngine({ resources: { research: 1000 } }, [FIRST_PREREQ]);
    engine.runTicks(1);
    expect(engine.isTechnologyResearched(FIRST_PREREQ)).toBe(false);
  });
});

describe('queue warnings', () => {
  const allTechs = Object.values(TECHNOLOGIES) as TechnologyEntry[];

  // A tech whose research cost the world's research storage cannot hold, and
  // one it can. The catalog and the engine's own cap decide which is which.
  const setup = () => {
    const engine = queueEngine();
    const cap = engine.getMaxStorage('research');
    const tooBig = allTechs.find((t) => t.researchCost > cap)!;
    const fits = allTechs.find((t) => t.researchCost <= cap && !t.materialCost)!;
    const other = allTechs.find((t) => t.id !== tooBig.id && t.id !== fits.id)!;

    return { engine, tooBig, fits, other };
  };

  it('warns about the front of the queue when storage cannot hold its research cost', () => {
    expect.assertions(2);
    const { engine, tooBig } = setup();
    engine.getState().researchQueue.push(tooBig.id);
    expect(engine.getResearchQueueWarnings()).toEqual([{ techId: tooBig.id, resources: ['research'] }]);
    expect(engine.getMaxStorage('research')).toBeLessThan(tooBig.researchCost);
  });

  it('names a material whose storage cap is below its cost', () => {
    expect.assertions(2);
    const engine = queueEngine({ researchedTechs: [...ALLOY_PREREQS, ALLOY] });
    const tech = getTechnology(REINFORCEMENT)!;
    engine.getState().researchQueue.push(tech.id);
    const [material, amount] = Object.entries(tech.materialCost ?? {})[0] as [CappedResource, number];
    const blocked = engine.getMaxStorage(material) < amount;
    const resources = engine.getResearchQueueWarnings()[0]?.resources ?? [];
    expect(blocked ? resources.includes(material) : !resources.includes(material)).toBe(true);
    expect(resources.includes('research')).toBe(engine.getMaxStorage('research') < tech.researchCost);
  });

  it('warns only for the front of the queue', () => {
    expect.assertions(2);
    const { engine, tooBig, fits } = setup();
    engine.getState().researchQueue.push(fits.id, tooBig.id);
    expect(engine.getResearchQueueWarnings()).toEqual([]);
    engine.getState().researchQueue.reverse();
    expect(engine.getResearchQueueWarnings().map((w) => w.techId)).toEqual([tooBig.id]);
  });

  it('does not warn when the cost fits in storage', () => {
    expect.assertions(1);
    const { engine, fits } = setup();
    engine.getState().researchQueue.push(fits.id);
    expect(engine.getResearchQueueWarnings()).toEqual([]);
  });

  it('does not warn in any order', () => {
    expect.assertions(2);
    const { engine, tooBig } = setup();
    engine.getState().researchQueue.push(tooBig.id);
    engine.setResearchQueueAnyOrder(true);
    expect(engine.getResearchQueueWarnings()).toEqual([]);
    engine.setResearchQueueAnyOrder(false);
    expect(engine.getResearchQueueWarnings()).toHaveLength(1);
  });

  it('does not warn without Instinctive Memory or with an empty queue', () => {
    expect.assertions(2);
    const { engine, tooBig } = setup();
    expect(engine.getResearchQueueWarnings()).toEqual([]);
    const plain = new GameEngine(createTestWorld({ skills: [] }));
    plain.getState().researchQueue.push(tooBig.id);
    expect(plain.getResearchQueueWarnings()).toEqual([]);
  });
});

describe('the settings bundle', () => {
  it('survives time travel', () => {
    expect.assertions(5);
    const engine = new GameEngine(createTestWorld({
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      researchedTechs: ['astronomy'],
      friendlyVillages: 1,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }));
    engine.setTooltipDelay(900);
    engine.setSaveOnExit(false);
    engine.setStorySettings({ maxRebirthEntries: 7 });
    engine.setShamanAttunement({ fallbackDistrict: 'Quarries' });
    engine.beginRebirth();
    engine.confirmRebirth();
    const settings = engine.getSettings();
    expect(settings.tooltipDelay).toBe(900);
    expect(settings.saveOnExit).toBe(false);
    expect(settings.story.maxRebirthEntries).toBe(7);
    expect(settings.shamanAttunement.fallbackDistrict).toBe('Quarries');
    expect(engine.getState().shamanDistrict).toBe('Quarries');
  });

  it('round-trips through a save', () => {
    expect.assertions(3);
    const engine = queueEngine();
    engine.setTooltipDelay(0);
    engine.setPaused(true);
    engine.setResearchQueueAnyOrder(true);
    const loaded = deserializePayload(serializeState(engine.getState()));
    expect(loaded.settings.tooltipDelay).toBe(0);
    expect(loaded.settings.paused).toBe(true);
    expect(loaded.settings).toEqual(engine.getSettings());
  });

  it('clamps the tooltip delay into the allowed range', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld());
    engine.setTooltipDelay(MAX_TOOLTIP_DELAY + 1000);
    expect(engine.getSettings().tooltipDelay).toBe(MAX_TOOLTIP_DELAY);
    engine.setTooltipDelay(MIN_TOOLTIP_DELAY - 5);
    expect(engine.getSettings().tooltipDelay).toBe(MIN_TOOLTIP_DELAY);
  });

  it('is kept by a hard reset', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld());
    engine.setTooltipDelay(321);
    engine.resetState();
    expect(engine.getSettings().tooltipDelay).toBe(321);
  });
});
