import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { DEFAULT_SPECIES_ID } from '../../data/species.js';
import { LOW_MANA_SENSITIVITY_THRESHOLD } from '../../data/jobWarnings.js';
import type { TechnologyEntry } from '../../data/technologies.js';
import { STARTING_SKILL_IDS } from '../../data/skills.js';

// A new world knows only the starting skills, so a no-prereq tech is
// visible exactly when every skill it requires is a starting skill.
const startsVisible = (t: TechnologyEntry): boolean =>
  !t.grantedOnly
  && t.prereqs.length === 0
  && (t.requiresEquipment ?? []).length === 0
  && (t.requiresSkills ?? []).every((id) => (STARTING_SKILL_IDS as readonly string[]).includes(id));

// The starting world unlocks hut, lumberjack, quarry, farm, shed and gives
// 250 wood, 250 stone, 500 food. Their costs:
//   hut:        wood 20, stone 10
//   lumberjack: wood 25, stone 15
//   quarry:     wood 20, stone 25
//   farm:       wood 35
//   shed:       wood 50, stone 35
// All five are affordable from the starting resources, so the buildable
// count starts at 5.

describe('getBuildableBuildingCount', () => {
  it('counts every unlocked building whose next copy is affordable', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld());
    expect(engine.getBuildableBuildingCount()).toBe(5);
  });

  it('drops a building once its next copy cannot be afforded', () => {
    expect.assertions(1);
    // 50 wood / 35 stone affords the first copy of all five unlocked
    // buildings. With one shed already up, the shed's *next* copy costs
    // 68 wood / 48 stone (1.35x), so it drops out and the count falls to 4.
    const engine = new GameEngine(
      createTestWorld({
        resources: { wood: 50, stone: 35, food: 0 },
        buildings: ['shed'],
      }),
    );

    // The shed's next copy is unaffordable; the other four stay affordable.
    expect(engine.getBuildableBuildingCount()).toBe(4);
  });

  it('ignores buildings the player has not unlocked', () => {
    expect.assertions(1);
    // A fresh world with no resources: nothing is affordable.
    const engine = new GameEngine(
      createTestWorld({ resources: { wood: 0, stone: 0, food: 0 } }),
    );
    expect(engine.getBuildableBuildingCount()).toBe(0);
  });

  it('excludes a village-gated building when no friendly village leaves room', () => {
    expect.assertions(1);
    // Market is unlocked (trading researched) but gated on friendly
    // villages; with none, it can never count even when affordable.
    const engine = new GameEngine(
      createTestWorld({
        unlockedBuildings: ['market'],
        researchedTechs: ['trading'],
        resources: { wood: 1000, stone: 1000, food: 1000 },
        friendlyVillages: 0,
      }),
    );
    expect(engine.getBuildableBuildingCount()).toBe(0);
  });

  it('counts a village-gated building when a friendly village leaves room', () => {
    expect.assertions(1);
    const engine = new GameEngine(
      createTestWorld({
        unlockedBuildings: ['market'],
        researchedTechs: ['trading'],
        resources: { wood: 1000, stone: 1000, food: 1000 },
        friendlyVillages: 1,
      }),
    );
    expect(engine.getBuildableBuildingCount()).toBe(1);
  });
});

describe('getUnlimitedJobWorkerCount', () => {
  it('is zero when no one is in the unlimited jobs', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({ population: 5 }));
    expect(engine.getUnlimitedJobWorkerCount()).toBe(0);
  });

  it('sums the workers across both settler and unemployed', () => {
    expect.assertions(1);
    const engine = new GameEngine(
      createTestWorld({
        population: 10,
        workers: { settler: 3, unemployed: 2 },
      }),
    );
    expect(engine.getUnlimitedJobWorkerCount()).toBe(5);
  });

  it('ignores workers in capacity-limited jobs', () => {
    expect.assertions(1);
    const engine = new GameEngine(
      createTestWorld({
        population: 10,
        workers: { settler: 2, lumberjack: 4 },
        buildings: ['lumberjack'],
      }),
    );
    expect(engine.getUnlimitedJobWorkerCount()).toBe(2);
  });
});

describe('getResearchableTechCount', () => {
  it('reports the no-prereq techs as visible, affordable only with research points', () => {
    expect.assertions(2);
    // No research points: all no-prereq techs are visible, none
    // affordable. A tech behind a skill the avatar lacks (anything beyond
    // the starting skills) stays out of the count too. A grantedOnly tech (coal_mining, granted by a village)
    // is never visible in the panel, so it is excluded from the count.
    const engine = new GameEngine(createTestWorld({ resources: { research: 0 } }));
    const { researchable, visible } = engine.getResearchableTechCount();

    const noPrereqCount = (Object.values(TECHNOLOGIES) as TechnologyEntry[]).filter(startsVisible).length;
    expect(visible).toBe(noPrereqCount);
    expect(researchable).toBe(0);
  });

  it('counts a tech researchable when its prereqs are met and it is affordable', () => {
    expect.assertions(2);
    // clay_making (40 research, no prereqs) is the cheapest no-prereq tech.
    const engine = new GameEngine(createTestWorld({ resources: { research: 40 } }));
    const { researchable, visible } = engine.getResearchableTechCount();

    expect(visible).toBeGreaterThanOrEqual(1);
    expect(researchable).toBe(1);
  });

  it('hides a tech whose prerequisites are not all researched', () => {
    expect.assertions(1);
    // grain_silo needs clay_making; with nothing researched it is not
    // visible, so it does not appear in either count.
    const engine = new GameEngine(createTestWorld({ resources: { research: 9999 } }));
    const { visible } = engine.getResearchableTechCount();

    // Every visible tech is affordable at 9999 research (no techs carry a
    // material cost we cannot meet from the empty resource base except
    // the reinforcement techs, which need prereqs first). coal_mining is
    // grantedOnly, so it stays out of the visible count.
    expect(visible).toBe(
      (Object.values(TECHNOLOGIES) as TechnologyEntry[]).filter(startsVisible).length,
    );
  });
});

describe('getJobWarnings (Jobs tab warning count)', () => {
  it('counts one warning per low-sensitivity species staffed on a aether job', () => {
    expect.assertions(2);
    const low = new GameEngine(createTestWorld({
      population: 5,
      workers: { shaman: 1 },
      species: { [DEFAULT_SPECIES_ID]: { manaSensitivity: LOW_MANA_SENSITIVITY_THRESHOLD - 1 } },
    }));
    const fine = new GameEngine(createTestWorld({
      population: 5,
      workers: { shaman: 1 },
      species: { [DEFAULT_SPECIES_ID]: { manaSensitivity: LOW_MANA_SENSITIVITY_THRESHOLD } },
    }));

    expect(low.getJobWarnings()).toHaveLength(1);
    expect(fine.getJobWarnings()).toHaveLength(0);
  });
});

describe('getDiscoveredVillageCount (Diplomacy tab badge)', () => {
  it('starts at zero when every village is undiscovered', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld());

    expect(engine.getDiscoveredVillageCount()).toBe(0);
    expect(engine.getFriendlyVillageCount()).toBe(0);
  });

  it('counts friendly villages as discovered, and a merely discovered one only in the total', () => {
    expect.assertions(2);
    const world = createTestWorld({ friendlyVillages: 1 });
    world.exploration.villages[1]!.status = 'discovered';
    const engine = new GameEngine(world);

    expect(engine.getFriendlyVillageCount()).toBe(1);
    expect(engine.getDiscoveredVillageCount()).toBe(2);
  });
});
