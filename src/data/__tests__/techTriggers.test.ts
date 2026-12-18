import { describe, expect, it } from 'vitest';
import { TECHNOLOGIES, type Technology } from '../technologies.js';
import { STORIES } from '../story.js';
import { SKILLS } from '../skills.js';

const storyIds = new Set<string>(Object.values(STORIES).map((b) => b.id));
const skillIds = new Set<string>(Object.keys(SKILLS));
const techs: Technology[] = Object.values(TECHNOLOGIES);
const withStory = techs.filter((t) => t.triggersStory);
const withSkill = techs.filter((t) => t.grantsSkill);

describe('tech triggers', () => {
  it('every triggersStory names a story beat', () => {
    expect.assertions(withStory.length + 1);
    expect(withStory.length).toBeGreaterThan(0);
    for (const tech of withStory) {
      expect(storyIds.has(tech.triggersStory!), tech.id).toBe(true);
    }
  });

  it('every grantsSkill names a skill', () => {
    expect.assertions(withSkill.length + 1);
    expect(withSkill.length).toBeGreaterThan(0);
    for (const tech of withSkill) {
      expect(skillIds.has(tech.grantsSkill!), tech.id).toBe(true);
    }
  });
});
