// Format numbers to show scientific notation when appropriate
export const formatNumber = (num: number): string => {
  // Handle negative numbers
  const isNegative = num < 0;
  const absNum = Math.abs(num);

  // Early exit special cases for very small numbers
  if (absNum >= 0.0005 && absNum < 0.01) {
    return '0.01';
  }
  if (absNum >= -1e-7 && absNum <= 1e-7) {
    return '0.00';
  }
  if (absNum < 0.01) {
    return (isNegative ? '-' : '') + absNum.toExponential(2);
  }

  // For very large numbers, use scientific notation
  if (absNum >= 1000000000) {
    return (isNegative ? '-' : '') + absNum.toExponential(2);
  }

  if (absNum >= 1000000) {
    const millions = (absNum / 1000000).toFixed(2);

    return (isNegative ? '-' : '') + millions + 'M';
  }

  if (absNum >= 1000) {
    const thousands = (absNum / 1000).toFixed(2);

    return (isNegative ? '-' : '') + thousands + 'K';
  }

  // For regular numbers, show appropriate decimal places
  if (absNum >= 100) {
    return (isNegative ? '-' : '') + absNum.toFixed(0);
  }

  if (absNum >= 10) {
    return (isNegative ? '-' : '') + absNum.toFixed(1);
  }

  return (isNegative ? '-' : '') + absNum.toFixed(2);
};

/**
 * Format a resource amount or rate to three significant figures ("3.08",
 * "12.2", "196", "1.23K", "12.3K", "123K"), so its width barely changes as
 * it ticks. Values under ten and beyond the millions follow `formatNumber`.
 */
export const formatAmount = (num: number): string => {
  const absNum = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  if (absNum < 9.995 || absNum >= 999500000) {
    return formatNumber(num);
  }

  if (absNum < 999.5) {
    return sign + absNum.toPrecision(3);
  }

  if (absNum < 999500) {
    return sign + (absNum / 1000).toPrecision(3) + 'K';
  }

  return sign + (absNum / 1000000).toPrecision(3) + 'M';
};

// Alternative scientific notation formatter
export const formatScientific = (num: number): string => {
  if (num === 0) {return '0';}

  const isNegative = num < 0;
  const absNum = Math.abs(num);

  // Always use scientific notation for consistency
  return isNegative ? '-' + absNum.toExponential(2) : absNum.toExponential(2);
};

const formatter = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/**
 * Format a number exactly, with grouping separators and at most two decimals.
 *
 * This is the counterpart to `formatNumber`, which shortens a number to a
 * short form. Use this where the exact value matters, such as in a tooltip
 * that explains a shortened number.
 */
export const formatExact = (num: number): string =>
  formatter.format(num);

/** The percent a fraction stands for, floored to one decimal (a progress read-out). */
export const formatPercent = (fraction: number): string =>
  `${(Math.floor(fraction * 1000) / 10).toFixed(1)}%`;

/** The percent a small per-second fraction stands for, to two decimals. */
export const formatRatePercent = (fraction: number): string =>
  `${(fraction * 100).toFixed(2)}%`;
