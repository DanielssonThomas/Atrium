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
    reopen: vi.fn(),
    conversations: vi.fn(),
    reasoning: vi.fn(),
    restart: vi.fn(),
    configure: vi.fn(),
    submit: vi.fn(),
    cancel: vi.fn(),
    resolve: vi.fn(),
  };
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
      owns: vi.fn(),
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
    const connection = find('nav button[title="Connection settings"]');
    expect(
      connection.querySelectorAll('svg'),
      'Connection opens a page without a dropdown icon',
    ).toHaveLength(0);
    expect(root.querySelector('nav [data-corner-lotus]')).toBeNull();
    for (const name of ['Voice', 'Profiles', 'Appearance', 'Context']) {
      expect(find(`nav button[title="${name}"]`)).toBeNull();
    }
    expect(root.querySelector('nav')?.textContent).not.toContain('Mute');
    const openSettings = (name: string) => {
      find('nav button[title="Settings"]').click();
      flushSync();
      button(name);
    };
    openSettings('Connectors');
    expect(connector).not.toHaveBeenCalled();
    button('Inspect this profile');
    await vi.waitFor(() => expect(root.textContent).toContain('Access unavailable'));
    expect(connector).toHaveBeenCalledWith(id, { action: 'inspect' });
    button('Voice & wake');
    button('Mute');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();
    for (const title of ['Statistics', 'Memory', 'Connection settings', 'Settings']) {
      const opener = find(`button[title="${title}"]`);
      opener.focus();
      opener.click();
      flushSync();
      expect(find('aside')).toBeNull();
      expect(find(`section[data-page="${title.split(' ')[0]}"]`)).toBeTruthy();
      expect(draft.closest('[hidden]')).toBeTruthy();
      expect(find('[data-corner-lotus]')).toBeTruthy();
      expect(find('nav button[title="Connection settings"]')).toBe(connection);
      expect(connection.nextElementSibling).toBe(find('[data-corner-lotus]'));
      if (title === 'Settings') expect(root.querySelectorAll('[role=tab]').length).toBeGreaterThan(3);
      if (title === 'Memory') button('Back');
      else window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      flushSync();
      expect(find('[data-page]')).toBeNull();
      expect(document.activeElement).toBe(opener);
      expect(find('textarea[aria-label="Message"]')).toBe(draft);
      expect(draft.value).toBe('private unsent');
    }
    find('nav button[title="History"]').click();
    flushSync();
    expect(connection.nextElementSibling).toBe(find('[data-corner-lotus]'));
    expect(find('[data-corner-lotus] button[aria-label="Dictate a message"]')).toBeTruthy();
    openSettings('Profiles');
    const profilePanel = '[role="tabpanel"]:not([hidden])';
    choose(`${profilePanel} label:nth-of-type(2) select`, 'two');
    expect(createRuntime).toHaveBeenCalledOnce();
    expect(createRuntime.mock.calls[0][1]()).toBe('long');
    expect(draft.value).toBe('private unsent');
    choose(`${profilePanel} select`, 'atrium');
    button('Activate');
    expect(find('textarea[aria-label="Message"]').value).toBe('');
    expect(createRuntime.mock.calls[1][0]).toBe('atrium');
    expect(root.querySelector('nav')?.textContent).toContain('Unmute');
    openSettings('Connectors');
    expect(root.textContent).not.toContain('Access unavailable');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();
    openSettings('Profiles');
    choose(`${profilePanel} select`, id);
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
