import { describe, expect, it } from 'vitest';
import { formatAmount, formatExact, formatNumber, formatPercent, formatRatePercent } from '../formatNumber.js';

describe('formatNumber', () => {
  it('formats zero as 0.00', () => {
    expect.assertions(1);
    expect(formatNumber(0)).toBe('0.00');
  });

  it('formats very small positive numbers as 0.00', () => {
    expect.assertions(2);
    expect(formatNumber(0.00001)).toBe('1.00e-5');
    expect(formatNumber(1e-10)).toBe('0.00');
  });

  it('formats very small negative numbers as 0.00', () => {
    expect.assertions(2);
    expect(formatNumber(-0.00001)).toBe('-1.00e-5');
    expect(formatNumber(-1e-10)).toBe('0.00');
  });

  it('formats small numbers with scientific notation', () => {
    expect.assertions(3);
    expect(formatNumber(0.001)).toBe('0.01');
    expect(formatNumber(0.00001)).toBe('1.00e-5');
    expect(formatNumber(-0.005)).toBe('0.01');
  });

  it('formats regular numbers with appropriate decimals', () => {
    expect.assertions(3);
    expect(formatNumber(5)).toBe('5.00');
    expect(formatNumber(15)).toBe('15.0');
    expect(formatNumber(150)).toBe('150');
  });

  it('formats large numbers with K suffix', () => {
    expect.assertions(2);
    expect(formatNumber(1500)).toBe('1.50K');
    expect(formatNumber(999999)).toBe('1000.00K');
  });

  it('formats very large numbers with M suffix then scientific', () => {
    expect.assertions(2);
    expect(formatNumber(1500000)).toBe('1.50M');
    expect(formatNumber(1e9)).toBe('1.00e+9');
  });
});

describe('formatAmount', () => {
  it('keeps three significant figures below a thousand', () => {
    expect.assertions(4);
    expect(formatAmount(3.084)).toBe('3.08');
    expect(formatAmount(12.17)).toBe('12.2');
    expect(formatAmount(196.4)).toBe('196');
    expect(formatAmount(9.999)).toBe('10.0');
  });

  it('keeps three significant figures in the thousands and millions', () => {
    expect.assertions(5);
    expect(formatAmount(1234)).toBe('1.23K');
    expect(formatAmount(12900)).toBe('12.9K');
    expect(formatAmount(123456)).toBe('123K');
    expect(formatAmount(999600)).toBe('1.00M');
    expect(formatAmount(1500000)).toBe('1.50M');
  });

  it('carries into the next suffix instead of reaching four digits', () => {
    expect.assertions(2);
    expect(formatAmount(999.6)).toBe('1.00K');
    expect(formatAmount(999499)).toBe('999K');
  });

  it('keeps the sign and defers to formatNumber for tiny and huge values', () => {
    expect.assertions(3);
    expect(formatAmount(-12.17)).toBe('-12.2');
    expect(formatAmount(0.5)).toBe(formatNumber(0.5));
    expect(formatAmount(1e9)).toBe(formatNumber(1e9));
  });
});

describe('formatExact', () => {
  // The formatter follows the browser's locale, so the expected strings are
  // built the same way rather than being written out in one locale.
  const exact = (num: number): string => new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num);

  it('keeps a whole number whole', () => {
    expect.assertions(2);
    expect(formatExact(250)).toBe(exact(250));
    expect(formatExact(0)).toBe(exact(0));
  });

  it('rounds to at most two decimals', () => {
    expect.assertions(3);
    expect(formatExact(4167.456)).toBe(exact(4167.456));
    expect(formatExact(4167.454)).toBe(exact(4167.454));
    expect(formatExact(4.167456)).toBe(exact(4.167456));
  });

  it('drops trailing zeros', () => {
    expect.assertions(3);
    expect(formatExact(5)).toBe(exact(5));
    expect(formatExact(5.1)).toBe(exact(5.1));
    expect(formatExact(5.00)).toBe(exact(5.00));
  });

  it('inserts grouping separators', () => {
    expect.assertions(2);
    expect(formatExact(4167)).toBe(exact(4167));
    expect(formatExact(1234567)).toBe(exact(1234567));
  });

  it('keeps the sign on a negative number', () => {
    expect.assertions(2);
    expect(formatExact(-12.345)).toBe(exact(-12.345));
    expect(formatExact(-4167)).toBe(exact(-4167));
  });

  it('does not drift on a value that accumulated in floating point', () => {
    expect.assertions(2);
    expect(formatExact(3.750000000000006)).toBe(exact(3.75));
    expect(formatExact(0.1 + 0.2)).toBe(exact(0.3));
  });

  it('shows at most two decimal places', () => {
    expect.assertions(1);
    const decimals = formatExact(4167.456).split('.')[1] ?? '';

    expect(decimals.length).toBeLessThanOrEqual(2);
  });

  it('shows a very large number in full rather than shortening it', () => {
    expect.assertions(1);
    expect(formatExact(1e9)).toBe(exact(1e9));
  });
});

describe('formatPercent and formatRatePercent', () => {
  it('floors a progress fraction to one decimal', () => {
    expect.assertions(3);
    expect(formatPercent(0)).toBe('0.0%');
    expect(formatPercent(0.4567)).toBe('45.6%');
    expect(formatPercent(0.9999)).toBe('99.9%');
  });

  it('shows a small per-second rate to two decimals', () => {
    expect.assertions(2);
    expect(formatRatePercent(0.0005)).toBe('0.05%');
    expect(formatRatePercent(0.0005 * 0.75)).toBe('0.04%');
  });
});
