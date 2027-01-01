// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import type { Setup } from '../native';
import ModelLibraryMolecule from './ModelLibraryMolecule.svelte';
import { ModelPicker } from './model-picker.svelte';

const tag = {
  name: 'shared',
  file: null,
  context: null,
  architecture: null,
  parts: 0,
  alias: null,
  size_mib: 2048,
};
const setup: Setup = {
  models: ['shared'],
  min_context: 64000,
  provider: 'ollama',
  local: { installed: true, port: null, models: [] },
  catalog: [
    { ...tag, file: 'shared.gguf', architecture: 'sample', context: 65536 },
    tag,
  ],
  selected: 'shared',
  automatic: true,
  launcher: 'hermes',
  online: true,
  usage: { settled: 0, tokens: null, input: null, output: null, covered: 0 },
};
const cloud = ['shared', 'cloud-only'];

it('keeps the source when browsing a same-name model across refreshes and filters', () => {
  const picker = new ModelPicker();
  const rows = picker.visible(setup, cloud);
  expect(picker.selected(rows, setup)?.provider).toBe('ollama');
  const subscription = rows.find((row) => row.provider === 'chatgpt');
  if (!subscription) throw new Error('Missing subscription model');
  picker.choose(subscription);
  expect(picker.selected(picker.visible(setup, cloud), setup)?.provider).toBe('chatgpt');
  picker.source = 'chatgpt';
  picker.query = ' CLOUD-Only ';
  expect(picker.visible(setup, cloud).map((row) => row.name)).toEqual(['cloud-only']);
  picker.source = 'all';
  picker.query = 'sample';
  expect(picker.visible(setup, cloud).map((row) => row.provider)).toEqual(['hermes']);
});

it('marks the browsed row independently of connected, running and loaded models', async () => {
  const picker = new ModelPicker();
  const rows = picker.visible(setup, cloud);
  const target = document.createElement('div');
  const view = mount(ModelLibraryMolecule, {
    target,
    props: {
      setup,
      rows,
      picker,
      selected: rows.find((row) => row.provider === 'chatgpt'),
      cloud,
      connected: true,
      running: true,
      loaded: ['hermes:shared'],
    },
  });
  try {
    flushSync();
    const [file, tag, subscription] = target.querySelectorAll('button');
    expect(file.textContent).toContain('Loaded');
    expect(tag.textContent).toContain('Running');
    expect(tag.textContent).not.toContain('Selected');
    expect(subscription.textContent).toContain('ChatGPT');
    expect(subscription.textContent).toContain('Selected');
    expect(subscription.getAttribute('aria-pressed')).toBe('true');
    expect(subscription.textContent).not.toMatch(/Running|Loaded|Saved/);
    file.click();
    expect(picker.selected(rows, setup)?.provider).toBe('hermes');
    const filter = target.querySelector('select');
    if (!filter) throw new Error('Missing source filter');
    for (const provider of ['hermes', 'ollama', 'chatgpt']) {
      filter.value = provider;
      filter.dispatchEvent(new Event('change'));
      const matches = picker.visible(setup, cloud);
      expect(matches.map((row) => row.provider)).toEqual(
        provider === 'chatgpt' ? ['chatgpt', 'chatgpt'] : [provider],
      );
    }
  } finally {
    await unmount(view);
  }
});
