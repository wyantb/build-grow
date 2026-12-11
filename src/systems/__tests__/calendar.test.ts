import { describe, it, expect } from 'vitest';
import {
  DAYS_PER_SEASON,
  formatCalendarDate,
  formatCalendarDateLong,
  formatLoopLabel,
  formatPlaytime,
  getCalendarDate,
  SECONDS_PER_DAY,
  SEASONS_PER_YEAR,
} from '../calendar.js';

describe('the calendar', () => {
  it('starts on the first day of spring', () => {
    expect.assertions(3);
    const date = getCalendarDate(0);

    expect(date.seasonName).toBe('Spring');
    expect(date.day).toBe(1);
    expect(date.year).toBe(1);
  });

  it('moves to the next day after a day is over', () => {
    expect.assertions(2);
    const date = getCalendarDate(SECONDS_PER_DAY);

    expect(date.day).toBe(2);
    expect(date.seasonName).toBe('Spring');
  });

  it('moves to the next season after a season is over', () => {
    expect.assertions(2);
    const date = getCalendarDate(SECONDS_PER_DAY * DAYS_PER_SEASON);

    expect(date.seasonName).toBe('Summer');
    expect(date.day).toBe(1);
  });

  it('runs through all four seasons', () => {
    expect.assertions(1);
    const names = Array.from({ length: SEASONS_PER_YEAR }, (_, index) =>
      getCalendarDate(SECONDS_PER_DAY * DAYS_PER_SEASON * index).seasonName);

    expect(names).toEqual(['Spring', 'Summer', 'Autumn', 'Winter']);
  });

  it('starts a new year after the last season', () => {
    expect.assertions(2);
    const date = getCalendarDate(SECONDS_PER_DAY * DAYS_PER_SEASON * SEASONS_PER_YEAR);

    expect(date.seasonName).toBe('Spring');
    expect(date.year).toBe(2);
  });

  it('formats the date for the header', () => {
    expect.assertions(2);
    expect(formatCalendarDate(0)).toBe('Spring, Day 1');
    expect(formatCalendarDate(SECONDS_PER_DAY * 4)).toBe('Spring, Day 5');
  });

  it('counts a partial day as part of the day it is in', () => {
    expect.assertions(1);
    expect(formatCalendarDate(SECONDS_PER_DAY * 2 + 30)).toBe('Spring, Day 3');
  });
});

describe('the long date', () => {
  it('starts at Year 1', () => {
    expect.assertions(1);
    expect(formatCalendarDateLong(0)).toBe('Year 1 -- Spring -- Day 1');
  });

  it('rolls the year', () => {
    expect.assertions(1);
    const oneYear = SECONDS_PER_DAY * DAYS_PER_SEASON * SEASONS_PER_YEAR;
    expect(formatCalendarDateLong(oneYear)).toBe('Year 2 -- Spring -- Day 1');
  });

  it('shows the season and day of summer', () => {
    expect.assertions(1);
    const summerDay8 = SECONDS_PER_DAY * DAYS_PER_SEASON + SECONDS_PER_DAY * 7;
    expect(formatCalendarDateLong(summerDay8)).toBe('Year 1 -- Summer -- Day 8');
  });
});

describe('the playtime label', () => {
  it('shows seconds under a minute', () => {
    expect.assertions(2);
    expect(formatPlaytime(0)).toBe('0s');
    expect(formatPlaytime(45)).toBe('45s');
  });

  it('shows minutes and seconds under an hour', () => {
    expect.assertions(2);
    expect(formatPlaytime(60)).toBe('1m 0s');
    expect(formatPlaytime(45 * 60 + 30)).toBe('45m 30s');
  });

  it('shows hours, minutes and seconds over an hour', () => {
    expect.assertions(2);
    expect(formatPlaytime(3600)).toBe('1h 0m 0s');
    expect(formatPlaytime(3600 + 12 * 60 + 30)).toBe('1h 12m 30s');
  });

  it('floors a fractional second', () => {
    expect.assertions(1);
    expect(formatPlaytime(45.9)).toBe('45s');
  });

  it('numbers loops from 1 for the player', () => {
    expect.assertions(2);
    expect(formatLoopLabel(0)).toBe('Loop 1');
    expect(formatLoopLabel(2)).toBe('Loop 3');
  });
});
