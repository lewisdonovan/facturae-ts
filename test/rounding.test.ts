import { describe, expect, it } from 'vitest';
import {
  formatTwoDecimals,
  formatUpToEightDecimals,
  roundHalfUp,
} from '../src/rounding.js';

describe('rounding helpers', () => {
  it('rounds half away from zero for positive and negative values', () => {
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
    expect(roundHalfUp(2.345, 2)).toBe(2.35);
    expect(roundHalfUp(-1.005, 2)).toBe(-1.01);
    expect(roundHalfUp(-0.0001, 2)).toBe(0);
    expect(Object.is(roundHalfUp(-0.0001, 2), -0)).toBe(false);
  });

  it('throws on non-finite numbers', () => {
    expect(() => roundHalfUp(Number.NaN)).toThrow(RangeError);
    expect(() => roundHalfUp(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('formats DoubleTwoDecimalType values', () => {
    expect(formatTwoDecimals(100)).toBe('100.00');
    expect(formatTwoDecimals(12.3)).toBe('12.30');
    expect(formatTwoDecimals(1.005)).toBe('1.01');
  });

  it('formats DoubleUpToEightDecimalType values', () => {
    expect(formatUpToEightDecimals(10)).toBe('10.00');
    expect(formatUpToEightDecimals(10.123456)).toBe('10.123456');
    expect(formatUpToEightDecimals(10.123456789)).toBe('10.12345679');
    expect(formatUpToEightDecimals(10, 0)).toBe('10');
  });
});
