/**
 * Skills: permanent capabilities granted to the global player/avatar.
 *
 * A skill survives every rebirth (it lives on `prestige.skills`, saved as a
 * plain string array of ids). Once the avatar knows something, it knows it in
 * every future world. Skills are shown on the Avatar tab of the rebirth view.
 */

export interface Skill {
  id: string;
  name: string;
  description: string;
}

export const SKILLS = {
  inspiring_faith: {
    id: 'inspiring_faith',
    name: 'Inspiring Faith',
    description: 'Your people refuse to labor on grand works unless they have faith in you. Having been seen by a distant village, you now carry enough of it.',
  },
} as const satisfies Record<string, Skill>;

export type SkillId = keyof typeof SKILLS;

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export const getSkill = (id: string): Skill | undefined =>
  (SKILLS as Record<string, Skill>)[id];
