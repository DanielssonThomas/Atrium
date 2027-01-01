// @vitest-environment jsdom
import { expect, vi, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import RetentionMolecule from './RetentionMolecule.svelte';

it('requires confirmation and clears the display only after durable deletion', async () => {
  const forget = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(undefined);
  const onClear = vi.fn();
  const target = document.createElement('div');
  const ui = mount(RetentionMolecule, { target, props: { forget, onClear } });
  const click = (label: string) => {
    const button = [...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
    expect(button).toBeDefined();
    button?.click();
    flushSync();
  };
  try {
    click('Clear observed counts…');
    expect(forget).not.toHaveBeenCalled();
    click('Keep counts');
    expect(forget).not.toHaveBeenCalled();
    click('Clear observed counts…');
    click('Clear counts');
    await vi.waitFor(() => expect(target.textContent).toContain('Could not clear'));
    expect(onClear).not.toHaveBeenCalled();
    click('Clear counts');
    await vi.waitFor(() => expect(onClear).toHaveBeenCalledOnce());
  } finally {
    await unmount(ui);
  }
});
