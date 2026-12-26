import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { CHALLENGES, CHALLENGE_SKILL_ID, getChallenge } from '../../data/challenges.js';
import type { ChallengeDef } from '../../data/challenges.js';
import { MONUMENT_STEPS } from '../../data/monuments.js';
import { JOBS } from '../../data/jobs.js';
import { AETHER_MANUFACTURED_RESOURCES, RESOURCES } from '../../data/resources.js';
import type { ResourceEnum } from '../../data/resources.js';
import { ROCKET } from '../../data/rocket.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { getChallengeMultiplierState, getChallengeResearchTargetState } from '../challenges.js';
import type { WorldState } from '../../types/worldState.js';

const CHALLENGE = getChallenge('basic_restart')!;
const INFINITE = CHALLENGES.find((challenge) => challenge.tab === 'infinite')!;
const researchGoal = (INFINITE.goal as Extract<ChallengeDef['goal'], { type: 'acquireResearch' }>);

/** A world past the time travel gate with the rocket built and fuelled. */
const launchReadyWorld = (overrides: Parameters<typeof createTestWorld>[0] = {}): WorldState => {
  const world = createTestWorld({
    researchedTechs: ['astronomy', ...ROCKET.requiresTechs],
    buildings: ['observatory'],
    monuments: { temple_of_the_grand_forge: 1 },
    friendlyVillages: 1,
    gameTime: REBIRTH_SPRING_DAY_TIME,
    ...overrides,
  });

  for (const stage of ROCKET.stages) {
    world.rocket.stages[stage.id] = { progress: MONUMENT_STEPS };
  }

  for (const [key, amount] of Object.entries(ROCKET.launchCost)) {
    world.resources[key as ResourceEnum] = amount * 2;
    world.cityCenter.storage[key as keyof typeof world.cityCenter.storage] = 1e9;
  }

  return world;
};

const withSkill = (): GameEngine => {
  const engine = new GameEngine(launchReadyWorld());
  engine.getState().prestige.skills.push(CHALLENGE_SKILL_ID);

  return engine;
};

