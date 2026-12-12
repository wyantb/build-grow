import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { createInitialState } from '../../types/worldState.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { SKILLS, SKILL_IDS, STARTING_SKILL_IDS, isSkillHidden } from '../../data/skills.js';
import type { Skill } from '../../data/skills.js';
import { TECHNOLOGIES } from '../../data/technologies.js';
import { DEBUG_PRESETS, buildDebugState } from '../../utils/debugState.js';

const debugStateFiles = import.meta.glob<{ default: { prestige?: { skills?: string[] } } }>(
  '../../utils/debugStates/*.json',
  { eager: true },
);

// The debug states written after the prestige ledger existed carry a skill
// list of their own; the older ones gain the starting skills on load.
const debugSkillLists = Object.entries(debugStateFiles)
  .filter(([, mod]) => mod.default.prestige !== undefined)
  .map(([path, mod]) => [path, mod.default.prestige?.skills ?? []] as const);

const PAPER_MAKING = TECHNOLOGIES.paper_making;

/** A world able to afford Paper Making, with the given skills. */
const paperWorld = (skills: readonly string[]): GameEngine =>
  new GameEngine(createTestWorld({
    resources: { research: PAPER_MAKING.researchCost },
    skills: [...skills],
  }));

describe('hidden skills', () => {
  it('reads the catalog flag, and an unknown id is not hidden', () => {
    expect.assertions(SKILL_IDS.length + 1);
    for (const id of SKILL_IDS) {
      expect(isSkillHidden(id)).toBe((SKILLS[id] as Skill).hidden === true);
    }
    expect(isSkillHidden('no_such_skill')).toBe(false);
  });

  it('marks research_skill as a hidden starting skill', () => {
    expect.assertions(2);
    expect(STARTING_SKILL_IDS).toContain('research_skill');
    expect(isSkillHidden('research_skill')).toBe(true);
  });
});

describe('the starting skills', () => {
  it('are known in a new world', () => {
    expect.assertions(1);
    expect(createInitialState().prestige.skills).toEqual([...STARTING_SKILL_IDS]);
  });

  it('are added to a save that lacks them, keeping its own skills first', () => {
    expect.assertions(1);
    const payload = serializeState(createTestWorld({ skills: ['faith_instinct'] }));
    const loaded = deserializePayload(payload);

    expect(loaded.prestige.skills).toEqual(['faith_instinct', ...STARTING_SKILL_IDS]);
  });

  it('are not added twice to a save that already has them', () => {
    expect.assertions(1);
    const payload = serializeState(createTestWorld({ skills: [...STARTING_SKILL_IDS, 'faith_instinct'] }));
    const loaded = deserializePayload(payload);

    expect(loaded.prestige.skills).toEqual([...STARTING_SKILL_IDS, 'faith_instinct']);
  });

  it('are added to a save written before the prestige ledger existed', () => {
    expect.assertions(1);
    const payload = serializeState(createTestWorld({ skills: [] }));
    delete (payload as { prestige?: unknown }).prestige;
    const loaded = deserializePayload(payload);

    expect(loaded.prestige.skills).toEqual([...STARTING_SKILL_IDS]);
  });

  it('survive time travel', () => {
    expect.assertions(STARTING_SKILL_IDS.length + 2);
    const engine = new GameEngine(createTestWorld({
      researchedTechs: ['astronomy'],
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      gameTime: REBIRTH_SPRING_DAY_TIME,
    }));

    expect(engine.beginRebirth()).toBe(true);
    expect(engine.confirmRebirth()).toBe(true);
    for (const id of STARTING_SKILL_IDS) {
      expect(engine.hasSkill(id)).toBe(true);
    }
  });

  it('are listed in every debug-state file that has a prestige ledger', () => {
    expect.assertions(debugSkillLists.length * STARTING_SKILL_IDS.length + 1);
    expect(debugSkillLists.length).toBeGreaterThan(0);
    for (const [, skills] of debugSkillLists) {
      for (const id of STARTING_SKILL_IDS) {
        expect(skills).toContain(id);
      }
    }
  });

  it('are known in every debug preset once loaded', () => {
    expect.assertions(DEBUG_PRESETS.length * STARTING_SKILL_IDS.length);
    for (const preset of DEBUG_PRESETS) {
      const skills = buildDebugState(preset).prestige.skills;
      for (const id of STARTING_SKILL_IDS) {
        expect(skills).toContain(id);
      }
    }
  });
});

describe('Paper Making', () => {
  it('requires research_skill', () => {
    expect.assertions(1);
    expect(PAPER_MAKING.requiresSkills).toContain('research_skill');
  });

  it('cannot be researched without research_skill', () => {
    expect.assertions(1);
    expect(paperWorld([]).canResearch(PAPER_MAKING.id)).toBe(false);
  });

  it('can be researched in a world that knows the starting skills', () => {
    expect.assertions(1);
    expect(paperWorld(STARTING_SKILL_IDS).canResearch(PAPER_MAKING.id)).toBe(true);
  });
});
