// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Resources } from './resources.svelte';

const engine = { prepare: vi.fn(async () => {}), release: vi.fn(async () => {}) };
it('retains the independent local model choice and changes weights only between turns', async () => {
  const r = new Resources(engine);
  expect(r.recognizer).toBe('Tiny');
  r.select('Responsive');
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.prepare).toHaveBeenLastCalledWith('Tiny');
  r.begin();
  expect(r.changeRecognizer('Base')).toBe(false);
  r.end();
  expect(r.changeRecognizer('Base')).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.release).toHaveBeenCalledOnce();
  expect(engine.prepare).toHaveBeenLastCalledWith('Base');
  r.dispose();
  expect(new Resources(engine).recognizer).toBe('Base');
});
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
});

it('keeps the most recent valid delay through switches and reload', async () => {
  const r = new Resources(engine);
  expect([r.mode, r.seconds]).toEqual(['Balanced', 120]);
  r.timeout(18);
  for (const bad of [0, -1, NaN, Infinity, 2147484]) expect(r.timeout(bad)).toBe(false);
  r.select('Efficient');
  const next = new Resources(engine);
  expect([next.mode, next.seconds]).toEqual(['Efficient', 18]);
  next.select('Balanced');
  expect(next.seconds).toBe(18);
  next.timeout(120);
  expect(new Resources(engine).seconds).toBe(120);
});

it('prepares on demand, defers release during use and starts a fresh interval after work', async () => {
  const r = new Resources(engine);
  expect(engine.prepare).not.toHaveBeenCalled();
  r.begin();
  await r.ready();
  r.end();
  await vi.advanceTimersByTimeAsync(119999);
  r.begin();
  await vi.advanceTimersByTimeAsync(130000);
  expect(engine.release).not.toHaveBeenCalled();
  r.end();
  await vi.advanceTimersByTimeAsync(120000);
  expect(engine.release).toHaveBeenCalledOnce();
  expect(r.state).toBe('Released');
});

it('accounts for elapsed idle time on edits and resume', async () => {
  const r = new Resources(engine);
  r.begin();
  await r.ready();
  r.end();
  await vi.advanceTimersByTimeAsync(40000);
  r.timeout(45);
  await vi.advanceTimersByTimeAsync(4999);
  expect(engine.release).not.toHaveBeenCalled();
  vi.setSystemTime(Date.now() + 3000);
  r.resume();
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.release).toHaveBeenCalledOnce();
});

it('pins responsive, releases efficient on completion, exposes failures and retries', async () => {
  const r = new Resources(engine);
  r.select('Responsive');
  await vi.advanceTimersByTimeAsync(250000);
  expect(r.state).toBe('Ready');
  r.begin();
  r.select('Efficient');
  expect(engine.release).not.toHaveBeenCalled();
  engine.release.mockRejectedValueOnce(new Error());
  r.end();
  await vi.advanceTimersByTimeAsync(0);
  expect(r.state).toBe('Release failed');
  expect(r.lastRelease).toBe('Failed');
  r.retry();
  await vi.advanceTimersByTimeAsync(0);
  expect(r.state).toBe('Released');
  expect(r.lastRelease).toBe('Confirmed');
});

it('serializes a new request behind an in-flight release and releases on exit', async () => {
  const r = new Resources(engine);
  r.select('Efficient');
  r.begin();
  await r.ready();
  let resume!: () => void;
  engine.release.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      resume = resolve;
    }),
  );
  r.end();
  await vi.advanceTimersByTimeAsync(0);
  r.begin();
  const second = r.ready();
  expect(engine.prepare).toHaveBeenCalledOnce();
  resume();
  await second;
  expect(engine.prepare).toHaveBeenCalledTimes(2);
  r.end();
  r.dispose();
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.release).toHaveBeenCalledTimes(2);
});
it('drops obsolete release intents when another mode wins, and reassesses edits while awake', async () => {
  const r = new Resources(engine);
  r.begin();
  await r.ready();
  r.end();
  await vi.advanceTimersByTimeAsync(10000);
  r.timeout(8);
  r.select('Responsive');
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.release).not.toHaveBeenCalled();
  r.select('Balanced');
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.release).toHaveBeenCalledOnce();
});

it('retries unavailable recognition without capturing and cleans up after pending prepare', async () => {
  engine.prepare.mockRejectedValueOnce(new Error());
  const r = new Resources(engine);
  r.select('Responsive');
  await vi.advanceTimersByTimeAsync(0);
  expect(r.state).toBe('Unavailable');
  r.retry();
  await vi.advanceTimersByTimeAsync(0);
  expect(r.state).toBe('Ready');
  r.dispose();
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.release).toHaveBeenCalledOnce();
});

it('does not present the old model as ready when timeout changes during replacement', async () => {
  const r = new Resources(engine);
  r.begin();
  await r.ready();
  r.end();
  expect(r.changeRecognizer('Base')).toBe(true);
  r.timeout(300);
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.release).toHaveBeenCalledOnce();
  expect(r.state).toBe('Released');
  r.dispose();
});

it('accounts for a sleeping clock on timeout edit without waiting for focus', async () => {
  const r = new Resources(engine);
  r.begin();
  await r.ready();
  r.end();
  vi.setSystemTime(Date.now() + 30000);
  r.timeout(15);
  await vi.advanceTimersByTimeAsync(0);
  expect(engine.release).toHaveBeenCalledOnce();
  r.dispose();
});

it('drains a previous profile before the replacement prepares the shared engine', async () => {
  const prior = new Resources(engine);
  prior.begin();
  await prior.ready();
  let finish!: () => void;
  engine.release.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  prior.dispose();
  const next = new Resources(engine);
  next.begin();
  const loading = next.ready();
  await vi.advanceTimersByTimeAsync(0);
  const started = engine.prepare.mock.calls.length;
  finish();
  await loading;
  expect(started).toBe(1);
  expect(engine.prepare).toHaveBeenCalledTimes(2);
  expect(next.state).toBe('Ready');
  next.dispose();
});
