import { expect, it, vi } from 'vitest';
import type { Runtime, Snapshot } from '../native';
import { Conversation } from './session.svelte';

it('requires a current review, resolves once and never submits a replacement', async () => {
  const usage = { settled: 0, covered: 0, tokens: null, input: null, output: null };
  const state: Snapshot = {
    context: { observed: null, last_input: null, last_output: null, tokens: null, limit: null, source: null },
    session: 's',
    model: 'local',
    pending: null,
    history: [],
    uncertain: true,
    running: true,
    recovery: 'same',
    decisions: 0,
    outcome: null,
    usage,
  };
  const api: Runtime = {
    reopen: vi.fn(),
    conversations: vi.fn(),
    reasoning: vi.fn(),
    restart: vi.fn(),
    inspect: vi.fn(async () => ({
      launcher: 'approved',
      models: ['local'],
      catalog: [],
      min_context: 64000,
      provider: 'ollama' as const,
      local: { installed: true, port: null, models: [] },
      selected: 'local',
      online: true,
      automatic: true,
      usage,
    })),
    configure: vi.fn(),
    activity: vi.fn(async () => ({ days: [], routes: [] })),
    resume: vi.fn(async () => state),
    cancel: vi.fn(),
    submit: vi.fn(),
    clearUsage: vi.fn(),
    resolve: vi.fn(async () => ({
      ...state,
      uncertain: false,
      running: false,
      recovery: null,
      outcome: 'interrupted',
    })),
  };
  const session = new Conversation(api);
  await session.connect();
  session.draft = 'next';
  await session.resolve('wrong');
  expect(api.resolve).not.toHaveBeenCalled();
  expect(session.canSend).toBe(false);
  await Promise.all([session.resolve('same'), session.resolve('same')]);
  expect(api.resolve).toHaveBeenCalledExactlyOnceWith('same');
  expect(api.submit).not.toHaveBeenCalled();
  expect(api.cancel).not.toHaveBeenCalled();
  expect(session.snapshot?.outcome).toBe('interrupted');
  expect(session.draft).toBe('next');
  expect(session.canSend).toBe(true);
  session.dispose();
});
