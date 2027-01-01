// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import ContextMeterAtom from './ContextMeterAtom.svelte';

it('opens context through an accessible native button and distinguishes unknown from zero', () => {
  const target = document.createElement('div');
  const open = vi.fn();
  const instance = mount(ContextMeterAtom, { target, props: { tokens: null, limit: 100, open } });
  flushSync();
  const button = target.querySelector('button');
  expect(button?.getAttribute('type')).toBe('button');
  expect(button?.getAttribute('aria-label')).toMatch(/context.*unknown/i);
  expect(button?.textContent).toMatch(/unknown/i);
  button?.click();
  expect(open).toHaveBeenCalledOnce();
  unmount(instance);
});

it('shows reported occupancy and keeps overflowing totals visible', () => {
  const target = document.createElement('div');
  const instance = mount(ContextMeterAtom, { target, props: { tokens: 125, limit: 100, open: () => {} } });
  flushSync();
  expect(target.textContent).toContain('125%');
  expect(target.querySelector('button')?.title).toMatch(/125.*100/);
  unmount(instance);
});
