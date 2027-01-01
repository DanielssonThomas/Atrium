// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import Surfaces from './SurfacesOrganism.svelte';
import type { View } from './broker';
import { loadView, saveView } from './recovery';

it('measures displaced, obscured, focused, replaced and closed surfaces and reports actual manual changes', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const target = document.createElement('main');
  document.body.append(target);
  const old = HTMLElement.prototype.checkVisibility;
  HTMLElement.prototype.checkVisibility = () => true;
  const viewport = new DOMRect(24, 126, 960, 420);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (!this.dataset.surface) return viewport;
    const px = (s: string) => parseFloat(s);
    return new DOMRect(px(this.style.left), px(this.style.top), px(this.style.width), px(this.style.height));
  });
  const scope = { version: 1, profile: 'atrium' };
  let send!: (name: string, args: unknown) => object;
  const app = mount(Surfaces, {
    target,
    props: {
      profile: scope.profile,
      hidden: false,
      context: 'first',
      client: {
        connect: async (_, __, dispatch) => {
          send = dispatch;
          return () => {};
        },
      },
    },
  });
  try {
    flushSync();
    await tick();
    const snapshot = () => send('workspace.snapshot', scope) as View & { epoch: string; revision: number };
    expect(snapshot()).toEqual({ status: 'denied' });
    target.querySelector('button')?.click();
    flushSync();
    let index = 0;
    const batch = (...mutations: unknown[]) => {
      const { epoch, revision } = snapshot();
      return send('workspace.apply', {
        ...scope,
        epoch,
        revision,
        operation: `op${++index}`,
        mutations,
      }) as View;
    };
    const note = { title: 'Note', body: '<script>untrusted</script>', source: 'test', kind: 'note' };
    const open = (id: string) => ({
      id,
      action: 'open',
      content: note,
      bounds: { x: 50, y: 150, width: 350, height: 190 },
    });
    expect(batch(open('a'), open('b'), { id: 'b', action: 'focus' })).toMatchObject({
      status: 'applied',
      browserMode: 'anchored',
      focus: 'b',
      surfaces: [
        { visibility: 'obscured', id: 'a' },
        { visibility: 'visible', id: 'b' },
      ],
    });
    expect(target.querySelector('script')).toBeNull();
    expect(target.textContent).toContain('<script>untrusted');
    const changed = { x: 460, y: 210, width: 275, height: 250 };
    batch(
      { id: 'b', action: 'place', bounds: changed },
      { id: 'a', action: 'replace', content: { ...note, body: 'Replaced' } },
    );
    expect(snapshot().surfaces[1].bounds).toEqual(changed);
    expect(target.textContent).toContain('Replaced');
    expect(snapshot().surfaces[0]).toMatchObject({ contentVersion: 2 });
    const title = target.querySelector<HTMLButtonElement>('[data-surface=b] button');
    if (!title) throw Error('Missing card title');
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(snapshot().surfaces[1].bounds?.x).toBe(476);
    batch({ ...open('web'), content: { ...note, kind: 'browser' } });
    expect(batch({ id: 'web', action: 'overlap' })).toMatchObject({
      status: 'anchored',
      alternatives: ['focus', 'restore', 'minimize'],
    });
    const before = snapshot();
    const expanded = batch({ id: 'web', action: 'focus' });
    expect(expanded.surfaces).toHaveLength(3);
    expect(expanded).toMatchObject({
      displaced: [
        { id: 'a', bounds: expanded.surfaces[0].bounds },
        { id: 'b', bounds: expanded.surfaces[1].bounds },
      ],
    });
    const anchor = expanded.surfaces[2];
    expect(anchor.ready).toBe(false);
    for (const i of [0, 1]) {
      const now = expanded.surfaces[i].bounds,
        previous = before.surfaces[i].bounds;
      if (!now || !previous || !anchor.bounds) throw Error('Missing actual bounds');
      expect(now.x).toBeGreaterThan(previous.x);
      expect(now.x).toBeGreaterThan(anchor.bounds.x + anchor.bounds.width);
    }
    batch({ id: 'web', action: 'close' }, { id: 'a', action: 'close' }, { id: 'b', action: 'minimize' });
    expect(snapshot().surfaces).toEqual([
      expect.objectContaining({ id: 'b', visibility: 'minimized', bounds: null }),
    ]);
    target.querySelector<HTMLButtonElement>('aside button')?.click();
    expect(snapshot()).toEqual({ status: 'denied' });
  } finally {
    await unmount(app);
    target.remove();
    sessionStorage.clear();
    HTMLElement.prototype.checkVisibility = old;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

it('restores inert content only within the original window profile and rejects tampering', () => {
  const card = {
    id: 'a',
    minimized: false,
    contentVersion: 1,
    content: { kind: 'note' as const, title: 'Local', body: 'Text', source: 'fixture' },
    bounds: { x: 20, y: 60, width: 280, height: 160 },
  };
  try {
    saveView('a', { cards: [card] });
    expect(loadView('a')?.cards).toEqual([card]);
    expect(loadView('b')).toBeUndefined();
    const key = sessionStorage.key(0);
    if (!key) throw Error('No view saved');
    sessionStorage.setItem(key, JSON.stringify({ profile: 'a', cards: [{ ...card, command: 'untrusted' }] }));
    expect(loadView('a')).toBeUndefined();
  } finally {
    sessionStorage.clear();
  }
});
