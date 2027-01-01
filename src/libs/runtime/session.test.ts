import { afterEach, expect, it, vi } from 'vitest';
import type { Runtime, Snapshot, Progress } from '../native';
import { Conversation } from './session.svelte';

const usage = { covered: 0, settled: 0, tokens: null, input: null, output: null };
const snapshot: Snapshot = {
  session: 's',
  model: 'local',
  pending: null,
  history: [],
  uncertain: false,
  running: false,
  decisions: 0,
  outcome: null,
  usage,
};
function adapter() {
  return {
    inspect: vi.fn(async () => ({
      launcher: 'approved',
      models: ['local'],
      selected: 'local',
      online: true,
      automatic: true,
      usage,
    })),
    configure: vi.fn(),
    clearUsage: vi.fn(async () => usage),
    resume: vi.fn(async () => snapshot),
    cancel: vi.fn(),
    submit: vi.fn<Runtime['submit']>(),
  };
}
afterEach(() => vi.useRealTimers());
it('refreshes both usage views after clearing and keeps the original session and draft', async () => {
  const api = adapter();
  const session = new Conversation(api);
  api.resume.mockResolvedValueOnce({
    ...snapshot,
    usage: { input: 100, output: 30, tokens: 130, settled: 1, covered: 1 },
  });
  await session.connect();
  session.draft = 'next';
  await session.clearUsage();
  expect(session.snapshot?.usage).toEqual(usage);
  expect(session.setup?.usage).toEqual(usage);
  expect(session.snapshot?.session).toBe('s');
  expect(session.draft).toBe('next');
  expect(session.canSend).toBe(true);
  expect(api.cancel).not.toHaveBeenCalled();
  session.dispose();
});
it('allows an explicit stop of a recovered operation exactly once', async () => {
  const api = adapter();
  api.resume.mockResolvedValue({ ...snapshot, pending: 'original', running: true });
  const session = new Conversation(api);
  await session.connect();
  await Promise.all([session.stop(), session.stop()]);
  session.dispose();
  expect(api.cancel).toHaveBeenCalledExactlyOnceWith('original', true);
  expect(api.submit).not.toHaveBeenCalled();
});
it('keeps restored history readable when the configured model disappears and blocks sends', async () => {
  const api = adapter();
  api.inspect.mockResolvedValue({ ...(await api.inspect()), models: [], online: false });
  const session = new Conversation(api);
  await session.connect();
  expect(session.snapshot?.session).toBe('s');
  expect(session.canSend).toBe(false);
  session.dispose();
});
it('recovers only by reading, rejects stale chunks and blocks uncertain work', async () => {
  vi.useFakeTimers();
  const api = adapter();
  const session = new Conversation(api);
  await session.connect();
  session.draft = 'hello';
  let stale: ((p: Progress) => void) | undefined;
  api.submit.mockImplementationOnce(async (operation, _id, _text, update) => {
    stale = update;
    update({ operation, admission: 'a', text: 'Hi' });
    throw new Error('lost');
  });
  api.resume.mockResolvedValueOnce({ ...snapshot, uncertain: true });
  const first = session.send('hello');
  await session.send('hello');
  await first;
  await vi.advanceTimersByTimeAsync(2000);
  stale?.({ operation: 'old', admission: 'a', text: 'stale' });
  expect(session.partial).not.toBe('stale');
  expect(session.canSend).toBe(false);
  expect(api.submit).toHaveBeenCalledTimes(1);
  expect(api.resume).toHaveBeenCalledTimes(2);
  expect(api.cancel).not.toHaveBeenCalled();
  session.dispose();
});
it('coalesces reconnections and drops callbacks on disposal', async () => {
  vi.useFakeTimers();
  const api = adapter();
  api.resume.mockRejectedValueOnce('offline');
  const session = new Conversation(api);
  await Promise.all([session.connect(), session.connect()]);
  expect(api.resume).toHaveBeenCalledTimes(1);
  session.dispose();
  await vi.advanceTimersByTimeAsync(15000);
  expect(api.resume).toHaveBeenCalledTimes(1);
  expect(api.cancel).not.toHaveBeenCalled();
});
it('preserves a newer draft when the previous message is admitted', async () => {
  const api = adapter();
  const session = new Conversation(api);
  await session.connect();
  session.draft = 'sent';
  api.submit.mockImplementationOnce(async (operation, _id, _text, update) => {
    session.draft = 'next';
    update({ operation, admission: 'a', text: 'hello' });
    return { ...snapshot, history: [{ role: 'assistant', text: 'hello' }] };
  });
  await session.send(session.draft);
  expect(session.draft).toBe('next');
  expect(session.snapshot?.history).toHaveLength(1);
  session.dispose();
});
