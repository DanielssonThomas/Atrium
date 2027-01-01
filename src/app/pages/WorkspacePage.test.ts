// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { Profiles } from '../../libs/profiles';
import type { Services, Runtime } from '../../libs/native';

it('keeps one live session across mode changes, isolates drafts and retains mute across profiles', async () => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const { default: WorkspacePage } = await import('./WorkspacePage.svelte');
  const library = new Profiles();
  const id = library.install({
    schema: 1,
    version: 1,
    name: 'Sample',
    pearl: '#ffffff',
    silver: '#777777',
    finish: 'matte',
    guidance: 'base',
    modes: [
      { id: 'one', name: 'One', guidance: 'short' },
      { id: 'two', name: 'Two', guidance: 'long' },
    ],
  });
  library.select(id);
  library.choose('one');
  const createRuntime = vi.fn<Services['createRuntime']>();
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
    reasoning: vi.fn(),
    restart: vi.fn(),
    configure: vi.fn(),
    submit: vi.fn(),
    cancel: vi.fn(),
    resolve: vi.fn(),
  };
  createRuntime.mockReturnValue(api);
  const services: Services = {
    server: {
      cloud: vi.fn(async () => ({ state: 'signin', models: [] as string[] })),
      signIn: vi.fn(),
      loaded: vi.fn(async () => [] as string[]),
      startLocal: vi.fn(),
      stopLocal: vi.fn(),
      owns: vi.fn(),
      stop: vi.fn(),
      register: vi.fn(),
      locate: vi.fn(async () => null),
      start: vi.fn(),
    },
    limits: { read: vi.fn(), save: vi.fn() },
    wake: { start: vi.fn(), stop: vi.fn(), frame: vi.fn(), reveal: vi.fn() },
    createRuntime,
    readMemory: vi.fn(async () => ({ observations: [], days: [], preferences: [], notes: [] })),
    forgetCounts: vi.fn(),
    playbackSource: { start: vi.fn() },
    speech: { prepare: vi.fn(), release: vi.fn(), transcribe: vi.fn() },
  };
  const root = document.createElement('div');
  document.body.append(root);
  const page = mount(WorkspacePage, { target: root, props: { services } });
  const find = (sel: string) => root.querySelector(sel) as HTMLInputElement;
  const choose = (sel: string, value: string) => {
    const control = find(sel);
    control.value = value;
    control.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  };
  const button = (name: string) => {
    const el = [...root.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);
    expect(el, name).toBeDefined();
    el?.click();
    flushSync();
  };
  try {
    flushSync();
    await tick();
    const draft = find('textarea[aria-label="Message"]');
    draft.value = 'private unsent';
    draft.dispatchEvent(new Event('input', { bubbles: true }));
    button('Mute');
    for (const title of ['Statistics', 'Memory', 'Connection settings', 'Settings']) {
      const opener = find(`button[title="${title}"]`);
      opener.focus();
      opener.click();
      flushSync();
      expect(find('aside')).toBeNull();
      expect(find(`section[data-page="${title.split(' ')[0]}"]`)).toBeTruthy();
      expect(draft.closest('[hidden]')).toBeTruthy();
      expect(find('[data-corner-lotus]')).toBeTruthy();
      if (title === 'Settings') expect(root.querySelectorAll('[role=tab]').length).toBeGreaterThan(3);
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      flushSync();
      expect(find('[data-page]')).toBeNull();
      expect(document.activeElement).toBe(opener);
      expect(find('textarea[aria-label="Message"]')).toBe(draft);
      expect(draft.value).toBe('private unsent');
    }
    find('button[title="Profiles"]').click();
    flushSync();
    choose('aside label:nth-of-type(2) select', 'two');
    expect(createRuntime).toHaveBeenCalledOnce();
    expect(createRuntime.mock.calls[0][1]()).toBe('long');
    expect(draft.value).toBe('private unsent');
    choose('aside select', 'atrium');
    button('Activate');
    expect(find('textarea[aria-label="Message"]').value).toBe('');
    expect(createRuntime.mock.calls[1][0]).toBe('atrium');
    expect(root.querySelector('nav')?.textContent).toContain('Unmute');
    find('button[title="Profiles"]').click();
    flushSync();
    choose('aside select', id);
    button('Activate');
    expect(find('textarea[aria-label="Message"]').value).toBe('private unsent');
    expect(api.submit).not.toHaveBeenCalled();
    expect(api.cancel).not.toHaveBeenCalled();
    expect(services.playbackSource.start).not.toHaveBeenCalled();
  } finally {
    await unmount(page);
    root.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  }
});
