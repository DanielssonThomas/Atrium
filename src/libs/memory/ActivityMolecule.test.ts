// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import ActivityMolecule from './ActivityMolecule.svelte';

it('anchors calendar presets to the latest retained UTC date across gaps and year changes', () => {
  const target = document.createElement('div');
  const days = [
    { date: '2026-01-03', turns: 2, tokens: null },
    { date: '2025-12-27', turns: 4, tokens: 9 },
    { date: '2025-12-28', turns: 1, tokens: 0 },
  ];
  const instance = mount(ActivityMolecule, { target, props: { days } });
  flushSync();
  const range = target.querySelector<HTMLSelectElement>('select[aria-label="Date range"]');
  function select(value: string) {
    if (!range) throw new Error('Missing date range');
    range.value = value;
    range.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  }
  try {
    select('7');
    expect(target.textContent).toMatch(/1 of 2 retained days/);
    expect(target.querySelector('input')?.value).toBe('2025-12-28');
    expect(target.textContent).toMatch(/0 reported tokens/);
    select('30');
    expect(target.textContent).toMatch(/2 of 3 retained days/);
    select('all');
    expect(target.querySelector('input')?.value).toBe('2025-12-27');
    const end = target.querySelectorAll('input')[1];
    end.value = '2025-12-27';
    end.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(target.textContent).toMatch(/1 of 1 retained days/);
    expect(range?.value).toBe('custom');
    select('all');
    expect(end.value).toBe('2026-01-03');
  } finally {
    unmount(instance);
  }
});
