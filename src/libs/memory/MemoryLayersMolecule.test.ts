// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import type { Provider } from '../native';
import MemoryOrganism from './MemoryOrganism.svelte';

let instance: ReturnType<typeof mount>;
afterEach(() => {
  unmount(instance);
  document.body.replaceChildren();
});

async function render(provider?: Provider, available = true) {
  instance = mount(MemoryOrganism, {
    target: document.body,
    props: {
      provider,
      profile: 'Sample',
      history: available ? [{ role: 'user', text: 'Tea' }] : undefined,
      read: async () => ({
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
  expect(document.body.textContent).not.toContain('ChatGPT profile');
});
