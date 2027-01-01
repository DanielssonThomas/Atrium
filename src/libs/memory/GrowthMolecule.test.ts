// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it } from 'vitest';
import { observedCsv } from './growth';
import GrowthMolecule from './GrowthMolecule.svelte';

let instance: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (instance) unmount(instance);
  instance = undefined;
  document.body.innerHTML = '';
});
function render(
  observations: { date: string; preferences: number | null; notes: number | null }[],
  messages: number | null,
) {
  const target = document.createElement('div');
  document.body.append(target);
  instance = mount(GrowthMolecule, { target, props: { observations, messages } });
  flushSync();
  return target;
}
function choose(select: HTMLSelectElement, value: string) {
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

it('shows only observed dates, first observation and last point per date', () => {
  const target = render(
    [
      { date: '2026-01-03', preferences: 4, notes: null },
      { date: '2026-01-01', preferences: 1, notes: 0 },
      { date: '2026-01-03', preferences: 3, notes: 2 },
    ],
    7,
  );
  expect(target.textContent).toMatch(/first observation.*2026-01-01/i);
  expect(target.textContent).toContain('2026-01-03');
  expect(target.textContent).not.toContain('2026-01-02');
  expect(target.textContent).toMatch(/3 preferences/i);
  expect(target.textContent).toMatch(/2 notes/i);
  expect(target.textContent).toMatch(/7 messages.*current/i);
  expect(target.querySelectorAll('select')).toHaveLength(2);
});

it('compares selected dates and distinguishes decreases, zero and unknown', () => {
  const target = render(
    [
      { date: '2026-01-01', preferences: 4, notes: 0 },
      { date: '2026-01-02', preferences: 2, notes: null },
      { date: '2026-01-03', preferences: 5, notes: 2 },
    ],
    null,
  );
  const selects = target.querySelectorAll('select');
  choose(selects[1], '2026-01-02');
  expect(target.textContent).toMatch(/preferences.*decrease.*2/i);
  expect(target.textContent).toMatch(/notes.*unknown/i);
  expect(target.textContent).toMatch(/0 notes/i);
  expect(target.textContent).toMatch(/messages.*unknown/i);
  choose(selects[0], '2026-01-03');
  expect(target.textContent).toMatch(/choose.*from.*on or before/i);
});

it('explains empty observations without fabricating a baseline', () => {
  const target = render([], 0);
  expect(target.textContent).toMatch(/no observations/i);
  expect(target.textContent).toMatch(/0 messages.*current/i);
  expect(target.querySelector('select')).toBeNull();
});

it('reports missing days between selected observations without creating a change history', () => {
  const target = render(
    [
      { date: '2026-01-01', preferences: 1, notes: 2 },
      { date: '2026-01-04', preferences: 1, notes: 1 },
    ],
    0,
  );
  expect(target.textContent).toContain('2 unobserved days');
  expect(target.querySelector('button[aria-label="Export observed counts"]')).toBeTruthy();
  choose(target.querySelectorAll('select')[0], '2026-01-04');
  expect(target.textContent).not.toContain('2 unobserved days');
});

it('exports only anonymous day totals and preserves unknown values', () => {
  const row = { date: '2026-03-05', preferences: 0, notes: null, text: 'forgotten' };
  expect(observedCsv([row, { ...row, date: '=invalid' }])).toBe(
    'date_utc,preferences,notes\r\n2026-03-05,0,unknown',
  );
});
