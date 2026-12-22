import { SKILLS } from './skills.js';
import type { ResourceCategory } from './resources.js';

/**
 * Challenges: a loop with a goal that rewards a permanent bonus. Starting one
 * is a time travel with the standard challenge reset; it stays active across
 * loops until its goal is met or the player cancels it. See
 * `game_design/challenges.md`.
 */

/** The skill that opens the Challenge Loop button on the Time Travel view. */
export const CHALLENGE_SKILL_ID: string = SKILLS.quest_for_power.id;

/** The tabs of the challenge picker, in display order. */
export const CHALLENGE_TABS = [
  { id: 'normal', label: 'Normal' },
] as const;

export type ChallengeTabId = typeof CHALLENGE_TABS[number]['id'];

/** What finishing a challenge takes. */
export type ChallengeGoal = 'launchRocket';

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
  /** The picker tab that lists it. */
  tab: ChallengeTabId;
  description: string;
  goal: ChallengeGoal;
  /** How many times it can be completed. */
  limit: number;
  reward: ChallengeReward;
}

export const CHALLENGES: readonly ChallengeDef[] = [
  {
    id: 'basic_restart',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    name: 'Basic Restart Challenge',
    tab: 'normal',
    // TODO BRIAN: Claude-written copy, needs a flavor pass.
    description: 'Start again with nothing carried over but what you have learned: no influence from earlier loops, no aether crystals, no equipment. No other rules change. Launch the rocket once more.',
    goal: 'launchRocket',
    limit: 10,
    reward: { category: 'manufactured', perCompletion: 0.02, limitMultiplier: 2 },
  },
];

export const getChallenge = (id: string): ChallengeDef | undefined =>
  CHALLENGES.find((challenge) => challenge.id === id);
