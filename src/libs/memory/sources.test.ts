// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, expect, it, vi } from 'vitest';
import MemoryOrganism from './MemoryOrganism.svelte';
import type { MemoryReport } from './report';

let instance: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (instance) unmount(instance);
  instance = undefined;
  document.body.innerHTML = '';
});
async function settle() {
  await Promise.resolve();
  await Promise.resolve();
  flushSync();
}
const report: MemoryReport = {
  historical: [],
  observations: [],
  days: [],
  preferences: [],
  notes: ['Project Birch'],
};

it('bounds large source lists, searches every page and replaces forgotten entries on refresh', async () => {
  const notes = Array.from({ length: 10000 }, (_, i) => `record ${i}`);
  const read = vi
    .fn()
    .mockResolvedValueOnce({ ...report, notes })
    .mockResolvedValue(report);
  const target = document.body;
  instance = mount(MemoryOrganism, { target, props: { profile: 'Sample', history: [], read } });
  flushSync();
  await settle();
  expect(target.querySelectorAll('#notes li').length).toBeLessThanOrEqual(50);
  target.querySelector<HTMLButtonElement>('#notes button[aria-label="Next notes"]')?.click();
  flushSync();
  expect(target.textContent).toContain('record 50');
  const search = target.querySelector('input[type=search]') as HTMLInputElement;
  search.value = '9999';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  expect(target.textContent).toContain('record 9999');
  target.querySelector<HTMLButtonElement>('button[aria-label="Refresh memory"]')?.click();
  flushSync();
  expect(target.textContent).not.toContain('record 9999');
  await settle();
  expect(target.textContent).toContain('Project Birch');
  expect(read).toHaveBeenCalledTimes(2);
});

it('clears loaded sources and filters for distinct sessions with identical profile labels', async () => {
  const keys = new SvelteMap([['current', 'a']]);
  let finish!: (data: MemoryReport) => void;
  const read = vi
    .fn()
    .mockResolvedValueOnce(report)
    .mockReturnValueOnce(
      new Promise<MemoryReport>((resolve) => {
        finish = resolve;
      }),
    );
  const target = document.body;
  instance = mount(MemoryOrganism, {
    target,
    props: {
      profile: 'Sample',
      history: [],
      read,
      get sessionKey() {
        return keys.get('current');
      },
    },
  });
  flushSync();
  await settle();
  const search = target.querySelector('input[type=search]') as HTMLInputElement;
  search.value = 'Birch';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  keys.set('current', 'b');
  flushSync();
  expect(target.textContent).not.toContain('Birch');
  expect(search.isConnected).toBe(false);
  finish({ ...report, notes: ['Other'] });
  await settle();
  expect(target.textContent).toContain('Other');
  expect(target.querySelector<HTMLInputElement>('input[type=search]')?.value).toBe('');
});

it('reports the storage gate before loading and never offers a native review dispatch', async () => {
  const target = document.body;
  const read = vi.fn().mockResolvedValue(report);
  instance = mount(MemoryOrganism, {target, props: {profile:'Sample',history:[],read}});
  flushSync();
  const status = target.querySelector('[aria-label="Scheduled review"]');
  expect(status?.textContent).toContain('Off');
  expect(status?.textContent).toContain('No enhanced store has qualified');
  await settle();
  expect(status?.isConnected).toBe(true);
  expect(status?.querySelector('button')).toBeNull();
  expect(read).toHaveBeenCalledOnce();
});
