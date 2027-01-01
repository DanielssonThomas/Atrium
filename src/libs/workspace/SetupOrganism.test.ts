// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import type { Conversation } from '../runtime';
import type { Setup } from '../native';
import SetupOrganism from './SetupOrganism.svelte';
import { ModelImport } from './model-import.svelte';

it('lists local files alongside live and offline tags without silently importing or switching', async () => {
  const tag = {
    name: 'live',
    file: null,
    context: null,
    architecture: null,
    parts: 0,
    alias: null,
    size_mib: 1068,
  };
  const file = {
    ...tag,
    name: 'larger',
    file: 'D:/models/local.gguf',
    architecture: 'llama',
    parts: 1,
    context: 131072,
    alias: 'atrium-larger:1',
  };
  const setup: Setup = {
    models: ['live', 'second'],
    min_context: 64000,
    provider: 'ollama' as const,
    local: { installed: true, port: null, models: [] },
    catalog: [
      tag,
      { ...tag, name: 'second' },
      { ...tag, name: 'cached' },
      file,
      { ...file, file: 'D:/small.gguf', name: 'small', context: 40960, alias: null },
    ],
    selected: 'live',
    automatic: true,
    launcher: 'hermes',
    online: true,
    usage: { settled: 0, tokens: null, input: null, output: null, covered: 0 },
  };
  Object.assign(setup, { available_mib: 512 });
  const session = {
    setup,
    phase: 'ready',
    settled: true,
    modelAvailable: true,
    snapshot: { session: 'one' },
    restart: vi.fn(async () => {}),
    connect: vi.fn(async () => {}),
  } as unknown as Conversation;
  const server = {
    install: vi.fn(),
    cloud: vi.fn(async () => ({ state: 'signin', models: [] as string[] })),
    signIn: vi.fn(),
    loaded: vi.fn(async () => [] as string[]),
    startLocal: vi.fn(),
    stopLocal: vi.fn(),
    locate: vi.fn(async () => 'ollama'),
    register: vi.fn(async () => {}),
    start: vi.fn(),
    owns: vi.fn(async () => true),
    stop: vi.fn(),
  };
  const target = document.createElement('div');
  const importer = new ModelImport(server);
  const page = mount(SetupOrganism, { target, props: { session, server, importer } });
  const click = (label: string) => {
    const btn = Array.from(target.querySelectorAll('button')).find((b) => b.textContent?.includes(label));
    expect(btn, label).toBeTruthy();
    btn?.click();
    flushSync();
  };
  try {
    flushSync();
    await tick();
    expect(target.textContent).toContain('cached');
    click('small');
    expect(target.textContent).toContain('40,960');
    click('larger');
    await tick();
    expect(target.textContent).toContain('D:/models/local.gguf');
    expect(target.querySelector('article')?.textContent).toContain('Hermes Local');
    const search = target.querySelector<HTMLInputElement>('input[type=search]');
    if (!search) throw new Error('Missing model search');
    const filter = (value: string) => {
      search.value = value;
      search.dispatchEvent(new Event('input'));
      flushSync();
    };
    filter('no model matches this');
    expect(target.querySelector('article')).toBeNull();
    filter('small');
    expect(target.querySelector('article')?.textContent).toContain('40,960');
    filter('');
    click('larger');
    await tick();
    expect(target.querySelector('article')?.textContent).toContain('512 MiB');
    expect(target.querySelector('article')?.textContent).toContain('smaller model');
    expect(server.register).not.toHaveBeenCalled();
    expect(target.textContent).toContain('Stop Ollama');
    click('Register in Ollama');
    await tick();
    await tick();
    expect(server.register).toHaveBeenCalledExactlyOnceWith('ollama', file.alias);
    expect(session.restart).not.toHaveBeenCalled();
    click('second');
    expect(session.restart).not.toHaveBeenCalled();
    click('Connect');
    click('Switch and start fresh');
    await tick();
    expect(session.restart).toHaveBeenCalledExactlyOnceWith('one', 'second', 'ollama');
  } finally {
    await unmount(page);
  }
});
