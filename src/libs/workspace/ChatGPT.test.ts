// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import { Conversation } from '../runtime';
import type { Runtime, Setup } from '../native';
import SetupOrganism from './SetupOrganism.svelte';
import { ModelImport } from './model-import.svelte';

it.each([true, false])('routes a verified subscription through Hermes, signed in %s', async (signedIn) => {
  const setup: Setup = {
    launcher: 'hermes',
    online: false,
    selected: null,
    models: [],
    automatic: false,
    usage: { settled: 0, tokens: null, input: null, output: null, covered: 0 },
    min_context: 64000,
    provider: 'hermes',
    local: { installed: false, port: null, models: [] },
    catalog: [],
  };
  const api = {
    inspect: async () => structuredClone(setup),
    configure: vi.fn(async () => {
      setup.selected = 'account-model';
      setup.provider = 'chatgpt';
    }),
    resume: async () => ({
      session: 's',
      model: setup.selected,
      history: [],
      decisions: 0,
      running: false,
      pending: null,
      uncertain: false,
      usage: setup.usage,
    }),
    submit: vi.fn(),
    reasoning: vi.fn(async () => ({ levels: ['low', 'medium', 'high'], current: 'medium' })),
  };
  const session = new Conversation(api as unknown as Runtime);
  const server = {
    install: vi.fn(),
    cloud: vi.fn(async () =>
      signedIn
        ? { state: 'ready', models: ['account-model', 'other-model'] }
        : { state: 'signin', models: [] },
    ),
    signIn: vi.fn(async () => {
      signedIn = true;
    }),
    loaded: vi.fn(async () => []),
    startLocal: vi.fn(),
    stopLocal: vi.fn(),
    register: vi.fn(),
    owns: vi.fn(),
    stop: vi.fn(),
    locate: vi.fn(async () => null),
    start: vi.fn(),
  };
  await session.connect();
  const target = document.createElement('div');
  const page = mount(SetupOrganism, {
    target,
    props: { session, server, importer: new ModelImport(server) },
  });
  const flush = async () => {
    for (let i = 0; i < 8; i++) await tick();
  };
  async function choose(label: string) {
    const button = [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
    if (!button) throw new Error(`Missing ${label}`);
    button.click();
    await flush();
  }
  try {
    await flush();
    if (!signedIn) {
      expect(target.textContent).not.toContain('account-model');
      await choose('Sign in with ChatGPT');
      expect(server.signIn).toHaveBeenCalledExactlyOnceWith('hermes');
    } else expect(server.signIn).not.toHaveBeenCalled();
    expect(target.querySelector('article')?.textContent).toContain('plan allowance');
    expect(api.configure).not.toHaveBeenCalled();
    await choose('View ChatGPT');
    expect(target.querySelector('select')?.value).toBe('chatgpt');
    await choose('Show all');
    expect(target.querySelector('select')?.value).toBe('all');
    await choose('Connect');
    expect(api.configure).toHaveBeenCalledExactlyOnceWith('hermes', 'account-model', true, 'chatgpt');
    expect(session.canSend).toBe(true);
    expect(target.querySelector('[data-active="true"]')?.textContent).toContain('Connected');
    expect(target.textContent).toContain('Text to ChatGPT');
    expect(target.textContent).toContain('Audio stays on this PC');
    expect(api.reasoning).toHaveBeenCalledExactlyOnceWith('s', undefined);
    expect(target.querySelector('article select')?.textContent).toContain('high');
    const rows = target.querySelectorAll<HTMLButtonElement>('button.row');
    rows[1].click();
    await flush();
    expect(rows[0].textContent).toContain('Connected');
    expect(rows[1].textContent).toContain('Selected');
    const initialSignIns = server.signIn.mock.calls.length;
    signedIn = false;
    await choose('Refresh and reconnect');
    const header = () => target.querySelector('header')?.textContent;
    expect(header()).toContain('Sign in again to reconnect account-model');
    expect(target.querySelector('[data-active="true"]')).toBeNull();
    expect(server.signIn).toHaveBeenCalledTimes(initialSignIns);
    server.cloud.mockResolvedValueOnce({ state: 'ready', models: ['other-model'] });
    await choose('Sign in with ChatGPT');
    expect(header()).toContain('This account does not list account-model');
    expect(session.setup?.selected).toBe('account-model');
    await choose('Refresh and reconnect');
    expect(header()).not.toContain('does not list');
    expect(target.querySelector('[data-active="true"]')?.textContent).toContain('Connected');
    expect(api.configure).toHaveBeenCalledOnce();
    expect(api.submit).not.toHaveBeenCalled();
    expect(server.startLocal).not.toHaveBeenCalled();
    expect(server.start).not.toHaveBeenCalled();
  } finally {
    session.dispose();
    await unmount(page);
  }
});