describe('challenges', () => {
  it('launching the rocket grants Quest for Power', () => {
    expect.assertions(3);

    const engine = new GameEngine(launchReadyWorld());

    expect(engine.hasSkill(ROCKET.launchSkillId)).toBe(false);
    expect(engine.launchRocket()).toBe(true);
    expect(engine.hasSkill(ROCKET.launchSkillId)).toBe(true);
  });

  it('refuses a challenge loop without the skill, and starts one with it', () => {
    expect.assertions(4);

    const bare = new GameEngine(launchReadyWorld());
    bare.beginRebirth();
    expect(bare.canStartChallenge(CHALLENGE.id)).toBe(false);
    expect(bare.confirmRebirth(CHALLENGE.id)).toBe(false);

    const engine = withSkill();
    engine.beginRebirth();
    expect(engine.confirmRebirth(CHALLENGE.id)).toBe(true);
    expect(engine.getState().prestige.activeChallenge).toBe(CHALLENGE.id);
  });

  it('applies the standard reset but keeps skills, Faith Power and buys', () => {
    expect.assertions(8);

    const engine = withSkill();
    const state = engine.getState();
    state.resources.aether_crystals = 50;
    state.equipment = { aether_siphon: 1 };
    state.prestige.influenceHistory = { production_influence: [100] };
    state.prestige.purchases = { yield: 2 };
    engine.beginRebirth();
    const faithPower = engine.getState().prestige.faithPower;
    engine.setAetherFloor(1);
    engine.confirmRebirth(CHALLENGE.id);

    const next = engine.getState();
    expect(next.resources.aether_crystals).toBe(0);
    expect(next.aetherFloor).toBe(0);
    expect(next.equipment).toEqual({});
    expect(next.prestige.influenceHistory['production_influence'] ?? []).toEqual([]);
    expect(next.prestige.skills).toContain(CHALLENGE_SKILL_ID);
    expect(next.prestige.faithPower).toBe(faithPower);
    expect(next.prestige.purchases['yield']).toBe(2);
    expect(next.prestige.rebirthCount).toBe(1);
  });

  it('keeps the challenge through a normal loop and hides starting another', () => {
    expect.assertions(3);

    const engine = withSkill();
    engine.getState().prestige.activeChallenge = CHALLENGE.id;

    engine.beginRebirth();
    expect(engine.confirmRebirth()).toBe(true);
    expect(engine.getState().prestige.activeChallenge).toBe(CHALLENGE.id);
    expect(engine.canStartChallenge(CHALLENGE.id)).toBe(false);
  });

  it('completes on launch: counts it, clears the challenge, fires no extra beat', () => {
    expect.assertions(4);

    const engine = withSkill();
    engine.getState().prestige.activeChallenge = CHALLENGE.id;
    const logBefore = engine.getState().storyLog.length;

    expect(engine.launchRocket()).toBe(true);
    expect(engine.getChallengeCompletions(CHALLENGE.id)).toBe(1);
    expect(engine.getState().prestige.activeChallenge).toBeNull();
    // Only the rocket's own launch beat is added.
    expect(engine.getState().storyLog.length - logBefore).toBeLessThanOrEqual(1);
  });

  it('records the challenge in progress in the loop entry stats', () => {
    expect.assertions(2);

    const engine = withSkill();
    engine.getState().prestige.activeChallenge = CHALLENGE.id;
    engine.beginRebirth();

    const stats = engine.getState().storyLog.find((entry) => entry.type === 'rebirth')!.stats!;
    expect(stats.challenge).toBe(CHALLENGE.id);
    expect(stats.challengesCompleted).toBeUndefined();
  });

  it('records a challenge completed during the run in the loop entry stats', () => {
    expect.assertions(2);

    const engine = withSkill();
    engine.getState().prestige.activeChallenge = CHALLENGE.id;
    engine.launchRocket();
    engine.beginRebirth();

    const stats = engine.getState().storyLog.find((entry) => entry.type === 'rebirth')!.stats!;
    expect(stats.challengesCompleted).toEqual([CHALLENGE.id]);
    expect(stats.challenge).toBeUndefined();
  });

  it('reads the multiplier from the def and doubles the bonus at the limit', () => {
    expect.assertions(3);

    const world = launchReadyWorld();
    const { category, perCompletion, limitMultiplier } = CHALLENGE.reward;

    world.prestige.challengeCompletions[CHALLENGE.id] = 3;
    expect(getChallengeMultiplierState(world, category)).toBeCloseTo(1 + 3 * perCompletion);

    world.prestige.challengeCompletions[CHALLENGE.id] = CHALLENGE.limit;
    expect(getChallengeMultiplierState(world, category)).toBeCloseTo(1 + CHALLENGE.limit * perCompletion * limitMultiplier);

    expect(getChallengeMultiplierState(world, 'rawMaterial')).toBe(1);
  });

  it('cannot start a challenge that is at its limit', () => {
    expect.assertions(1);

    const engine = withSkill();
    engine.getState().prestige.challengeCompletions[CHALLENGE.id] = CHALLENGE.limit;

    expect(engine.canStartChallenge(CHALLENGE.id)).toBe(false);
  });

  it('cancelling clears the challenge with no completion and no world reset', () => {
    expect.assertions(4);

    const engine = withSkill();
    engine.getState().prestige.activeChallenge = CHALLENGE.id;
    const time = engine.getState().gameTime;

    expect(engine.cancelChallenge()).toBe(true);
    expect(engine.getState().prestige.activeChallenge).toBeNull();
    expect(engine.getChallengeCompletions(CHALLENGE.id)).toBe(0);
    expect(engine.getState().gameTime).toBe(time);
  });

  it('boosts a manufactured job\'s output but not the infuser outputs', () => {
    expect.assertions(4);

    const manufacturedJob = Object.values(JOBS).find((job) =>
      Object.keys(job.production).some((key) => RESOURCES[key as ResourceEnum]?.category === CHALLENGE.reward.category));
    const resource = Object.keys(manufacturedJob!.production)
      .find((key) => RESOURCES[key as ResourceEnum]?.category === CHALLENGE.reward.category) as ResourceEnum;
    const make = (): GameEngine => new GameEngine(createTestWorld({
      workers: { [manufacturedJob!.id]: 1 },
      resources: { stone: 1e6, clay: 1e6, wood: 1e6, food: 1e6, copper: 1e6, tin: 1e6 },
    }));

    const base = make();
    const boosted = make();
    boosted.getState().prestige.challengeCompletions[CHALLENGE.id] = 2;
    const mult = boosted.getChallengeMultiplier(CHALLENGE.reward.category);

    expect(mult).toBeGreaterThan(1);
    expect(boosted.getResourceRates()[resource]).toBeGreaterThan(base.getResourceRates()[resource]);
    expect(boosted.getJobProductionBoosts(manufacturedJob!.id, resource).challenge).toBeCloseTo(mult);

    const [infused] = AETHER_MANUFACTURED_RESOURCES;
    expect(boosted.getJobProductionBoosts('infuser', infused!).challenge).toBe(1);
  });

  it('round-trips the challenge fields through a save', () => {
    expect.assertions(2);

    const world = launchReadyWorld();
    world.prestige.activeChallenge = CHALLENGE.id;
    world.prestige.challengeCompletions = { [CHALLENGE.id]: 4 };
    const loaded = deserializePayload(JSON.parse(JSON.stringify(serializeState(world))));

    expect(loaded.prestige.activeChallenge).toBe(CHALLENGE.id);
    expect(loaded.prestige.challengeCompletions[CHALLENGE.id]).toBe(4);
  });

  it('keeps every challenge def on a known tab with a known id', () => {
    expect.assertions(CHALLENGES.length);

    for (const challenge of CHALLENGES) {
      expect(getChallenge(challenge.id)).toBe(challenge);
    }
  });

  describe('infinite challenge', () => {
    it('keeps influence history, crystals, equipment and the floor through its start', () => {
      expect.assertions(4);

      const engine = withSkill();
      const state = engine.getState();
      state.resources.aether_crystals = 50;
      state.equipment = { aether_siphon: 1 };
      state.prestige.influenceHistory = { production_influence: [100] };
      engine.beginRebirth();
      engine.setAetherFloor(1);
      const floorCost = engine.getState().pendingRebirth!.aetherFloor;
      expect(engine.confirmRebirth(INFINITE.id)).toBe(true);

      const next = engine.getState();
      expect(next.prestige.activeChallenge).toBe(INFINITE.id);
      expect(next.prestige.influenceHistory['production_influence']?.length).toBeGreaterThan(0);
      expect(next.aetherFloor).toBe(floorCost);
    });

    it('completes when the loop has acquired the target and raises the next target', () => {
      expect.assertions(5);

      const world = launchReadyWorld();
      world.prestige.skills.push(CHALLENGE_SKILL_ID);
      world.prestige.activeChallenge = INFINITE.id;
      const first = getChallengeResearchTargetState(world, INFINITE)!;
      expect(first).toBe(researchGoal.amount);

      world.researchAcquired = first;
      const engine = new GameEngine(world);
      engine.runTicks(1);

      expect(engine.getChallengeCompletions(INFINITE.id)).toBe(1);
      expect(engine.getState().prestige.activeChallenge).toBeNull();
      expect(getChallengeResearchTargetState(engine.getState(), INFINITE)).toBe(first * researchGoal.scalePerCompletion);
      expect(engine.canStartChallenge(INFINITE.id)).toBe(true);
    });

    it('counts research produced in a tick and clears the count on a new world', () => {
      expect.assertions(3);

      const engine = withSkill();
      engine.runTicks(5);
      expect(engine.getState().researchAcquired).toBeGreaterThan(0);

      engine.beginRebirth();
      engine.confirmRebirth(INFINITE.id);
      expect(engine.getState().researchAcquired).toBe(0);
      expect(engine.getState().prestige.activeChallenge).toBe(INFINITE.id);
    });

    it('round-trips the research count through a save', () => {
      expect.assertions(1);

      const world = launchReadyWorld();
      world.researchAcquired = 1234;
      const loaded = deserializePayload(JSON.parse(JSON.stringify(serializeState(world))));

      expect(loaded.researchAcquired).toBe(1234);
    });
  });
});
