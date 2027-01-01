// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import ActivityMolecule from './ActivityMolecule.svelte';
import { activityCsv } from './activity';

let instance: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (instance) unmount(instance);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});
const days = [
  { date: '2026-01-01', turns: 2, tokens: 10 },
  { date: '2026-01-03', turns: 3, tokens: null },
];
it('filters the shared chart, switches metric and exposes unknown coverage', () => {
  const target = document.createElement('div');
  document.body.append(target);
  instance = mount(ActivityMolecule, { target, props: { days } });
  flushSync();
  expect(target.textContent).toMatch(/1 of 2.*days/i);
  const select = target.querySelector('select') as HTMLSelectElement;
  select.value = 'tokens';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  expect(target.textContent).toMatch(/10.*reported tokens/i);
  expect(target.textContent).toMatch(/unknown/i);
  const start = target.querySelector('input[type=date]') as HTMLInputElement;
  start.value = '2026-01-03';
  start.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  expect(target.textContent).toMatch(/0 of 1.*days/i);
  expect(target.textContent).not.toContain('2026-01-01');
});
it('serializes only safe numeric aggregate days, preserving unknown tokens', () => {
  expect(activityCsv(days)).toBe(
    'date,settled_turns,reported_tokens\r\n2026-01-01,2,10\r\n2026-01-03,3,\r\n',
  );
  expect(activityCsv([{ date: '=evil', turns: 2, tokens: null }])).toBe(
    'date,settled_turns,reported_tokens\r\n',
  );
  expect(activityCsv([{ date: '2026-01-01', turns: Number.NaN, tokens: null }])).toBe(
    'date,settled_turns,reported_tokens\r\n',
  );
});

it('downloads only the selected aggregate days on explicit action', async () => {
  const target = document.createElement('div');
  document.body.append(target);
  instance = mount(ActivityMolecule, { target, props: { days } });
  flushSync();
  const start = target.querySelector('input[type=date]') as HTMLInputElement;
  start.value = '2026-01-03';
  start.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  const create = vi.fn((_blob: Blob) => 'blob:activity');
  const revoke = vi.fn();
  vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  (target.querySelector('button') as HTMLButtonElement).click();
  expect(create).toHaveBeenCalledOnce();
  const blob = create.mock.calls[0][0] as Blob;
  const contents = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
  expect(contents).toBe('date,settled_turns,reported_tokens\r\n2026-01-03,3,\r\n');
  expect(click).toHaveBeenCalledOnce();
  expect(revoke).toHaveBeenCalledWith('blob:activity');
  vi.unstubAllGlobals();
});
