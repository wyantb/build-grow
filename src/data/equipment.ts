import type { ResourceEnum } from './resources.js';

/**
 * Equipment: per-loop gear the avatar carries into a new world.
 *
 * A piece of equipment is made of compacted influence at the time travel
 * screen (see `game_design/rebirth.md`, Equipment) and lasts one loop: the
 * world it was made for wears it out, and it is not preserved into the next.
 *
 * An effect is data, so new gear reuses the same engine path. The kinds are
 * `resourceProduction` (a multiplier on every job's production of one
 * resource), `aetherPulse` (a flat addition to the base size of a world
 * aether pulse) and `aetherHalfLife` (a flat addition, in seconds, to the
 * half-life of the world aether pool). Owned copies of the additive kinds sum.
 */

export type EquipmentEffect =
  | { kind: 'resourceProduction'; resource: ResourceEnum; multiplier: number }
  | { kind: 'aetherPulse'; amount: number }
  | { kind: 'aetherHalfLife'; seconds: number };

export interface EquipmentType {
  id: string;
  name: string;
  description: string;
  effects: readonly EquipmentEffect[];
  /** The most copies one world can wear. Omitted for no limit. */
  maxCount?: number;
  /** The compacted influence one copy takes. Omitted for 1. */
  cost?: number;
  /** Skills the avatar must know before the equipment is offered. */
  requiresSkills?: readonly string[];
}

export const EQUIPMENT = {
  proto_diviners_staff: {
    id: 'proto_diviners_staff',
    name: 'Diviner\'s Staff',
    description: 'A manifestation of your will to seek, to know, to understand; while you were studying the influence converter the gnomes maintained, your frustration spilled out as a gem. You call it compacted influence, and topped a staff with it. A more aether-aware villager can use it to divine the unknown and uncertain.',
    effects: [],
    maxCount: 1,
  },
  aether_crystallizer: {
    id: 'aether_crystallizer',
    name: 'Aether Crystallizer',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A lattice of gem and glass that hums when the world aether is thick. Each one the loop wears lets your people research Aether Crystallization one level deeper, to build a Crystallization Hall and set crystallizers to coax the aether into crystals.',
    effects: [],
    cost: 2,
    requiresSkills: ['mana_knowledge'],
  },
  aether_siphon: {
    id: 'aether_siphon',
    name: 'Aether Siphon',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'A overwrought contraption of coils, bellows and more. It draws the world\'s aether to your people with every pulse and makes it linger longer before it fades.',
    effects: [
      { kind: 'aetherPulse', amount: 10 },
      { kind: 'aetherHalfLife', seconds: 15 },
    ],
    requiresSkills: ['mana_knowledge'],
  },
} as const satisfies Record<string, EquipmentType>;

export type EquipmentId = keyof typeof EQUIPMENT;

/** The equipment compacted influence is allocated to by default. */
export const COMPACTED_INFLUENCE_EQUIPMENT: EquipmentId = 'proto_diviners_staff';

/** The skill that makes the equipment option visible and compacts influence. */
export const EQUIPMENT_SKILL_ID = 'faith_production_knowledge';

/** Faith Power spent at time travel to compact one influence. */
export const COMPACTION_FAITH_POWER_COST = 1;

/** Compacted influence one compaction makes. */
export const COMPACTED_INFLUENCE_PER_COMPACTION = 1;

export const getEquipment = (id: string): EquipmentType | undefined =>
  (EQUIPMENT as Record<string, EquipmentType>)[id];

/** The compacted influence one copy of the equipment takes. */
export const getEquipmentCost = (id: string): number => getEquipment(id)?.cost ?? 1;

/** The compacted influence a set of equipment holds, by equipment id and copies. */
export const getEquipmentInfluenceSpent = (equipment: Readonly<Record<string, number>>): number =>
  Object.entries(equipment).reduce((sum, [id, count]) => sum + count * getEquipmentCost(id), 0);

/**
 * The combined production multiplier the owned equipment gives one resource.
 * Each owned copy multiplies; a resource no equipment touches gives 1.
 */
export const getEquipmentResourceMultiplier = (
  owned: Readonly<Record<string, number>>,
  resource: ResourceEnum,
): number => {
  let mult = 1;
  for (const [id, count] of Object.entries(owned)) {
    const type = getEquipment(id);
    if (!type || count <= 0) {continue;}
    for (const effect of type.effects) {
      if (effect.kind === 'resourceProduction' && effect.resource === resource) {
        mult *= effect.multiplier ** count;
      }
    }
  }

  return mult;
};

const sumEquipmentEffect = (
  owned: Readonly<Record<string, number>>,
  pick: (effect: EquipmentEffect) => number,
): number => {
  let total = 0;
  for (const [id, count] of Object.entries(owned)) {
    const type = getEquipment(id);
    if (!type || count <= 0) {continue;}
    for (const effect of type.effects) {
      total += pick(effect) * count;
    }
  }

  return total;
};

/** The flat aether the owned equipment adds to the base size of a pulse. */
export const getEquipmentAetherPulseBonus = (owned: Readonly<Record<string, number>>): number =>
  sumEquipmentEffect(owned, (effect) => effect.kind === 'aetherPulse' ? effect.amount : 0);

/** The seconds the owned equipment adds to the aether pool's half-life. */
export const getEquipmentAetherHalfLifeBonus = (owned: Readonly<Record<string, number>>): number =>
  sumEquipmentEffect(owned, (effect) => effect.kind === 'aetherHalfLife' ? effect.seconds : 0);
