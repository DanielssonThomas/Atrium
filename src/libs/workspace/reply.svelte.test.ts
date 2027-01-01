// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';

import ReplyMolecule from './ReplyMolecule.svelte';
import type { Reply } from '../runtime';

it('keeps focus and text stable while reading and allows a deliberate switch to the next turn', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const rootProps = $state<{ reply?: Reply; compact?: boolean }>({});
  const turn = (operation: string, text: string): Reply => ({
    operation,
    session: 's',
    text,
    state: 'complete',
  });
  const target = document.createElement('main');
  document.body.append(target);
  const input = document.createElement('textarea');
  target.append(input);
  input.focus();
  const open = vi.fn();
  const app = mount(ReplyMolecule, {
    target,
    props: {
      ...rootProps,
      get reply() {
        return rootProps.reply;
      },
      open,
      get compact() {
        return !!rootProps.compact;
      },
    },
  });
  const click = (label: string) => {
    const button = [...target.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    expect(button, label).toBeDefined();
    button?.focus();
    button?.click();
    flushSync();
    return button;
  };
  try {
    const text = '<img src=x onerror=alert()>\n' + 'https://example.invalid/' + 'x'.repeat(10000);
    rootProps.reply = turn('one', text);
    flushSync();
    expect(document.activeElement).toBe(input);
    const button = click('Read full message');
    expect(button?.getAttribute('aria-expanded')).toBe('true');
    const region = target.querySelector<HTMLElement>('[aria-label="Reply text"]')!;
    expect(region.textContent).toBe(text);
    expect(target.querySelector('img')).toBeNull();
    Object.defineProperties(region, { scrollHeight: { value: 700 }, clientHeight: { value: 120 } });
    region.scrollTop = 15;
    region.dispatchEvent(new Event('scroll'));
    flushSync();
    expect(target.textContent).toContain('Jump to latest');
    rootProps.reply = turn('two', 'later');
    flushSync();
    expect(region.textContent).toBe(text);
    expect(region.scrollTop).toBe(15);
    click('New reply');
    expect(target.textContent).toContain('later');
    const detail = target.querySelector('[aria-label="Reply text"]');
    detail?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    flushSync();
    await Promise.resolve();
    await Promise.resolve();
    expect(document.activeElement?.textContent?.trim()).toBe('Read full message');
    click('Dismiss');
    expect(target.textContent).not.toContain('later');
    click('Reply');
    expect(target.textContent).toContain('later');
    rootProps.compact = true;
    flushSync();
    click('Reply');
    expect(open).not.toHaveBeenCalled();
    expect(target.textContent).toContain('later');
    rootProps.reply = { ...turn('decision', ''), state: 'decision' };
    rootProps.compact = false;
    flushSync();
    click('Review');
    expect(open).toHaveBeenCalledWith('Activity');
  } finally {
    await unmount(app);
    vi.unstubAllGlobals();
    target.remove();
  }
});
