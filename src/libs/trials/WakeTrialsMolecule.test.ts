// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import WakeTrialsMolecule from './WakeTrialsMolecule.svelte';
import { trialProps } from './testProps.svelte';

it('reports ambient false wakes by exposure without mixing scripted trials, interruptions or inputs', async () => {
  vi.useFakeTimers();
  const target = document.createElement('div');
  const props = trialProps();
  const ui = mount(WakeTrialsMolecule, { target, props });
  const action = (label: string) => {
    const b = [...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
    if (!b) throw Error(label);
    b.click();
    flushSync();
  };
  const select = (value: string) => {
    const box = target.querySelector('select');
    if (!box) throw Error('Missing trial type');
    box.value = value;
    box.dispatchEvent(new Event('change'));
    flushSync();
  };
  try {
    flushSync();
    select('negative');
    action('Start trial');
    props.hits += 3;
    action('Finish trial');
    select('ambient');
    expect(target.querySelector('select')?.value).toBe('ambient');
    action('Start trial');
    vi.advanceTimersByTime(1800000);
    props.hits += 1;
    action('Finish trial');
    expect(target.textContent).toContain('2.00 false wakes/hour');
    action('Start trial');
    vi.advanceTimersByTime(1800000);
    action('Finish trial');
    expect(target.textContent).toContain('1.00 false wakes/hour');
    action('Start trial');
    vi.advanceTimersByTime(3600000);
    props.active = false;
    flushSync();
    expect(target.textContent).toContain('1.00 false wakes/hour');
    props.configuration = 'next input';
    flushSync();
    expect(target.textContent).not.toContain('1.00 false wakes/hour');
  } finally {
    await unmount(ui);
    vi.useRealTimers();
  }
});

it('scores intended and negative trials by detector hit deltas and resets counts', async () => {
  const target = document.createElement('div');
  const props = trialProps();
  const ui = mount(WakeTrialsMolecule, { target, props });
  const click = (name: string) => {
    const button = [...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === name);
    expect(button).toBeDefined();
    button?.click();
    flushSync();
  };
  try {
    flushSync();
    expect(target.querySelector('details')?.open).toBe(false);
    click('Start trial');
    props.hits = 11;
    flushSync();
    click('Finish trial');
    expect(target.textContent?.replace(/\s+/g, ' ')).toContain('1 detected of 1 intended');
    const select = target.querySelector('select');
    if (!select) throw new Error('Trial type selector missing');
    select.value = 'negative';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    click('Start trial');
    props.hits += 2;
    flushSync();
    click('Finish trial');
    expect(target.textContent?.replace(/\s+/g, ' ')).toContain('1 detected of 1 negative; 2 detector hits');
    click('Reset trials');
    expect(target.textContent?.replace(/\s+/g, ' ')).not.toContain('1 detected of 1 intended');
  } finally {
    await unmount(ui);
  }
});

it('does not start a trial while detection is inactive', async () => {
  const target = document.createElement('div');
  const ui = mount(WakeTrialsMolecule, { target, props: { configuration: 'one', hits: 0, active: false } });
  try {
    flushSync();
    const start = [...target.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === 'Start trial',
    );
    expect(start?.disabled).toBe(true);
    expect(target.textContent?.replace(/\s+/g, ' ')).toContain('detector is inactive');
  } finally {
    await unmount(ui);
  }
});

it('clears results and cancels an in-flight trial when configuration or detector changes', async () => {
  const target = document.createElement('div');
  const props = trialProps();
  const ui = mount(WakeTrialsMolecule, { target, props });
  const click = (name: string) => {
    [...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === name)?.click();
    flushSync();
  };
  try {
    flushSync();
    click('Start trial');
    props.hits++;
    flushSync();
    click('Finish trial');
    expect(target.textContent?.replace(/\s+/g, ' ')).toContain('1 detected of 1 intended');
    click('Start trial');
    props.configuration = 'two';
    flushSync();
    expect(target.textContent?.replace(/\s+/g, ' ')).not.toContain('1 detected of 1 intended');
    expect(target.textContent?.replace(/\s+/g, ' ')).not.toContain('Trial in progress');
    click('Start trial');
    props.active = false;
    flushSync();
    expect(target.textContent?.replace(/\s+/g, ' ')).toContain('Trial cancelled');
    expect(target.textContent?.replace(/\s+/g, ' ')).not.toContain('Trial in progress');
  } finally {
    await unmount(ui);
  }
});
