// @vitest-environment jsdom
import { mount, unmount, flushSync } from 'svelte';
import { expect, it } from 'vitest';
import AppearanceOrganism from './AppearanceOrganism.svelte';
import { Appearance } from './appearance.svelte';

it('fits motion temporarily, preserves independent device sizes and resets without recoloring', async () => {
  localStorage.clear();
  const holder: { current?: Appearance } = {};
  const done = $effect.root(() => {
    holder.current = new Appearance('iris');
  });
  const look = holder.current;
  if (!look) throw Error('Appearance was not created');
  const target = document.createElement('div');
  const app = mount(AppearanceOrganism, { target, props: { look: look, builtin: true } });
  try {
    flushSync();
    expect(target.textContent).toContain('75%');
    expect(target.textContent).toContain('64 px');
    const sliders = target.querySelectorAll('input[type=range]');
    for (const [i, value] of ['94', '90'].entries()) {
      const input = sliders[i] as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    look.values.pearl = '#f8f8ff';
    flushSync();
    const effective = () => target.querySelector('[data-effective]')?.textContent;
    expect(effective()).toBeTruthy();
    const large = effective();
    const original = window.innerHeight;
    try {
      Object.defineProperty(window, 'innerHeight', { value: 580, configurable: true });
      window.dispatchEvent(new Event('resize'));
      flushSync();
      expect(effective()).not.toBe(large);
      expect(look.values.corner).toBe(90);
    } finally {
      Object.defineProperty(window, 'innerHeight', { value: original, configurable: true });
      window.dispatchEvent(new Event('resize'));
    }
    flushSync();
    expect(effective()).toBe(large);
    const dispose = $effect.root(() => {
      expect(new Appearance('iris').values).toMatchObject({ center: 94, corner: 90 });
      expect(new Appearance('other').values).toMatchObject({ center: 75, corner: 64 });
    });
    dispose();
    const reset = [...target.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === 'Reset size',
    );
    expect(reset).toBeDefined();
    reset?.click();
    flushSync();
    expect(look.values).toMatchObject({ center: 75, corner: 64, pearl: '#f8f8ff' });
  } finally {
    await unmount(app);
    done();
    localStorage.clear();
  }
});
it('offers a local emblem library and requires a prepared approved package before switching', async () => {
  const target = document.createElement('div');
  const app = $effect.root(() => {
    const look = new Appearance('library');
    const view = mount(AppearanceOrganism, { target, props: { look, builtin: true } });
    return () => {
      void unmount(view);
    };
  });
  try {
    flushSync();
    const library = target.querySelector('[aria-label="Emblem library"]');
    expect(library).toBeTruthy();
    expect(library?.textContent).toContain('Built-in lotus');
    expect(library?.querySelector('input[type=file]')?.getAttribute('accept')).toContain('.png');
    expect(library?.textContent).not.toContain('Approve and activate');
  } finally {
    app();
  }
});
