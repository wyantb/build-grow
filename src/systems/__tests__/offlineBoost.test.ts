import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GameEngine from '../gameEngine.js';
import { createTestWorld } from './testWorld.js';
import { deserializePayload, serializeState } from '../saveSystem.js';
import { BOOST_JUMPS, BOOST_SPEEDS, CATCHUP_MAX_MS, MAX_OFFLINE_BANK_MS, getJumpCostMs } from '../../data/offlineBoost.js';
import { TICKS_PER_SECOND } from '../ticks.js';

const TICK_MS = 1000 / TICKS_PER_SECOND;

const bankedEngine = (bankMs: number) => {
  const world = createTestWorld({ population: 5 });
  world.settings.offlineBank = bankMs;

  return new GameEngine(world);
};

describe('offline time boost', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('jumps the world ahead for the bank it costs, and only when the bank covers it', () => {
    expect.assertions(4);
    const jump = BOOST_JUMPS[1]!;
    const cost = getJumpCostMs(jump.minutes, jump.rate);
    const poor = bankedEngine(cost - 1);

    expect(poor.jumpAhead(jump.minutes)).toBe(false);
    expect(poor.getState().gameTime).toBe(0);

    const rich = bankedEngine(cost + 5);

    expect(rich.jumpAhead(jump.minutes)).toBe(true);
    expect(rich.getState().gameTime).toBeCloseTo(jump.minutes * 60);
  });

  it('spends the bank at the conversion rate while boosting, and stops when it runs out', () => {
    expect.assertions(4);
    const { speed, rate } = BOOST_SPEEDS[1]!;
    const bank = 60_000;
    const engine = bankedEngine(bank);

    engine.start();
    engine.setBoostSpeed(speed);

    expect(engine.getTickMultiplier()).toBe(speed);

    while (engine.getBoostSpeed() !== null) {
      vi.advanceTimersByTime(TICK_MS);
    }

    expect(engine.getBoostSpeed()).toBeNull();
    expect(engine.getState().gameTime).toBeCloseTo(bank / 1000 * rate, -1);
    expect(engine.getOfflineBank()).toBeLessThan(TICK_MS / rate);
    engine.stop();
  });

  it('banks the time the clock is stopped, capped', () => {
    expect.assertions(2);
    const engine = bankedEngine(0);

    engine.start();
    engine.stop();
    vi.advanceTimersByTime(90_000);

    expect(engine.getOfflineBank()).toBe(90_000);

    vi.advanceTimersByTime(MAX_OFFLINE_BANK_MS);

    expect(engine.getOfflineBank()).toBe(MAX_OFFLINE_BANK_MS);
  });

  it('does not count paused time from before a load toward the loaded world', () => {
    expect.assertions(1);
    const engine = bankedEngine(0);

    engine.start();
    engine.stop();
    vi.advanceTimersByTime(60_000);
    engine.loadState(createTestWorld({ population: 5 }));

    expect(engine.getOfflineBank()).toBe(0);
  });

  it('catches a late interval up in ticks, and banks a gap beyond the catch-up limit', () => {
    expect.assertions(2);
    const engine = bankedEngine(0);

    engine.start();
    vi.setSystemTime(Date.now() + 30_000);
    vi.advanceTimersByTime(TICK_MS);

    expect(engine.getState().gameTime).toBeCloseTo(30, 0);

    vi.setSystemTime(Date.now() + CATCHUP_MAX_MS + 60_000);
    vi.advanceTimersByTime(TICK_MS);

    expect(engine.getOfflineBank()).toBeCloseTo(60_000, -3);
    engine.stop();
  });

  it('keeps the bank through a save and a time travel copy', () => {
    expect.assertions(1);
    const engine = bankedEngine(12_345);
    const loaded = deserializePayload(serializeState(engine.getState()));

    expect(loaded.settings.offlineBank).toBe(12_345);
  });

  it('loads a save that has no bank as an empty bank', () => {
    expect.assertions(1);
    const payload = serializeState(bankedEngine(5).getState());
    delete (payload.settings as { offlineBank?: number }).offlineBank;

    expect(deserializePayload(payload).settings.offlineBank).toBe(0);
  });
});
