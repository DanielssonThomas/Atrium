import { expect, it } from 'vitest';
import { Conversation } from './session.svelte';
import { adapter, snapshot } from './session.fixture';

it('requires a current settled conversation and excludes concurrent requests', async () => {
  const api = adapter();
  const session = new Conversation(api);
  await session.connect();
  session.draft = 'unsent';
  for (const guard of [{ pending: 'pending' }, { decisions: 1 }, { running: true }, { uncertain: true }]) {
    session.snapshot = { ...snapshot, ...guard };
    await expect(session.reopen('s', 't')).rejects.toThrow();
  }
  session.snapshot = snapshot;
  await expect(session.reopen('stale', 't')).rejects.toThrow();
  await expect(session.reopen('s', 's')).rejects.toThrow();
  api.reopen.mockResolvedValueOnce({ ...snapshot, session: 't' });
  const request = session.reopen('s', 't');
  await expect(session.reopen('s', 'u')).rejects.toThrow();
  await request;
  expect(api.reopen).toHaveBeenCalledTimes(1);
  expect(api.reopen).toHaveBeenCalledWith('s', 't');
  expect(session.snapshot.session).toBe('t');
  expect(session.draft).toBe('unsent');
  expect(api.submit).not.toHaveBeenCalled();
  session.dispose();
});

it('does not present a mismatched model as connected', async () => {
  const api = adapter();
  const session = new Conversation(api);
  await session.connect();
  api.reopen.mockResolvedValueOnce({ ...snapshot, session: 't', model: 'other' });
  await expect(session.reopen('s', 't')).rejects.toThrow();
  expect(session.phase).toBe('offline');
  expect(session.snapshot?.session).toBe('s');
  expect(api.submit).not.toHaveBeenCalled();
  session.dispose();
});

it('clears readings for the latest turn without erasing window occupancy', async () => {
  const api = adapter();
  const session = new Conversation(api);
  api.resume.mockResolvedValueOnce({
    ...snapshot,
    context: { ...snapshot.context, tokens: 12, last_input: 5, last_output: 3 },
  });
  await session.connect();
  await session.clearUsage();
  expect(session.snapshot?.context).toMatchObject({ tokens: 12, last_input: null, last_output: null });
  session.dispose();
});
