// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { Pages } from './pages.svelte';
import Browser from './BrowserAtom.svelte';
import type { Placed } from './layout';

it('opens only after approval with actual page bounds and revokes reuse of the same card ID', async () => {
  const target = document.createElement('div');
  const stage = document.createElement('article');
  target.append(stage);
  stage.dataset.surface = 'a';
  document.body.append(target);
  const bounds = { x: 24, y: 180, width: 320, height: 144 };
  const box = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(24, 180, 320, 144));
  let card: Placed = {
    id: 'a',
    contentVersion: 1,
    minimized: false,
    bounds,
    box: bounds,
    content: { kind: 'browser', source: 'https://example.org', title: 'a', body: 'source' },
  };
  const pages = new Pages(() => ({ stage: target, cards: [card], hidden: false }));
  const layout = vi.fn().mockResolvedValue([]);
  pages.layout = layout;
  const app = mount(Browser, { target: stage, props: { card, pages } });
  try {
    flushSync();
    expect(layout).not.toHaveBeenCalled();
    const approve = stage.querySelector('button');
    if (!approve) throw Error('Missing approval');
    approve.click();
    await tick();
    await tick();
    expect(layout.mock.calls[0][0][0].bounds).toEqual(bounds);
    card = { ...card, content: { ...card.content } };
    await pages.sync();
    expect(layout).toHaveBeenLastCalledWith([]);
    expect(pages.get('a')).toBeUndefined();
  } finally {
    await unmount(app);
    target.remove();
    box.mockRestore();
  }
});

it('waits for native focus without issuing the command twice', async () => {
  const stage = document.createElement('main');
  const article = document.createElement('article');
  article.dataset.surface = 'a';
  const slot = document.createElement('div');
  slot.dataset.page = '';
  article.append(slot);
  stage.append(article);
  const box = { x: 22, y: 220, width: 225, height: 119 };
  slot.getBoundingClientRect = () => new DOMRect(box.x, box.y, box.width, box.height);
  const card: Placed = {
    id: 'a',
    contentVersion: 1,
    minimized: false,
    bounds: box,
    box,
    content: { kind: 'browser', source: 'atrium:sample', body: 'Sample', title: 'Demo' },
  };
  const pages = new Pages(() => ({ stage, cards: [card], hidden: false }));
  const focused: boolean[] = [];
  pages.layout = async (requests) => {
    const [r] = requests;
    focused.push(r.focus);
    return [
      { instance: r.instance, bounds: r.bounds, status: 'ready', denied: false, focused: focused.length > 1 },
    ];
  };
  pages.open(card);
  await vi.waitFor(() => expect(pages.get('a')?.receipt?.focused).toBe(true), { timeout: 400 });
  expect(focused).toEqual([true, false]);
});
