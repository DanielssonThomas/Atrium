// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { Library } from './library.svelte';

// Isolate the persistence/approval transaction from WebView2 canvas preparation.
vi.mock('./art', () => ({
  prepare: async (text: string) => ({ ...JSON.parse(text), text }),
}));
const sample = (letter: string, material = 'fixed') => {
  const text = JSON.stringify({ id: letter.repeat(64), material });
  return { name: 'fixture.json', size: text.length, text: async () => text } as File;
};

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

it('binds a candidate to explicit approval, preserves both versions across restart and scopes rollback', async () => {
  const library = new Library('one');
  await library.import(sample('a'), '', 'fixed');
  expect(localStorage.length).toBe(0);
  library.approve('b'.repeat(64), false);
  expect(library.active).toBeUndefined();
  library.approve('a'.repeat(64), false);
  const first = library.active;
  expect(first?.id).toBe('a'.repeat(64));
  await library.import(sample('b', 'satin'), '', 'fixed');
  library.approve('b'.repeat(64), false);
  expect(library.active).toBe(first);
  library.cancel();
  expect(library.active).toBe(first);
  await library.import(sample('b', 'satin'), '', 'fixed');
  library.approve('b'.repeat(64), true);
  expect(library.active?.id).toBe('b'.repeat(64));
  const restart = new Library('one');
  await vi.waitFor(() => expect(restart.active?.id).toBe(library.active?.id));
  expect(new Library('two').shelf.ids).toEqual([]);
  await restart.switchBack(restart.shelf.previous);
  expect(restart.active?.id).toBe(first?.id);
  expect(restart.shelf.ids).toHaveLength(2);
});

it('fails closed on changed package, cancelled read and insufficient space', async () => {
  const library = new Library('one');
  await library.import(sample('a'), '', 'fixed');
  library.approve('a'.repeat(64), false);
  const first = library.active;
  const next = library.import(sample('b'), '', 'fixed');
  library.cancel();
  await next;
  expect(library.draft).toBeUndefined();
  await library.import(sample('b'), '', 'fixed');
  const set = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key: string,
    value: string,
  ) {
    if (key === 'atrium.emblems.v1.one') throw Error('Insufficient space');
    set.call(this, key, value);
  });
  library.approve('b'.repeat(64), true);
  expect(library.active).toBe(first);
  expect(localStorage.length).toBe(2);
  expect(library.error).toContain('Insufficient space');
  vi.restoreAllMocks();
  localStorage.setItem('atrium.emblems.v1.one.' + 'a'.repeat(64), await sample('b').text());
  await library.load('a'.repeat(64));
  expect(library.draft).toBeUndefined();
  expect(library.active).toBe(first);
});
