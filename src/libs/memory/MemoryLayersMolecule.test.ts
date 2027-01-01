// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, expect, it, vi } from 'vitest';
import type { Provider } from '../native';
import MemoryOrganism from './MemoryOrganism.svelte';

let instance: ReturnType<typeof mount>;
afterEach(() => {
  unmount(instance);
  document.body.replaceChildren();
});

async function render(provider?: Provider, available = true, save = vi.fn(async (_enabled: boolean) => {})) {
  instance = mount(MemoryOrganism, {
    target: document.body,
    props: {
      provider,
      saveSharing: save,
      profile: 'Sample',
      history: available ? [{ role: 'user', text: 'Tea' }] : undefined,
      read: async () => ({
        share_preferences: false,
        days: [],
        historical: [],
        observations: [],
        preferences: available ? ['Tea', 'Coffee'] : null,
        notes: [],
      }),
    },
  });
  flushSync();
  await Promise.resolve();
  flushSync();
  return [...document.querySelectorAll<HTMLButtonElement>('button[aria-controls]')];
}

it('opens each layer from its unfiltered count and clears a conflicting search', async () => {
  const layers = await render('chatgpt');
  expect(document.querySelector('[data-share-preferences]')).toBeNull();
  expect(document.body.textContent).toContain('ChatGPT profile');
  expect(layers).toHaveLength(3);
  const search = document.querySelector<HTMLInputElement>('input[type=search]');
  if (!search) throw new Error('Missing source search');
  const labels = [/Conversation.*1 message/i, /USER.md.*2 entries/i, /MEMORY.md.*0 entries/i];
  for (const [index, layer] of layers.entries()) {
    search.value = 'missing';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(layer.textContent).toMatch(labels[index]);
    layer.click();
    await vi.waitFor(() => expect(document.activeElement?.id).toBe(layer.getAttribute('aria-controls')));
    expect(search.value).toBe('');
    expect(document.activeElement?.textContent).toContain(['Tea', 'Coffee', 'No memory notes yet.'][index]);
  }
});

it('keeps unavailable counts distinct from zero', async () => {
  const layers = await render(undefined, false);
  expect(document.body.textContent).toContain('Destination unknown');
  expect(layers.map((button) => button.textContent)).toEqual([
    expect.stringContaining('Unavailable'),
    expect.stringContaining('Unavailable'),
    expect.stringContaining('0 entries'),
  ]);
});

it.each(['hermes', 'ollama'] as const)('shows local Hermes storage for %s', async (provider) => {
  await render(provider);
  expect(document.body.textContent).toContain('Local Hermes memory');
  expect(document.body.textContent).toContain('Safe mode skips automatic recall');
  expect(document.body.textContent).not.toContain('ChatGPT profile');
});

it('requires explicit local consent and rolls back an unsuccessful save', async () => {
  const save = vi.fn(async (_enabled: boolean) => {});
  await render('hermes', true, save);
  const control = document.querySelector<HTMLInputElement>('[data-share-preferences]');
  if (!control) throw new Error('Missing local preference consent');
  expect(control.checked).toBe(false);
  expect(save).not.toHaveBeenCalled();
  control.click();
  flushSync();
  expect(control.disabled).toBe(true);
  await vi.waitFor(() => expect(control.disabled).toBe(false));
  expect(save).toHaveBeenCalledWith(true);
  expect(control.checked).toBe(true);
  save.mockRejectedValueOnce(new Error('busy'));
  control.click();
  await vi.waitFor(() => expect(document.querySelector('[role=alert]')).toBeTruthy());
  expect(save).toHaveBeenLastCalledWith(false);
  expect(control.checked).toBe(true);
});

it('waits for the profile lease before opening memory during reconnect', async () => {
  const state = new SvelteMap([['connecting', true]]);
  const read = vi.fn(async () => ({
    preferences: ['Linden'],
    notes: [],
    days: [],
    observations: [],
    historical: [],
  }));
  const props = {
    profile: 'Sample',
    history: [],
    read,
    get waiting() {
      return state.get('connecting') === true;
    },
  };
  instance = mount(MemoryOrganism, { target: document.body, props });
  flushSync();
  expect(read).not.toHaveBeenCalled();
  flushSync(() => state.set('connecting', false));
  await vi.waitFor(() => expect(document.body.textContent).toContain('Linden'));
  expect(read).toHaveBeenCalledOnce();
});
