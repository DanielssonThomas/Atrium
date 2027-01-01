// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import ReasoningMolecule from './ReasoningMolecule.svelte';

const policy = { levels: ['low', 'medium', 'high'], current: 'low' };
const read = vi.fn(async () => policy);
const apply = vi.fn(async (_effort: string) => policy);
let app: ReturnType<typeof mount>;

function required<K extends 'select' | 'button'>(target: HTMLElement, tag: K) {
  const element = target.querySelector(tag);
  if (!element) throw new Error(`Missing ${tag}`);
  return element;
}

function render(disabled = false) {
  const target = document.createElement('div');
  app = mount(ReasoningMolecule, { target, props: { read, apply, disabled } });
  flushSync();
  return target;
}

afterEach(async () => {
  vi.clearAllMocks();
  if (app) await unmount(app);
});

it('requires a changed supported effort and shows the returned effective value', async () => {
  apply.mockResolvedValueOnce({ ...policy, current: 'medium' });
  const target = render();
  await vi.waitFor(() => expect(target.querySelector('select')?.value).toBe('low'));
  const select = required(target, 'select');
  const button = required(target, 'button');
  expect(button.disabled).toBe(true);
  select.value = 'high';
  select.dispatchEvent(new Event('change'));
  flushSync();
  expect(apply).toHaveBeenCalledTimes(0);
  button.click();
  button.click();
  expect(apply).toHaveBeenCalledExactlyOnceWith('high');
  await vi.waitFor(() => expect(select.value).toBe('medium'));
  expect(target.textContent).toContain('medium');
  expect(button.disabled).toBe(true);
});

it('locks changes when disabled', async () => {
  const target = render(true);
  await vi.waitFor(() => expect(target.querySelector('select')?.disabled).toBe(true));
  expect(target.querySelector('button')?.disabled).toBe(true);
});

it('retries a failed read and explains missing levels', async () => {
  read.mockRejectedValueOnce('Offline').mockResolvedValueOnce({ levels: [], current: 'low' });
  const target = render();
  await vi.waitFor(() => expect(target.textContent).toContain('Offline'));
  target.querySelector('button')?.click();
  await vi.waitFor(() => expect(target.textContent).toContain('No verified'));
  expect(target.querySelector('select')).toBeNull();
  expect(apply).toHaveBeenCalledTimes(0);
});

it('refreshes after a failed apply before permitting another change', async () => {
  apply.mockRejectedValueOnce('Rejected');
  const target = render();
  await vi.waitFor(() => expect(target.querySelector('select')).toBeTruthy());
  const select = required(target, 'select');
  select.value = 'medium';
  select.dispatchEvent(new Event('change'));
  flushSync();
  target.querySelector('button')?.click();
  await vi.waitFor(() => expect(target.textContent).toContain('Rejected'));
  target.querySelector('button')?.click();
  await vi.waitFor(() => expect(target.querySelector('select')?.value).toBe('low'));
  expect(read).toHaveBeenCalledTimes(2);
  expect(apply).toHaveBeenCalledOnce();
});
