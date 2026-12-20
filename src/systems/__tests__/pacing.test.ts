import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import { simulate, seedFromNumber, buildRunArtifact, GOALS, selectGoal, hasMonument, friendlyVillages, BANDS, BIRTH_2_SEEDS, BRONZE_AGE_TECHS, IRON_AGE_TECHS, MONUMENT_MILESTONE_ID, MONUMENT_2_ID, BELLE_EPOQUE_TECHS, policyStep } from './pacingSim.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { loadDebugStatePayload } from '../../utils/debugState.js';
import birth2Payload from '../../utils/debugStates/brianBirth2.json';
import birth3Payload from '../../utils/debugStates/brian3Rebirth.json';
import loop6Payload from '../../utils/debugStates/brian6Rebirth.json';
import type { SavePayload } from '../../types/saveFile.js';

/**
 * Pacing bands, executed. The policy and simulator live in pacingSim.ts;
 * see the "Pacing sim model" section of AGENTS.md for the methodology. A
 * balance change that pushes a milestone out of its band fails here.
 */

const TICKS_PER_MINUTE = TICKS_PER_SECOND * 60;

describe('pacing simulator', () => {
  it('reaches the Bronze Age entry techs within the band', () => {
    expect.assertions(3);
    const result = simulate(
      (engine) => engine.isTechnologyResearched('bronze_alloy'),
      BANDS.bronzeAgeEntry.max * TICKS_PER_MINUTE,
    );

    expect(result, 'bronze_alloy researched').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.bronzeAgeEntry.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.bronzeAgeEntry.max);
  });

  it('researches the full bronze tool suite within the band', () => {
    expect.assertions(3);
    // The bronze age complete: mining, writing, the alloy, the bronze shed
    // reinforcement, and the four bronze tools (hoe/axe/chisel/pick) the
    // bronzesmith forges — everything before the late-bronze exploration
    // and theater chains open up.
    const result = simulate(
      (engine) => BRONZE_AGE_TECHS.every((id) => engine.isTechnologyResearched(id)),
      BANDS.bronzeAgeComplete.max * TICKS_PER_MINUTE,
    );

    expect(result, 'bronze tool suite researched').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.bronzeAgeComplete.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.bronzeAgeComplete.max);
  });

  it('discovers the first village within the band', () => {
    expect.assertions(3);
    const result = simulate(
      (engine) => engine.getVillages().some((v) => v.status !== 'undiscovered'),
      BANDS.firstVillageDiscovered.max * TICKS_PER_MINUTE,
    );

    expect(result, 'village discovered').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.firstVillageDiscovered.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.firstVillageDiscovered.max);
  });

  it('promotes the first village to friendly within the band', () => {
    expect.assertions(3);
    const result = simulate(
      (engine) => engine.getVillages().some((v) => v.status === 'friendly'),
      BANDS.firstVillageFriendly.max * TICKS_PER_MINUTE,
    );

    expect(result, 'village friendly').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.firstVillageFriendly.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.firstVillageFriendly.max);
  });

  it('researches the full iron suite (philosophy + every iron tool) within the band', () => {
    expect.assertions(3);
    const result = simulate(
      (engine) => IRON_AGE_TECHS.every((id) => engine.isTechnologyResearched(id)),
      BANDS.ironAgeComplete.max * TICKS_PER_MINUTE,
      'ironAge',
    );

    expect(result, 'iron suite researched').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.ironAgeComplete.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.ironAgeComplete.max);
  });

  it('researches astronomy and builds the Observatory within the band', () => {
    expect.assertions(3);
    const result = simulate(
      (engine) =>
        engine.isTechnologyResearched('astronomy')
        && (engine.getState().buildingCounts['observatory'] ?? 0) > 0,
      BANDS.classicalAgeComplete.max * TICKS_PER_MINUTE,
      'classicalAge',
    );

    expect(result, 'astronomy researched + observatory built').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.classicalAgeComplete.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.classicalAgeComplete.max);
  }, 30_000);

  it.each(BIRTH_2_SEEDS)('reaches the classical age on the second birth within the band (seed %s)', (seed) => {
    expect.assertions(3);
    // The brianBirth2 world: an elf in the species list, Foundation
    // Productivity and improved human stats, with the births drawn from the
    // fixed seed so the elf's growth is reproducible.
    const world = loadDebugStatePayload({ ...(birth2Payload as unknown as SavePayload), rebirthSpeciesSeed: seed });
    const result = simulate(
      (engine) =>
        engine.isTechnologyResearched('astronomy')
        && (engine.getState().buildingCounts['observatory'] ?? 0) > 0,
      BANDS.classicalAgeCompleteBirth2.max * TICKS_PER_MINUTE,
      'classicalAge',
      1,
      world,
    );

    expect(result, 'astronomy researched + observatory built').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.classicalAgeCompleteBirth2.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.classicalAgeCompleteBirth2.max);
  }, 60_000);

  it.each(BIRTH_2_SEEDS)('finishes the first Temple of the Grand Forge on the second birth within the band (seed %s)', (seed) => {
    expect.assertions(3);
    const world = loadDebugStatePayload({ ...(birth2Payload as unknown as SavePayload), rebirthSpeciesSeed: seed });
    const result = simulate(
      (engine) => engine.getMonumentCompleted(MONUMENT_MILESTONE_ID) > 0,
      BANDS.firstMonumentBirth2.max * TICKS_PER_MINUTE,
      'monument',
      1,
      world,
    );

    expect(result, 'first monument finished').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.firstMonumentBirth2.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.firstMonumentBirth2.max);
  }, 60_000);

  it.each(BIRTH_2_SEEDS)('reaches Victorian complete on the second birth within the band (seed %s)', (seed) => {
    expect.assertions(3);
    // Victorian complete: both monuments' first copies built and Medicine researched.
    const world = loadDebugStatePayload({ ...(birth2Payload as unknown as SavePayload), rebirthSpeciesSeed: seed });
    const result = simulate(
      (engine) =>
        engine.getMonumentCompleted(MONUMENT_MILESTONE_ID) > 0
        && engine.getMonumentCompleted(MONUMENT_2_ID) > 0
        && engine.isTechnologyResearched('medicine'),
      BANDS.victorianCompleteBirth2.max * TICKS_PER_MINUTE,
      'victorian',
      1,
      world,
    );

    expect(result, 'both monuments built + medicine researched').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.victorianCompleteBirth2.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.victorianCompleteBirth2.max);
  }, 120_000);

  it.each(BIRTH_2_SEEDS)('reaches Victorian complete on the third birth within the band (seed %s)', (seed) => {
    expect.assertions(5);
    // The same milestone from the Loop 3 world, with the shaman up from the start.
    const world = loadDebugStatePayload({ ...(birth3Payload as unknown as SavePayload), rebirthSpeciesSeed: seed });
    let shamanStaffed = false;
    const result = simulate(
      (engine) => {
        shamanStaffed ||= (engine.getState().jobs['shaman']?.workers ?? 0) > 0;

        return engine.getMonumentCompleted(MONUMENT_MILESTONE_ID) > 0
          && engine.getMonumentCompleted(MONUMENT_2_ID) > 0
          && engine.isTechnologyResearched('medicine');
      },
      BANDS.victorianCompleteBirth3.max * TICKS_PER_MINUTE,
      'victorian',
      1,
      world,
    );

    expect(result, 'both monuments built + medicine researched').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.victorianCompleteBirth3.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.victorianCompleteBirth3.max);
    expect(shamanStaffed, 'a shaman was staffed').toBe(true);
    expect(world.settings.shamanAttunement.fallbackDistrict, 'fallback district').toBe('Metalworks');
  }, 120_000);

  const victorianDone = (engine: GameEngine): boolean =>
    engine.getMonumentCompleted(MONUMENT_MILESTONE_ID) > 0
    && engine.getMonumentCompleted(MONUMENT_2_ID) > 0
    && engine.isTechnologyResearched('medicine');

  it.each(BIRTH_2_SEEDS)('reaches Victorian complete on the sixth loop within the band (seed %s)', (seed) => {
    expect.assertions(4);
    // The Loop 6 world holds the Devotion buys: finished monuments give temple boost slots.
    const world = loadDebugStatePayload({ ...(loop6Payload as unknown as SavePayload), rebirthSpeciesSeed: seed });
    let boosted = false;
    const result = simulate(
      (engine) => {
        boosted ||= engine.getTempleBoostSlots().some((slot) => slot.jobId !== null);

        return victorianDone(engine);
      },
      BANDS.victorianCompleteLoop6.max * TICKS_PER_MINUTE,
      'victorian',
      1,
      world,
    );

    expect(result, 'both monuments built + medicine researched').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.victorianCompleteLoop6.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.victorianCompleteLoop6.max);
    expect(boosted, 'a temple boost slot was assigned').toBe(true);
  }, 120_000);

  it.each(BIRTH_2_SEEDS)('reaches Belle Époque done on the sixth loop within the band (seed %s)', (seed) => {
    expect.assertions(4);
    // Victorian complete plus the Belle Époque techs up to the artisans, with both shamans working.
    const world = loadDebugStatePayload({ ...(loop6Payload as unknown as SavePayload), rebirthSpeciesSeed: seed });
    let shamansWorking = 0;
    const result = simulate(
      (engine) => {
        shamansWorking = Math.max(shamansWorking, engine.getState().jobs['shaman']?.workers ?? 0);

        return victorianDone(engine)
          && BELLE_EPOQUE_TECHS.every((id) => engine.isTechnologyResearched(id) || (id === 'electricity' && engine.hasSkill('electric_useless')));
      },
      BANDS.belleEpoqueDoneLoop6.max * TICKS_PER_MINUTE,
      'belleEpoque',
      1,
      world,
    );

    expect(result, 'victorian complete + belle techs researched').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.belleEpoqueDoneLoop6.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.belleEpoqueDoneLoop6.max);
    expect(shamansWorking, 'both shamans worked').toBeGreaterThanOrEqual(2);
  }, 120_000);

  it('is faster on the second birth than the first, by at least the productivity buy', () => {
    expect.assertions(3);
    // Like-for-like: the same milestone and policy, five seeds each. The +10%
    // Foundation Productivity alone should make the second birth ~10% faster
    // (research is not boosted, so a little less is fine); the elf and the
    // stronger humans only add to that.
    const done = (engine: GameEngine): boolean =>
      engine.isTechnologyResearched('astronomy')
      && (engine.getState().buildingCounts['observatory'] ?? 0) > 0;
    const max = BANDS.classicalAgeComplete.max * TICKS_PER_MINUTE;
    const p75 = (minutes: number[]): number => {
      const sorted = [...minutes].sort((a, b) => a - b);

      return sorted[Math.ceil(sorted.length * 0.75) - 1]!;
    };

    const first = [1, 2, 3, 4, 5].map((seed) => simulate(done, max, 'classicalAge', seed)?.minutes);
    const second = BIRTH_2_SEEDS.map((seed) => {
      const world = loadDebugStatePayload({ ...(birth2Payload as unknown as SavePayload), rebirthSpeciesSeed: seed });

      return simulate(done, max, 'classicalAge', 1, world)?.minutes;
    });

    expect(first.every((m) => m !== undefined), 'first-birth runs finish').toBe(true);
    expect(second.every((m) => m !== undefined), 'second-birth runs finish').toBe(true);
    expect(p75(second as number[])).toBeLessThanOrEqual(p75(first as number[]) * 0.92);
  }, 120_000);

  it('finishes the first Temple of the Grand Forge within the band', () => {
    expect.assertions(3);
    // Needs the Faith Instinct skill (village 2 discovered) to research
    // Monuments, then the Forge's whole bill banked into its 100 steps.
    const result = simulate(
      (engine) => engine.getMonumentCompleted(MONUMENT_MILESTONE_ID) > 0,
      BANDS.firstMonument.max * TICKS_PER_MINUTE,
      'monument',
    );

    expect(result, 'first monument finished').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.firstMonument.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.firstMonument.max);
  }, 60_000);

  it('purchases both shed reinforcements during the iron-age run', () => {
    expect.assertions(3);
    // The reinforcements are the most valuable storage upgrades in their
    // era; a policy that skips them stalls on storage ceilings (the
    // academia paper deadlock, in particular). The canonical policy
    // therefore banks their material cost and researches them. This test
    // pins that behavior so a future policy change cannot silently drop
    // them. See REINFORCEMENT_TECHS in pacingSim.ts.
    const world = createInitialState();
    world.rebirthSpeciesSeed = seedFromNumber(1);
    world.discoverySeed = seedFromNumber(1001);
    const engine = new GameEngine(world);
    const STEP_INTERVAL = 25;
    const maxTicks = BANDS.ironAgeComplete.max * TICKS_PER_MINUTE;
    let elapsed = 0;

    while (elapsed < maxTicks) {
      if (IRON_AGE_TECHS.every((id) => engine.isTechnologyResearched(id))) {break;}
      const step = Math.min(STEP_INTERVAL, maxTicks - elapsed);
      engine.runTicks(step);
      elapsed += step;
      policyStep(engine, 'ironAge');
    }

    const done = engine.getState().researchedTechnologies;
    expect(done, 'iron suite reached').toContain('iron_smelting');
    expect(done, 'bronze_reinforcement researched').toContain('bronze_reinforcement');
    expect(done, 'iron_reinforcement researched').toContain('iron_reinforcement');
  });

  it('keeps goal ids unique and every goal gated and finishable', () => {
    expect.assertions(2 + GOALS.length * 2);
    expect(new Set(GOALS.map((goal) => goal.id)).size).toBe(GOALS.length);
    expect(GOALS.length).toBeGreaterThan(0);

    const fresh = new GameEngine(createInitialState());

    for (const goal of GOALS) {
      // A fresh world has no monument, so no goal is eligible or done yet.
      expect(goal.eligible(fresh), `${goal.id} eligible on a fresh world`).toBe(false);
      expect(goal.done(fresh), `${goal.id} done on a fresh world`).toBe(false);
    }
  });

  it('pursues no goal in a fresh world and the village or monument goals once their prereqs hold', () => {
    expect.assertions(4);
    expect(selectGoal(new GameEngine(createInitialState()))).toBeNull();

    // The brian3Rebirth world starts with the Forge unbuilt, so the Forge goal is pursued
    // as soon as its research is done; here its prereq predicates are checked directly.
    const world = loadDebugStatePayload(birth3Payload as unknown as SavePayload);
    const engine = new GameEngine(world);

    expect(hasMonument(MONUMENT_MILESTONE_ID)(engine)).toBe(false);
    expect(friendlyVillages(1)(engine)).toBe(false);
    expect(friendlyVillages(0)(engine)).toBe(true);
  });

  it('builds a run artifact that loads back as a debug state and carries rates and a timeline', () => {
    expect.assertions(5);
    const engine = new GameEngine(createInitialState());
    engine.runTicks(50);
    const artifact = buildRunArtifact(engine, {
      name: 'test', scope: 'firstRebirth', seed: 1, finished: false, minutes: 1, timeline: [{ minute: 0.5, event: 'x' }],
    });
    const info = artifact['pacingSim'] as Record<string, unknown>;
    const loaded = loadDebugStatePayload(artifact as unknown as SavePayload);

    expect(info['timeline']).toEqual([{ minute: 0.5, event: 'x' }]);
    expect(Object.keys(info['resourceRatesPerSecond'] as object).length).toBeGreaterThan(0);
    expect(info['finished']).toBe(false);
    expect(loaded.gameTime).toBe(engine.getState().gameTime);
    expect(loaded.resources.food).toBeCloseTo(engine.getState().resources.food);
  });
});
