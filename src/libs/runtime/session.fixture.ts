import { vi } from 'vitest';
import type { Runtime, Snapshot } from '../native';
export const usage = { covered: 0, settled: 0, tokens: null, input: null, output: null };
export const snapshot: Snapshot = {
  context: { observed: null, last_input: null, last_output: null, tokens: null, limit: null, source: null },
  session: 's',
  model: 'local',
  pending: null,
  history: [],
  uncertain: false,
  recovery: null,
  running: false,
  decisions: 0,
  outcome: null,
  usage,
};
export function adapter() {
  return {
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
    reopen: vi.fn(),
    conversations: vi.fn(),
    reasoning: vi.fn(),
    configure: vi.fn(),
    activity: vi.fn(async () => ({ days: [], routes: [] })),
    clearUsage: vi.fn(async () => usage),
    resume: vi.fn(async () => snapshot),
    restart: vi.fn(async (_id: string) => ({ ...snapshot, session: 'new' })),
    resolve: vi.fn(async (_key: string) => snapshot),
    cancel: vi.fn(),
    submit: vi.fn<Runtime['submit']>(),
  };
}
