// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import LiveLimitsMolecule from './LiveLimitsMolecule.svelte';

const settings = {
  idleSeconds: 12,
  sessionSeconds: 240,
  dailyCents: 29,
  monthlyCents: 2005,
  warningPercent: 75,
};

it('blocks invalid limits and saves exact cents including a zero budget', async () => {
  const save = vi.fn(async () => settings).mockRejectedValueOnce(new Error());
  const target = document.createElement('div');
  const component = mount(LiveLimitsMolecule, {
    target,
    props: { read: async () => settings, save },
  });
  flushSync();
  await vi.waitFor(() => expect(target.querySelectorAll('input')).toHaveLength(5));
  const inputs = [...target.querySelectorAll('input')];
  const buttons = target.querySelectorAll('button');
  function edit(index: number, value: string) {
    inputs[index].value = value;
    inputs[index].dispatchEvent(new Event('input'));
    flushSync();
  }
  expect(inputs.map((input) => input.value)).toEqual(['12', '240', '0.29', '20.05', '75']);
  for (const [index, invalid] of ['0', '1.2', '-1', '1.001', '100'].entries()) {
    const original = inputs[index].value;
    edit(index, invalid);
    buttons[0].click();
    expect(save).not.toHaveBeenCalled();
    edit(index, original);
  }
  edit(3, '0');
  buttons[0].click();
  flushSync();
  expect(buttons[1].disabled).toBe(true);
  await vi.waitFor(() => expect(target.querySelector('[role=alert]')).toBeTruthy());
  buttons[0].click();
  expect(save).toHaveBeenCalledWith({ ...settings, monthlyCents: 0 });
  await vi.waitFor(() => expect(inputs[3].value).toBe('20.05'));
  buttons[1].click();
  expect(save).toHaveBeenLastCalledWith(null);
  await unmount(component);
});

it('offers explicit rehearsal without enabling cloud capture or starting on load', async () => {
  const target = document.createElement('div');
  const component = mount(LiveLimitsMolecule, {
    target,
    props: { read: async () => settings, save: vi.fn() },
  });
  flushSync();
  await vi.waitFor(() => expect(target.querySelectorAll('input')).toHaveLength(5));
  expect(target.textContent).toContain('Local rehearsal');
  expect(target.textContent).toContain('No microphone or network');
  expect(target.textContent).toContain('Live is off');
  await unmount(component);
});
