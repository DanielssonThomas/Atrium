// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import type { Conversation } from '../runtime';
import StatisticsOrganism from './StatisticsOrganism.svelte';

let instance: ReturnType<typeof mount>;
const target = document.createElement('div');
afterEach(() => {
  unmount(instance);
  target.replaceChildren();
});

async function open(settled?: number) {
  const session = {
    snapshot:
      settled === undefined
        ? undefined
        : {
            context: {
              observed: null,
              last_input: null,
              last_output: null,
              tokens: 80,
              limit: 150,
              source: 'Hermes',
            },
            usage: {
              attribution: { receipts: 3, covered: 2, worker: 15, voice: null },
              settled,
              covered: 1,
              tokens: 126,
              input: 90,
              output: 36,
            },
          },
    activity: vi
      .fn()
      .mockResolvedValue({ days: [{ date: '2026-02-01', turns: 2, tokens: null }], routes: [] }),
    clearUsage: vi.fn(),
  };
  instance = mount(StatisticsOrganism, {
    target,
    props: { session: session as unknown as Conversation, profile: 'Work' },
  });
  flushSync();
  await tick();
  return session;
}

it('separates reported usage from the active context and retained days', async () => {
  await open(2);
  expect(target.textContent).toContain('Work');
  expect(target.textContent).toContain('126');
  expect(target.textContent).toMatch(/Project workers.*15.*Voice.*Unknown/s);
  expect(target.textContent).toMatch(/2 of 3 additional receipts/);
  expect(target.textContent).toMatch(/1 of 2 turns/);
  expect(target.textContent).toMatch(/80.*150/s);
  expect(target.textContent).toMatch(/70.*remaining/i);
  expect(target.textContent).toContain('2026-02-01');
});

it('distinguishes a first turn from unavailable storage', async () => {
  const session = await open(0);
  expect(target.textContent).toMatch(/Complete a turn with Hermes/);
  expect(target.textContent).toContain('Work');
  expect(target.textContent).toContain('Current context');
  expect(session.activity).not.toHaveBeenCalled();
  expect(target.querySelector('button')).toBeNull();
});

it('shows unavailable usage without inventing counts', async () => {
  await open();
  expect(target.textContent).toMatch(/usage data is unavailable/i);
  expect(target.querySelector('button')).toBeNull();
});

it('allows cancellation and requires explicit confirmation before clearing', async () => {
  const session = await open(2);
  const click = (name: string) => {
    Array.from(target.querySelectorAll('button'))
      .find((b) => b.textContent?.includes(name))
      ?.click();
    flushSync();
  };
  click('Clear usage');
  click('Keep totals');
  expect(session.clearUsage).not.toHaveBeenCalled();
  click('Clear usage');
  click('Remove totals');
  await tick();
  flushSync();
  expect(session.clearUsage).toHaveBeenCalledOnce();
  expect(target.textContent).toContain('Local usage cleared.');
});

it('compares dated usage, resource, cost and allowance numbers from one read', async () => {
  const target = document.createElement('div');
  const session = {
    snapshot: { usage: { settled: 1, covered: 1, input: 3, output: 4, tokens: 7 } },
    activity: vi.fn().mockResolvedValue({
      days: [],
      routes: [
        {
          model: 'example',
          provider: 'hermes',
          outcome: 'completed',
          date: '2026-03-08',
          turns: 1,
          covered: 1,
          input: 3,
          output: 4,
          signals: {
            estimate: { value: 300, covered: 1 },
            settled: { value: 125, covered: 1 },
            cpu: { value: 123, covered: 1 },
            allowance: { value: 0, covered: 1 },
          },
        },
      ],
    }),
    clearUsage: vi.fn().mockResolvedValue(undefined),
    send: vi.fn(),
  };
  instance = mount(StatisticsOrganism, { target, props: { session: session as unknown as Conversation } });
  flushSync();
  await tick();
  const control = target.querySelector<HTMLSelectElement>('select[aria-label="Chart metric"]');
  if (!control) throw Error('Missing chart metric');
  for (const [metric, value] of [
    ['tokens', '7 tokens'],
    ['estimate', '300 µUSD'],
    ['settled', '125 µUSD'],
    ['cpu', '123 ms'],
    ['allowance', '0 tokens'],
    ['gpu', 'Unknown'],
  ]) {
    control.value = metric;
    control.dispatchEvent(new Event('change'));
    flushSync();
    expect(target.querySelector('[data-statistics]')?.textContent).toContain(value);
  }
  expect(session.activity).toHaveBeenCalledOnce();
  expect(session.send).not.toHaveBeenCalled();
});
