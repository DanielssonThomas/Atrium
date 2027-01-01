import { afterEach, expect, it, vi } from 'vitest';
import { adapter, snapshot } from './session.fixture';
import { Conversation } from './session.svelte';

afterEach(() => vi.useRealTimers());

it('refreshes decisions without running work on wake and polls until Hermes clears them', async () => {
  vi.useFakeTimers();
  const api = adapter();
  const session = new Conversation(api);
  const waiting = { ...snapshot, decisions: 1 };
  api.resume.mockResolvedValueOnce(waiting).mockResolvedValueOnce(waiting);
  await session.connect();
  expect(session.label).toBe('Decision pending');
  expect(session.active).toBe(false);
  expect(session.canSend).toBe(false);
  await vi.advanceTimersByTimeAsync(1000);
  session.wake();
  session.wake();
  await vi.advanceTimersByTimeAsync(0);
  expect(api.resume).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(2499);
  expect(session.canSend).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(api.resume).toHaveBeenCalledTimes(3);
  expect(session.canSend).toBe(true);
  expect(api.resolve).not.toHaveBeenCalled();
  expect(api.submit).not.toHaveBeenCalled();
  expect(api.cancel).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  session.dispose();
});

it('ignores a late cancel error after the original turn settles and another stop is pending', async () => {
  vi.useFakeTimers();
  const api = adapter();
  const session = new Conversation(api);
  api.resume.mockResolvedValueOnce({ ...snapshot, pending: 'first' });
  await session.connect();
  let reject!: (error: Error) => void;
  api.cancel.mockReturnValueOnce(new Promise<void>((_, fail) => (reject = fail)));
  const late = session.stop();
  await vi.advanceTimersByTimeAsync(2500);
  expect(session.canSend).toBe(true);
  api.resume.mockResolvedValueOnce({ ...snapshot, pending: 'second' });
  await session.connect();
  await session.stop();
  reject(new Error('first turn already finished'));
  await late;
  expect(session.issue).toBe('');
  expect(session.stopping).toBe(true);
  await session.stop();
  expect(api.cancel.mock.calls).toEqual([
    ['first', true],
    ['second', true],
  ]);
  session.dispose();
});

it('replaces duplicate recovered snapshots without repeating history, usage or dispatch', async () => {
  vi.useFakeTimers();
  const api = adapter();
  const session = new Conversation(api);
  const completed = {
    ...snapshot,
    outcome: 'completed',
    history: [{ role: 'assistant', text: 'one result' }],
    usage: { covered: 1, settled: 1, tokens: 15, input: 10, output: 5 },
  };
  api.resume.mockResolvedValueOnce({ ...snapshot, pending: 'saved' }).mockResolvedValue(completed);
  await session.connect();
  await vi.advanceTimersByTimeAsync(2500);
  expect(session.snapshot).toEqual(completed);
  await Promise.all([session.connect(), session.connect()]);
  expect(api.resume).toHaveBeenCalledTimes(3);
  expect(session.snapshot).toEqual(completed);
  expect(api.submit).not.toHaveBeenCalled();
  expect(api.cancel).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  session.dispose();
});
