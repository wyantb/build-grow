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
  faith_instinct: {
    id: 'faith_instinct',
    name: 'Faith Instinct',
    description: 'Discovering the people of Hephaestia and their temple led you to consider - slowly - is faith a provable force, in this universe? You...wonder. Is it good to be king? Opens Monuments research.',
  },
  inspiring_faith: {
    id: 'inspiring_faith',
    name: 'Inspiring Faith',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Your people have raised a monument to you, and their faith in you is no longer in doubt. Earned by finishing your first monument. Later techs, from coal mining on, ask for it.',
  },
  steel: {
    id: 'steel',
    name: 'Steel',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'You carry the secret of steel into every life. Later techs past coal mining will ask for it.',
  },
  bronze_forging: {
    id: 'bronze_forging',
    name: 'Bronze Forging',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Your bronzesmiths have learned to share their craft with the casters. Opens the Bronze Crucible tech.',
  },
  iron_forging: {
    id: 'iron_forging',
    name: 'Iron Forging',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Your blacksmiths have learned to share their craft with the smelters. Opens the Iron Bellows tech.',
  },
  steel_forging: {
    id: 'steel_forging',
    name: 'Steel Forging',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Your steelsmiths have learned to share their craft with the steelworkers. Opens the Converter Lining tech.',
  },
  mana_instinct: {
    id: 'mana_instinct',
    name: 'Mana Instinct',
    description: 'Mana...There\'s some power infused in the aether, here. You hardly understand how, but your people may be able to work with it. The elves you\'ve been able to clone, at least.',
  },
  mana_knowledge: {
    id: 'mana_knowledge',
    name: 'Mana Knowledge',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'You understand how mana moves through a people. Opens the mana-related Faith upgrades.',
  },
  shamanism: {
    id: 'shamanism',
    name: 'Shamanist Mana Rituals',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Your people have learned to sit with the mana in the aether and draw it in. Opens the Shamanist Mana Rituals tech.',
  },
  merchant_expertise: {
    id: 'merchant_expertise',
    name: 'Merchant Expertise',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'You know how trade is done between peoples. Opens Trade Partners and Extra Trade Routes in the Faith tab.',
  },
} as const satisfies Record<string, Skill>;

export type SkillId = keyof typeof SKILLS;

export const SKILL_IDS = Object.keys(SKILLS) as SkillId[];

export const getSkill = (id: string): Skill | undefined =>
  (SKILLS as Record<string, Skill>)[id];
