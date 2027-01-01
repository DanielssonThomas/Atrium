// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import { Visualizer } from './visualizer.svelte';
import VisualizerMolecule from './VisualizerMolecule.svelte';

it('offers a local media source and independent motion control without system capture', async () => {
  const visualizer = new Visualizer({ start: vi.fn() }, 'test');
  const target = document.createElement('div');
  const instance = mount(VisualizerMolecule, { target, props: { visualizer } });
  flushSync();
  try {
    expect(target.textContent).toMatch(/local media/i);
    expect(target.textContent).toMatch(/system audio.*unavailable/i);
    const motion = target.querySelector<HTMLInputElement>('input[aria-label="Bass motion"]');
    expect(motion?.checked).toBe(true);
    motion?.click();
    flushSync();
    expect(motion?.checked).toBe(false);
  } finally {
    visualizer.dispose();
    await unmount(instance);
  }
});

it('does not open a new analysis stream if a previous release failed', async () => {
  const start = vi.fn(async () => async () => {
    throw Error('closed by host');
  });
  const v = new Visualizer({ start }, 'test');
  v.update(true);
  v.enabled = true;
  await vi.waitFor(() => expect(v.active).toBe(true));
  v.update(false);
  v.update(true);
  await vi.waitFor(() => expect(v.failed).toBe(true));
  try {
    expect(start).toHaveBeenCalledOnce();
    expect(v.failed).toBe(true);
    expect(v.enabled).toBe(false);
  } finally {
    v.dispose();
  }
});
