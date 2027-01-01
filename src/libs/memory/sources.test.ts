// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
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
async function render(
  read: () => Promise<MemoryReport>,
  history: { role: string; text: string }[] | undefined = [],
) {
  const target = document.createElement('div');
  document.body.append(target);
  instance = mount(MemoryOrganism, { target, props: { profile: 'Sample', history, read } });
  flushSync();
  await settle();
  return target;
}
function change(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}
const report = {
  historical: [],
  observations: [],
  days: [
    { date: '2026-01-01', turns: 2, tokens: 10 },
    { date: '2026-01-03', turns: 3, tokens: null },
  ],
  preferences: ['Likes tea'],
  notes: ['Project Birch'],
};

it('bounds large source lists, searches every page and replaces forgotten entries on refresh', async () => {
  const notes = Array.from({ length: 10000 }, (_, i) => `record ${i}`);
  const read = vi
    .fn()
    .mockResolvedValueOnce({ ...report, notes })
    .mockResolvedValue(report);
  const target = await render(read);
  expect(target.querySelectorAll('#notes li').length).toBeLessThanOrEqual(50);
  target.querySelector<HTMLButtonElement>('#notes button[aria-label="Next notes"]')?.click();
  flushSync();
  expect(target.textContent).toContain('record 50');
  change(target.querySelector<HTMLInputElement>('input[type=search]') as HTMLInputElement, '9999');
  expect(target.textContent).toContain('record 9999');
  target.querySelector<HTMLButtonElement>('button[aria-label="Refresh memory"]')?.click();
  flushSync();
  expect(target.textContent).not.toContain('record 9999');
  await settle();
  expect(target.textContent).toContain('Project Birch');
  expect(read).toHaveBeenCalledTimes(2);
});
