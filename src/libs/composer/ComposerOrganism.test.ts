// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ComposerOrganism from './ComposerOrganism.svelte';

let instance: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (instance) unmount(instance);
  document.body.innerHTML = '';
});

function render(disabled = false) {
  const onSubmit = vi.fn();
  const target = document.createElement('div');
  document.body.append(target);
  instance = mount(ComposerOrganism, {
    target,
    props: { draft: '', disabled, onSubmit },
  });
  flushSync();
  const input = target.querySelector('textarea') as HTMLTextAreaElement;
  const button = target.querySelector('button') as HTMLButtonElement;
  return { input, button, onSubmit };
}

function edit(input: HTMLTextAreaElement, value: string) {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

function key(input: HTMLTextAreaElement, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', {
    key: 'Enter',
    bubbles: true,
    cancelable: true,
    ...options,
  });
  input.dispatchEvent(event);
  return event;
}

describe('composer', () => {
  it('submits once on explicit action and never on rerender', () => {
    const { input, button, onSubmit } = render();
    edit(input, ' hello ');
    expect(onSubmit).not.toHaveBeenCalled();
    button.click();
    flushSync();
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(' hello ');
    expect(input.value).toBe(' hello ');
  });

  it('supports Enter, Shift+Enter and IME without empty submissions', () => {
    const { input, onSubmit } = render();
    key(input);
    edit(input, '  ');
    key(input);
    expect(onSubmit).not.toHaveBeenCalled();
    edit(input, 'message');
    expect(key(input, { shiftKey: true }).defaultPrevented).toBe(false);
    expect(key(input, { isComposing: true }).defaultPrevented).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(key(input).defaultPrevented).toBe(true);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('message');
  });

  it('allows editing while submission is disabled', () => {
    const { input, button, onSubmit } = render(true);
    edit(input, 'offline draft');
    expect(input.disabled).toBe(false);
    expect(input.value).toBe('offline draft');
    expect(button.disabled).toBe(true);
    key(input);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
