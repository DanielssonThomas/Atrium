// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Resources } from './resources.svelte';

const release = vi.fn(async () => {});
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
});

it('reports observed private memory changes only while the matching recognizer is resident', async () => {
  // Existing void engines remain usable. A native load may also return a measured delta.
  const measurement = vi.fn().mockResolvedValueOnce(12582912).mockResolvedValueOnce(null);
  const r = new Resources({ prepare: measurement, release });
  r.select('Responsive');
  await vi.advanceTimersByTimeAsync(0);
  expect({ state: r.state, loadBytes: r.loadBytes }).toEqual({
    state: 'Ready',
    loadBytes: 12582912,
  });
  r.changeRecognizer('Base');
  await vi.advanceTimersByTimeAsync(0);
  expect({ state: r.state, loadBytes: r.loadBytes }).toEqual({
    state: 'Ready',
    loadBytes: null,
  });
  r.select('Efficient');
  await vi.advanceTimersByTimeAsync(0);
  expect({ state: r.state, loadBytes: r.loadBytes }).toEqual({
    state: 'Released',
    loadBytes: null,
  });
  r.dispose();
});
