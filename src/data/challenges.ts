import { SKILLS } from './skills.js';
import type { ResourceCategory } from './resources.js';

/**
 * Challenges: a loop with a goal that rewards a permanent bonus. Starting one
 * is a time travel with the standard challenge reset; it stays active across
 * loops until its goal is met or the player cancels it. See
 * `game_design/challenges.md`.
 */

/** The skill that unlocks the Time Travel view's Challenge tab. */
export const CHALLENGE_SKILL_ID: string = SKILLS.quest_for_power.id;

/**
 * What finishing a challenge takes. `acquireResearch` counts the research
 * produced in one loop (overflow past the storage cap included); its target is
 * `amount` times `scalePerCompletion` for each completion so far.
 */
export type ChallengeGoal =
  | { type: 'launchRocket' }
  | { type: 'acquireResearch'; amount: number; scalePerCompletion: number };

/**
 * A challenge's type, which groups the challenge list. A `reset` challenge
 * starts under the standard challenge reset; an `infinite` one has no
 * completion limit and carries World Influence history, aether crystals,
 * equipment and compacted influence as a normal loop does.
 */
export type ChallengeTabId = 'reset' | 'infinite';

export const CHALLENGE_TABS: readonly { id: ChallengeTabId; label: string; description: string }[] = [
  { id: 'reset', label: 'Reset', description: 'You challenge yourself to starting all over again, with your powers and skills but no accrued influence and other lab assets. With this, you learn better how to harness your powers and empower your people.' },
  { id: 'infinite', label: 'Infinite', description: 'You challenge yourself to reach greater and higher heights. With this, you learn something more of greatness.' },
];

/**
 * A production reward: each completion adds `perCompletion` to the bonus on
 * resources of `category`, and the completion that reaches the challenge's
 * `limit` multiplies the whole bonus by `limitMultiplier`.
 */
export interface ChallengeReward {
  category: ResourceCategory;
  perCompletion: number;
  limitMultiplier: number;
}

export interface ChallengeDef {
  id: string;
  name: string;
  /** Abbreviation shown in the Resources header while the challenge is active. */
  shortName: string;
  description: string;
  tab: ChallengeTabId;
  goal: ChallengeGoal;
  /** How many times it can be completed; `Infinity` for no limit. */
  limit: number;
  reward: ChallengeReward;
}

export const CHALLENGES: readonly ChallengeDef[] = [
  {
    id: 'basic_restart',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    name: 'Basic Restart Challenge',
    shortName: 'BRC',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Start again with nothing carried over but what you have learned: no influence from earlier loops, no aether crystals, no equipment. No other rules change. Launch the rocket once more.',
    tab: 'reset',
    goal: { type: 'launchRocket' },
    limit: 10,
    reward: { category: 'manufactured', perCompletion: 0.02, limitMultiplier: 2 },
  },
  {
    id: 'research_surge',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    name: 'Research Surge Challenge',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    shortName: 'RSC',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Learn as much as you can in a single loop. Your influence history, aether crystals, equipment and compacted influence all carry over as in any loop. Each completion raises the research target.',
    tab: 'infinite',
    goal: { type: 'acquireResearch', amount: 100_000_000, scalePerCompletion: 10 },
    limit: Infinity,
    // TODO BRIAN: placeholder reward.
    reward: { category: 'rawMaterial', perCompletion: 0.01, limitMultiplier: 1 },
  },
];

export const getChallenge = (id: string): ChallengeDef | undefined =>
  CHALLENGES.find((challenge) => challenge.id === id);
