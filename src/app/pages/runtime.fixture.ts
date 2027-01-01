import { vi } from 'vitest';
import type { Services, Runtime } from '../../libs/native';

export function runtimeFixture() {
  const usage = { tokens: null, covered: 0, settled: 0, input: null, output: null };
  const api: Runtime = {
    inspect: vi.fn(async () => ({
      launcher: null,
      models: [],
      catalog: [],
      min_context: 64000,
      provider: 'ollama' as const,
      local: { installed: true, port: null, models: [] },
      online: false,
      selected: null,
      automatic: false,
      usage,
    })),
    clearUsage: vi.fn(),
    activity: vi.fn(),
    resume: vi.fn(),
    reopen: vi.fn(),
    conversations: vi.fn(),
    reasoning: vi.fn(),
    restart: vi.fn(),
    configure: vi.fn(),
    submit: vi.fn(),
    cancel: vi.fn(),
    resolve: vi.fn(),
  };

  const createRuntime = vi.fn<Services['createRuntime']>();

  createRuntime.mockReturnValue(api);
  const connector = vi.fn().mockRejectedValue(new Error('unavailable'));
  const services: Services = {
    connector,
    compression: vi.fn(),
    migrate: vi.fn(),
    kanban: vi.fn(),
    governance: vi.fn(),
    server: {
      install: vi.fn(),
      cloud: vi.fn(async () => ({ state: 'signin', models: [] as string[] })),
      signIn: vi.fn(),
      loaded: vi.fn(async () => [] as string[]),
      startLocal: vi.fn(),
      stopLocal: vi.fn(),
      owns: vi.fn(async () => false),
      stop: vi.fn(),
      register: vi.fn(),
      locate: vi.fn(async () => null),
      start: vi.fn(),
    },
    limits: { rehearse: vi.fn(), read: vi.fn(), save: vi.fn() },
    wake: { start: vi.fn(), stop: vi.fn(), frame: vi.fn(), reveal: vi.fn() },
    createRuntime,
    setPreferenceSharing: vi.fn(),
    readMemory: vi.fn(async () => ({
      historical: [],
      observations: [],
      days: [],
      preferences: [],
      notes: [],
    })),
    forgetCounts: vi.fn(),
    readSkills: vi.fn(async () => []),
    playbackSource: { start: vi.fn() },
    speech: { prepare: vi.fn(), release: vi.fn(), transcribe: vi.fn() },
  };
  async function ready() {
    vi.mocked(api.inspect).mockResolvedValue({
      ...(await api.inspect()),
      selected: 'local',
      models: ['local'],
      online: true,
    });
    const turn = {
      context: {
        observed: null,
        last_input: null,
        last_output: null,
        tokens: null,
        limit: null,
        source: null,
      },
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
    vi.mocked(api.resume).mockResolvedValue(turn);
    return turn;
  }
  return { api, ready, createRuntime, services, connector };
}
