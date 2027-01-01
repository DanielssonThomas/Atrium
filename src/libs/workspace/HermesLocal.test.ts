// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { mount, tick, unmount } from 'svelte';
import { Conversation } from '../runtime';
import type { Runtime, Setup, Snapshot } from '../native';
import SetupOrganism from './SetupOrganism.svelte';
import { ModelImport } from './model-import.svelte';

it.each([true, false])('connects the smallest compatible Hermes file, installed %s', async (installed) => {
  const file = {
    file: 'D:/models/simple.gguf',
    name: 'simple',
    size_mib: 4000,
    parts: 1,
    context: 131072,
    architecture: 'test',
    alias: 'optional:tag',
  };
  const setup: Setup = {
    launcher: installed ? 'launcher' : null,
    provider: 'hermes',
    online: false,
    selected: null,
    models: [],
    automatic: false,
    usage: { settled: 0, tokens: null, input: null, output: null, covered: 0 },
    min_context: 64000,
    catalog: [
      { ...file, name: 'offline', file: null },
      { ...file, name: 'short', file: 'short.gguf', context: 40960, size_mib: 2000 },
      { ...file, name: 'large', file: 'large.gguf', size_mib: 8000 },
      file,
    ],
    local: { installed: true, port: null, models: [] },
  };
  Object.assign(setup, { available_mib: 6000 });
  const configure = vi.fn(async () => {
    setup.selected = 'simple';
  });
  const api = {
    inspect: async () => structuredClone(setup),
    configure,
    resume: async () =>
      ({
        model: 'simple',
        session: 's',
        history: [],
        decisions: 0,
        pending: null,
        running: false,
        uncertain: false,
        usage: setup.usage,
      }) as unknown as Snapshot,
  } as unknown as Runtime;
  const session = new Conversation(api);
  const server = {
    install: vi.fn(async () => {
      setup.launcher = 'launcher';
    }),
    cloud: vi.fn(async () => ({ state: 'signin', models: [] as string[] })),
    signIn: vi.fn(),
    loaded: vi.fn(async () => [] as string[]),
    startLocal: vi.fn(async () => {
      setup.local = { installed: true, port: 18434, models: ['simple', 'large'] };
    }),
    stopLocal: vi.fn(async () => {
      setup.local = { installed: true, port: null, models: [] };
    }),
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
  async function click(name: string) {
    const button = [...target.querySelectorAll('button')].find((btn) => btn.textContent.trim() === name);
    if (!button) throw new Error(`Missing button ${name}`);
    button.click();
    for (let i = 0; i < 6; i++) await tick();
  }
  try {
    await tick();
    expect(server.install).not.toHaveBeenCalled();
    if (!installed) {
      await click('Review Hermes installation');
      expect(server.install).not.toHaveBeenCalled();
      expect(target.textContent).toContain('user PATH');
      await click('Install Hermes');
      await vi.waitFor(() => expect(session.setup?.launcher).toBe('launcher'));
      expect(server.install).toHaveBeenCalledOnce();
      expect(configure).not.toHaveBeenCalled();
    }
    expect(target.querySelector('article h3')?.textContent).toBe('simple');
    expect(target.querySelector('article button.primary')?.textContent.trim()).toBe('Connect');
    expect(target.querySelector('[aria-pressed="true"]')?.textContent).toContain('Selected');
    expect(target.textContent).toContain('ChatGPT');
    expect(server.startLocal).not.toHaveBeenCalled();
    await click('Start Hermes Local');
    expect(server.startLocal).toHaveBeenCalledExactlyOnceWith('launcher');
    await click('Connect');
    expect(configure).toHaveBeenCalledExactlyOnceWith('launcher', 'simple', true, 'hermes');
    expect(session.canSend).toBe(true);
    expect(target.textContent).toContain('Text to Hermes Local');
    expect(target.textContent).toContain('Audio stays on this PC');
    const original = session.snapshot;
    if (!original) throw new Error('Missing session');
    for (const work of [{ running: true }, { uncertain: true }, { decisions: 1 }]) {
      session.snapshot = { ...original, ...work };
      await tick();
      await click('Stop Hermes Local');
      expect(target.textContent).not.toContain('Confirm stop');
      expect(server.stopLocal).not.toHaveBeenCalled();
    }
    session.snapshot = original;
    await tick();
    await click('Stop Hermes Local');
    expect(server.stopLocal).not.toHaveBeenCalled();
    await click('Confirm stop');
    expect(server.stopLocal).toHaveBeenCalledOnce();
    expect(session.canSend).toBe(false);
    expect(session.snapshot?.session).toBe('s');
    await click('Connect');
    expect(server.startLocal).toHaveBeenCalledTimes(2);
    expect(session.canSend).toBe(true);
    expect(configure).toHaveBeenCalledOnce();
    expect(server.start).not.toHaveBeenCalled();
    expect(server.register).not.toHaveBeenCalled();
  } finally {
    session.dispose();
    await unmount(page);
  }
});
