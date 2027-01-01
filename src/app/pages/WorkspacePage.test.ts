// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { runtimeFixture } from './runtime.fixture';
import { Profiles } from '../../libs/profiles';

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
  const { api, ready, createRuntime, services, connector } = runtimeFixture();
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
    button('No voice');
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
    const turn = await ready();
    openSettings('Profiles');
    choose(`${profilePanel} select`, 'atrium');
    button('Activate');
    await vi.waitFor(() => expect(api.resume).toHaveBeenCalledOnce());
    openSettings('Profiles');
    choose(`${profilePanel} select`, id);
    button('Activate');
    await vi.waitFor(() => expect(api.resume).toHaveBeenCalledTimes(2));
    expect(find('textarea[aria-label="Message"]').value).toBe('private unsent');
    expect(api.submit).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    flushSync();
    const send = find('button[aria-label="Send message"]');
    await vi.waitFor(() => expect(send.disabled).toBe(false));
    let publish!: (value: string) => void;
    let finish!: () => void;
    vi.mocked(api.submit).mockImplementationOnce(async (operation, _, text, progress) => {
      publish = (value) => progress({ operation, admission: 'a', text: value });
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      return {
        ...turn,
        outcome: 'completed',
        history: [
          { role: 'user', text },
          { role: 'assistant', text: 'final answer' },
        ],
      };
    });
    send.click();
    flushSync();
    expect(api.submit).toHaveBeenCalledOnce();
    expect(find('nav button[title="History"]').getAttribute('aria-pressed')).toBe('false');
    expect(find('.surface-layer').hidden).toBe(false);
    publish('text arriving');
    flushSync();
    expect(find('[aria-label="Reply text"]')?.textContent).toBe('text arriving');
    find('nav button[title="Settings"]').click();
    flushSync();
    publish('late text');
    finish();
    await tick();
    await tick();
    flushSync();
    expect(find('[data-page="Settings"]')).toBeTruthy();
    find('nav button[title="History"]').click();
    flushSync();
    expect(root.querySelectorAll('[role=log] article')).toHaveLength(2);
    expect(root.querySelector('[role=log]')?.textContent?.split('final answer')).toHaveLength(2);
    expect(api.submit).toHaveBeenCalledOnce();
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
