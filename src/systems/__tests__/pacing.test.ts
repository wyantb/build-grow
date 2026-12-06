import { describe, it, expect } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createInitialState } from '../../types/worldState.js';
import { simulate, BANDS, BRONZE_AGE_TECHS, IRON_AGE_TECHS, MONUMENT_MILESTONE_ID, policyStep } from './pacingSim.js';
import { TICKS_PER_SECOND } from '../ticks.js';

/**
 * Pacing bands, executed. The policy and simulator live in pacingSim.ts;
 * see the "Pacing sim model" section of AGENTS.md for the methodology. A
 * balance change that pushes a milestone out of its band fails here.
 */

const TICKS_PER_MINUTE = TICKS_PER_SECOND * 60;

/** Seeded LCG, matching the one pacingSim.ts uses internally. */
function seededRng(seed: number): () => number {
  let s = seed;

  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;

    return s / 0xffffffff;
  };
}

describe('pacing simulator', () => {
  it('reaches the Bronze Age entry techs within the band', () => {
    const result = simulate(
      (engine) => engine.isTechnologyResearched('bronze_alloy'),
      BANDS.bronzeAgeEntry.max * TICKS_PER_MINUTE,
    );

    expect(result, 'bronze_alloy researched').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.bronzeAgeEntry.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.bronzeAgeEntry.max);
  });

  it('researches the full bronze tool suite within the band', () => {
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
    const result = simulate(
      (engine) => engine.getVillages().some((v) => v.status !== 'undiscovered'),
      BANDS.firstVillageDiscovered.max * TICKS_PER_MINUTE,
    );

    expect(result, 'village discovered').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.firstVillageDiscovered.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.firstVillageDiscovered.max);
  });

  it('promotes the first village to friendly within the band', () => {
    const result = simulate(
      (engine) => engine.getVillages().some((v) => v.status === 'friendly'),
      BANDS.firstVillageFriendly.max * TICKS_PER_MINUTE,
    );

    expect(result, 'village friendly').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.firstVillageFriendly.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.firstVillageFriendly.max);
  });

  it('researches the full iron suite (philosophy + every iron tool) within the band', () => {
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
  });

  it('finishes the first Temple of the Grand Forge within the band', () => {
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
    // The reinforcements are the most valuable storage upgrades in their
    // era; a policy that skips them stalls on storage ceilings (the
    // academia paper deadlock, in particular). The canonical policy
    // therefore banks their material cost and researches them. This test
    // pins that behavior so a future policy change cannot silently drop
    // them. See REINFORCEMENT_TECHS in pacingSim.ts.
    const engine = new GameEngine(createInitialState(), seededRng(1));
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
});
