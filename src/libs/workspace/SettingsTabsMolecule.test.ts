// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { navigate } from './panels';
import SettingsTabsMolecule from './SettingsTabsMolecule.svelte';

it('opens Settings through its exact local command', () => {
  const targets: unknown[] = [];
  expect(navigate('settings', ' ', (target) => targets.push(target))).toBe(true);
  expect(navigate('settings', 'apply', (target) => targets.push(target))).toBe(false);
  expect(targets).toEqual(['Settings']);
});

it('moves the single tab stop with selection, wrapping at both ends', async () => {
  const tabs = mount(SettingsTabsMolecule, { target: document.body, props: { active: 'Connection' } });
  try {
    flushSync();
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('[role="tablist"] [role="tab"]')];
    const first = buttons[0];
    const last = buttons.at(-1);
    expect(first?.textContent).toContain('Models');
    first.focus();
    for (const [key, next] of [
      ['ArrowLeft', last],
      ['ArrowRight', first],
      ['End', last],
      ['Home', first],
      ['ArrowRight', buttons[1]],
    ] as const) {
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      flushSync();
      expect(document.activeElement).toBe(next);
      const visible = document.querySelectorAll('[role="tabpanel"]:not([hidden])');
      expect(visible).toHaveLength(1);
      expect(visible[0].id).toBe(next?.getAttribute('aria-controls'));
      expect(visible[0].getAttribute('aria-labelledby')).toBe(next?.id);
      expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([next]);
      expect(buttons.filter((b) => b.getAttribute('aria-selected') === 'true')).toEqual([next]);
    }
  } finally {
    await unmount(tabs);
  }
});
