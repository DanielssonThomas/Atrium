import { expect, it } from 'vitest';
import { contextUsage } from './contextUsage';

it('calculates only from valid observed values and clamps the visual occupancy', () => {
  expect(contextUsage(null, 100)).toEqual({
    used: null,
    capacity: 100,
    remaining: null,
    percent: null,
    fraction: null,
  });
  expect(contextUsage(0, 100)).toEqual({ used: 0, capacity: 100, remaining: 100, percent: 0, fraction: 0 });
  expect(contextUsage(125, 100)).toEqual({
    used: 125,
    capacity: 100,
    remaining: 0,
    percent: 125,
    fraction: 1,
  });
  expect(contextUsage(-1, 0)).toEqual({
    used: null,
    capacity: null,
    remaining: null,
    percent: null,
    fraction: null,
  });
  expect(contextUsage(Number.NaN, Number.POSITIVE_INFINITY)).toEqual({
    used: null,
    capacity: null,
    remaining: null,
    percent: null,
    fraction: null,
  });
});
