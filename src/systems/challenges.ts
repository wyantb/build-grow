/**
 * The challenge rules that read the world and change nothing: completions,
 * the production reward they earn and the player's standing. The engine owns
 * the writes. See `game_design/challenges.md`.
 */
import { CHALLENGES, CHALLENGE_SKILL_ID, getChallenge } from '../data/challenges.js';
import type { ChallengeDef } from '../data/challenges.js';
import type { ResourceCategory } from '../data/resources.js';
import type { WorldState } from '../types/worldState.js';

/** How many times a challenge has been completed. */
export function getChallengeCompletionsState(state: WorldState, challengeId: string): number {
  return state.prestige.challengeCompletions?.[challengeId] ?? 0;
}

/**
 * The research a challenge's goal asks for this time round, or undefined for
 * a goal that is not a research target. It grows by the goal's scale for each
 * completion so far.
 */
export function getChallengeResearchTargetState(state: WorldState, challenge: ChallengeDef): number | undefined {
  const { goal } = challenge;

  return goal.type === 'acquireResearch'
    ? goal.amount * goal.scalePerCompletion ** getChallengeCompletionsState(state, challenge.id)
    : undefined;
}

/** Whether a challenge starts under the standard challenge reset. */
export const isResetChallenge = (challenge: ChallengeDef | undefined): boolean => challenge?.tab === 'reset';

/** Whether a challenge has been completed as many times as its limit allows. */
export function isChallengeMaxedState(state: WorldState, challengeId: string): boolean {
  const challenge = getChallenge(challengeId);

  return !challenge || getChallengeCompletionsState(state, challengeId) >= challenge.limit;
}

/** The challenge the player is in, if any. */
export function getActiveChallengeState(state: WorldState): ChallengeDef | undefined {
  const id = state.prestige.activeChallenge;

  return id ? getChallenge(id) : undefined;
}

/** Whether the avatar may start a challenge: it has the skill and is in none. */
export function canStartChallengeLoopState(state: WorldState): boolean {
  return state.prestige.skills.includes(CHALLENGE_SKILL_ID) && !state.prestige.activeChallenge;
}

/** Whether a challenge can be started now: the loop rule holds and it is not maxed out. */
export function canStartChallengeState(state: WorldState, challengeId: string): boolean {
  return canStartChallengeLoopState(state) && !!getChallenge(challengeId) && !isChallengeMaxedState(state, challengeId);
}

/**
 * The production bonus one challenge has earned (0 for none): its completions
 * times the reward per completion, multiplied by the reward's limit
 * multiplier once the completions reach the limit.
 */
export function getChallengeBonusState(state: WorldState, challenge: ChallengeDef): number {
  const completions = Math.min(getChallengeCompletionsState(state, challenge.id), challenge.limit);
  const bonus = completions * challenge.reward.perCompletion;

  return completions >= challenge.limit ? bonus * challenge.reward.limitMultiplier : bonus;
}

/**
 * The production multiplier the challenges' rewards give resources of a
 * category. Each challenge rewarding the category contributes `1 + bonus`;
 * they multiply with each other, and with every other boost.
 */
export function getChallengeMultiplierState(state: WorldState, category: ResourceCategory | undefined): number {
  if (!category) {return 1;}

  let mult = 1;
  for (const challenge of CHALLENGES) {
    if (challenge.reward.category === category) {
      mult *= 1 + getChallengeBonusState(state, challenge);
    }
  }

  return mult;
}
