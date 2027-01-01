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

it('shows scoped source layers and honest retained activity', async () => {
  const target = await render(
    vi.fn(async () => report),
    [{ role: 'user', text: 'Hello' }],
  );
  expect(target.textContent).toContain('Sample');
  expect(target.textContent).toContain('Likes tea');
  expect(target.textContent).toContain('Project Birch');
  expect(target.textContent).toContain('Hello');
  expect(target.textContent).toContain('5');
  expect(target.textContent).toMatch(/gap|missing|coverage/i);
  expect(target.textContent).toMatch(/unknown/i);
  expect(target.querySelector('input[type="date"]')).toBeTruthy();
});

it('filters source entries without inventing relationships', async () => {
  const target = await render(async () => report, [{ role: 'user', text: 'Hello' }]);
  const search = target.querySelector('input[type="search"]') as HTMLInputElement;
  change(search, 'birch');
  expect(target.textContent).toContain('Project Birch');
  expect(target.textContent).not.toContain('Likes tea');
  expect(target.textContent).not.toContain('Hello');
});

it('keeps older observations out of the selected memory store', async () => {
  const target = await render(async () => ({
    ...report,
    historical: [{ date: '2025-01-03', preferences: 8, notes: 23 }],
  }));
  expect(target.querySelector('details')?.textContent).toContain('2025-01-03');
  expect(target.querySelector('details')?.textContent).toContain('Notes 23');
  expect(target.querySelector('[aria-label="Memory growth"]')?.textContent).not.toContain('2025-01-03');
});

it('compares selected UTC dates by summing retained turns', async () => {
  const target = await render(async () => report);
  const dates = target.querySelectorAll('input[type="date"]');
  change(dates[0] as HTMLInputElement, '2026-01-03');
  expect(target.textContent).toMatch(/3\s+turns/i);
});

it('distinguishes unavailable sources and a failed report', async () => {
  const target = await render(async () => {
    throw new Error('offline');
  }, undefined);
  expect(target.textContent).toMatch(/unavailable/i);
  expect(target.textContent).not.toContain('Likes tea');
});

it('discards a late response after the profile changes', async () => {
  let finish!: (value: MemoryReport) => void;
  const pending = new Promise<MemoryReport>((resolve) => {
    finish = resolve;
  });
  const state = new SvelteMap<string, string>([['profile', 'Sample']]);
  const target = document.createElement('div');
  document.body.append(target);
  const read = vi
    .fn()
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce({
      historical: [],
      observations: [],
      days: [],
      preferences: ['New profile'],
      notes: [],
    });
  instance = mount(MemoryOrganism, {
    target,
    props: {
      get profile() {
        return state.get('profile') ?? '';
      },
      history: [],
      read,
    },
  });
  flushSync();
  state.set('profile', 'Other');
  flushSync();
  await settle();
  finish(report);
  await settle();
  expect(target.textContent).toContain('New profile');
  expect(target.textContent).not.toContain('Likes tea');
});

it('distinguishes empty source layers from search results', async () => {
  const target = await render(
    async () => ({ historical: [], observations: [], days: [], preferences: [], notes: [] }),
    [],
  );
  expect(target.textContent).toContain('No conversation entries yet.');
  expect(target.textContent).toContain('No durable preferences yet.');
  expect(target.textContent).toContain('No memory notes yet.');
  const search = target.querySelector('input[type="search"]') as HTMLInputElement;
  change(search, 'missing');
  expect(target.textContent).toContain('No matching conversation entries.');
  expect(target.textContent).toContain('No matching preferences.');
});

it('ignores a delayed count deletion after switching profiles in either direction', async () => {
  const state = new SvelteMap([['profile', 'First']]);
  const target = document.createElement('div');
  document.body.append(target);
  let finish!: () => void;
  const forget = () => new Promise<void>((resolve) => (finish = resolve));
  const click = (label: string) => {
    const button = [...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
    expect(button).toBeDefined();
    button?.click();
    flushSync();
  };
  instance = mount(MemoryOrganism, {
    target,
    props: {
      get profile() {
        return state.get('profile')!;
      },
      history: [],
      read: async () => ({
        ...report,
        preferences: [state.get('profile')! + ' private marker'],
        observations: [
          { date: state.get('profile') === 'First' ? '2026-02-11' : '2026-03-22', preferences: 1, notes: 1 },
        ],
      }),
      forget,
    },
  });
  flushSync();
  await Promise.resolve();
  flushSync();
  for (const [next, date] of [
    ['Second', '2026-03-22'],
    ['First', '2026-02-11'],
  ] as const) {
    const previous = state.get('profile')!;
    click('Clear observed counts…');
    click('Clear counts');
    state.set('profile', next);
    flushSync();
    await Promise.resolve();
    flushSync();
    expect(target.textContent).not.toContain(previous + ' private marker');
    expect(target.textContent).toContain(next + ' private marker');
    expect(target.textContent).toContain(date);
    finish();
    await settle();
    expect(target.textContent).toContain(date);
  }
});
