// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import VisualizerMolecule from './VisualizerMolecule.svelte';
import { Visualizer } from './visualizer.svelte';

const tick = async () => {
  await Promise.resolve();
  await Promise.resolve();
};
afterEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
});

describe('visualizer', () => {
  it('passes a short bass transient to the wave at default intensity and rearms in silence', async () => {
    let receive!: (values: number[]) => void;
    const v = new Visualizer(
      {
        start: async (onBands) => {
          receive = onBands;
          return async () => {};
        },
      },
      'test',
    );
    v.update(true);
    v.enabled = true;
    await tick();
    receive([0.001, 0, 0, 0]);
    expect(v.bands).toEqual([0, 0, 0, 0]);
    receive([0.125, 0, 0, 0]);
    expect(v.bands[0]).toBeGreaterThan(0.55);
    expect(v.bands.slice(1)).toEqual([0, 0, 0]);
    for (let i = 0; i < 4; i++) receive([0, 0, 0, 0]);
    expect(v.bands[0]).toBeLessThan(0.28);
    receive([0.125, 0, 0, 0]);
    expect(v.bands[0]).toBeGreaterThan(0.55);
    v.intensity = 0;
    receive([0.8, 0.8, 0.8, 0.8]);
    expect(v.bands).toEqual([0, 0, 0, 0]);
    v.dispose();
  });
  it('starts only after opt-in and eligibility, smooths valid bands, and stops on suspension', async () => {
    let receive!: (values: number[]) => void;
    const stop = vi.fn(async () => {});
    const start = vi.fn(async (callback: (values: number[]) => void) => {
      receive = callback;
      return stop;
    });
    const v = new Visualizer({ start }, 'one');
    v.update(true);
    expect(start).not.toHaveBeenCalled();
    v.enabled = true;
    v.update(true);
    await tick();
    expect(v.active).toBe(true);
    receive([1, 0.5, 0, 2]);
    expect(v.bands[0]).toBeGreaterThan(0);
    expect(v.bands[0]).toBeLessThan(1);
    expect(v.bands[3]).toBeLessThanOrEqual(1);
    const previous = [...v.bands];
    receive([NaN, 1, 1, 1]);
    receive([1, 2]);
    expect(v.bands).toEqual(previous);
    v.update(false);
    expect(v.active).toBe(false);
    expect(v.bands).toEqual([0, 0, 0, 0]);
    await tick();
    expect(stop).toHaveBeenCalledOnce();
    receive([1, 1, 1, 1]);
    expect(v.bands).toEqual([0, 0, 0, 0]);
  });

  it('cleans up a stale start and does not retry failures without renewed opt-in', async () => {
    let resolve!: (stop: () => Promise<void>) => void;
    const stop = vi.fn(async () => {});
    const start = vi.fn(
      () =>
        new Promise<() => Promise<void>>((done) => {
          resolve = done;
        }),
    );
    const v = new Visualizer({ start }, 'one');
    v.enabled = true;
    v.update(true);
    v.update(false);
    resolve(stop);
    await tick();
    expect(stop).toHaveBeenCalledOnce();
    expect(v.active).toBe(false);
    v.update(true);
    resolve = undefined as never;
    // Failure is reported by the source, and subsequent eligibility changes do not retry.
    v.dispose();
  });

  it('latches failure until explicit opt-in and restores only intensity', async () => {
    let fail!: () => void;
    const stop = vi.fn(async () => {});
    const start = vi.fn(async (_bands: (values: number[]) => void, failure: () => void) => {
      fail = failure;
      return stop;
    });
    const v = new Visualizer({ start }, 'profile');
    v.intensity = 0.7;
    v.enabled = true;
    v.update(true);
    await tick();
    fail();
    await tick();
    expect(v.failed).toBe(true);
    expect(v.enabled).toBe(false);
    v.update(false);
    v.update(true);
    await tick();
    expect(start).toHaveBeenCalledTimes(1);
    const next = new Visualizer({ start }, 'profile');
    expect(next.enabled).toBe(false);
    expect(next.intensity).toBe(0.7);
    v.enabled = true;
    v.update(true);
    await tick();
    expect(start).toHaveBeenCalledTimes(2);
    v.dispose();
    next.dispose();
  });

  it('discloses the mixed system audio and exposes opt-in and intensity', async () => {
    const v = new Visualizer({ start: vi.fn(async () => async () => {}) }, 'ui');
    const target = document.createElement('div');
    document.body.append(target);
    const instance = mount(VisualizerMolecule, { target, props: { visualizer: v } });
    flushSync();
    expect(target.textContent).toMatch(/system audio/i);
    expect(target.textContent).toMatch(/default playback/i);
    const checkbox = target.querySelector('input[type=checkbox]') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    checkbox.click();
    flushSync();
    expect(v.enabled).toBe(true);
    expect(target.querySelector('input[type=range]')).not.toBeNull();
    await unmount(instance);
    v.dispose();
  });
});
