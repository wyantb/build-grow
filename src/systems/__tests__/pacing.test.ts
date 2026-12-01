import { describe, it, expect } from 'vitest';
import { simulate, BANDS, BRONZE_AGE_TECHS, IRON_AGE_TECHS } from './pacingSim.js';
import { TICKS_PER_SECOND } from '../ticks.js';
import { REBIRTH_GOLD_COST } from '../engineLogic.js';

/**
 * Pacing bands, executed. The policy and simulator live in pacingSim.ts;
 * see the "Pacing sim model" section of AGENTS.md for the methodology. A
 * balance change that pushes a milestone out of its band fails here.
 */

const TICKS_PER_MINUTE = TICKS_PER_SECOND * 60;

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

  it('banks 1000 gold for the first rebirth within the band', () => {
    const result = simulate(
      (engine) => engine.getState().resources.gold >= REBIRTH_GOLD_COST,
      BANDS.firstRebirth.max * TICKS_PER_MINUTE,
    );

    expect(result, 'gold banked').not.toBeNull();
    expect(result!.minutes).toBeGreaterThanOrEqual(BANDS.firstRebirth.min);
    expect(result!.minutes).toBeLessThanOrEqual(BANDS.firstRebirth.max);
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
});
