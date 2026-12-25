/**
 * Rounds a number using half-away-from-zero rounding, matching Spanish
 * Facturae accounting conventions.
 */
export function roundHalfUp(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Expected finite number, got ${String(value)}`);
  }
  const factor = 10 ** decimals;
  const sign = value < 0 ? -1 : 1;
  const scaled = Math.abs(value) * factor;
  // Add small epsilon to counter IEEE-754 binary representation drift (e.g. 1.005 * 100 = 100.49999999999999)
  const rounded = Math.floor(scaled + 0.5 + 1e-12) / factor;
  const result = sign * rounded;
  return Object.is(result, -0) ? 0 : result;
}

/**
 * Formats a number to match XSD DoubleTwoDecimalType (`-?[0-9]+\.[0-9]{2}`).
 */
export function formatTwoDecimals(value: number): string {
  const rounded = roundHalfUp(value, 2);
  return rounded.toFixed(2);
}

/**
 * Formats a number to match XSD DoubleUpToEightDecimalType (`-?[0-9]+(\.[0-9]{1,8})?`),
 * keeping at least 2 decimal places for readability while preserving up to 8 decimals
 * when needed (e.g. unit prices with 4 or 6 decimal places).
 */
export function formatUpToEightDecimals(value: number, minDecimals = 2): string {
  const rounded = roundHalfUp(value, 8);
  const fixed8 = rounded.toFixed(8);
  const trimmed = fixed8.replace(/0+$/, '');
  const parts = trimmed.split('.');
  const intPart = parts[0] ?? '0';
  const fracPart = parts[1] ?? '';
  if (minDecimals === 0 && fracPart.length === 0) {
    return intPart;
  }
  if (fracPart.length >= minDecimals) {
    return `${intPart}.${fracPart}`;
  }
  return `${intPart}.${fracPart.padEnd(minDecimals, '0')}`;
}
