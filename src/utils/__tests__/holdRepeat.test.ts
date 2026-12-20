import { describe, expect, it } from 'vitest';
import {
  createHoldRepeater, HOLD_ACCELERATED_STEP, HOLD_ACCELERATE_MS, HOLD_DELAY_MS, HOLD_INTERVAL_MS,
} from '../holdRepeat.js';

/** A manual clock: timers fire as time is advanced. */
const makeClock = () => {
  let time = 0;
  let nextId = 1;
  const pending = new Map<number, { at: number; fn: () => void }>();

  return {
    timers: {
      setTimeout: (fn: () => void, ms: number) => {
        pending.set(nextId, { at: time + ms, fn });

        return nextId++;
      },
      clearTimeout: (h: unknown) => { pending.delete(h as number); },
      now: () => time,
    },
    advance: (ms: number) => {
      const end = time + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) {break;}
        pending.delete(due[0]);
        time = due[1].at;
        due[1].fn();
      }
      time = end;
    },
  };
};

describe('createHoldRepeater', () => {
  it('does nothing for a tap shorter than the hold delay', () => {
    expect.assertions(2);
    const clock = makeClock();
    const steps: number[] = [];
    const hold = createHoldRepeater((n) => {
      steps.push(n);

      return true;
    }, clock.timers);
    hold.start();
    clock.advance(HOLD_DELAY_MS - 1);
    hold.stop();
    clock.advance(5000);

    expect(steps).toEqual([]);
    expect(hold.consumeRepeated()).toBe(false);
  });

  it('repeats once held, then moves in larger steps, and marks the click to ignore', () => {
    expect.assertions(4);
    const clock = makeClock();
    const steps: number[] = [];
    const hold = createHoldRepeater((n) => {
      steps.push(n);

      return true;
    }, clock.timers);
    hold.start();
    clock.advance(HOLD_DELAY_MS + HOLD_INTERVAL_MS * 2);

    expect(steps).toEqual([1, 1, 1]);

    clock.advance(HOLD_ACCELERATE_MS);
    hold.stop();

    expect(steps.at(-1)).toBe(HOLD_ACCELERATED_STEP);
    expect(hold.consumeRepeated()).toBe(true);
    expect(hold.consumeRepeated()).toBe(false);
  });

  it('stops repeating once a step reports it cannot go on', () => {
    expect.assertions(1);
    const clock = makeClock();
    let calls = 0;
    const hold = createHoldRepeater(() => ++calls < 2, clock.timers);
    hold.start();
    clock.advance(10000);

    expect(calls).toBe(2);
  });
});
