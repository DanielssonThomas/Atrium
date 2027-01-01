// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import ComposerOrganism from './ComposerOrganism.svelte';

let instance: ReturnType<typeof mount>;
afterEach(() => {
  if (instance) unmount(instance);
  document.body.innerHTML = '';
});

function setup() {
  const target = document.createElement('div');
  document.body.append(target);
  const onSubmit = vi.fn();
  const onCommand = vi.fn();
  instance = mount(ComposerOrganism, {
    target,
    props: {
      draft: '',
      disabled: false,
      onSubmit,
      onCommand,
      commands: [{ name: 'memory', description: 'Open memory', aliases: ['mem'] }],
    },
  });
  flushSync();
  const input = target.querySelector('textarea') as HTMLTextAreaElement;
  function edit(value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  }
  function key(key: string) {
    input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    flushSync();
  }
  return { target, input, edit, key, onSubmit, onCommand };
}

it('completes a local alias with keyboard and dispatches arguments without sending prose', () => {
  const { target, edit, key, onSubmit, onCommand, input } = setup();
  edit('/me');
  expect(target.textContent).toContain('Open memory');
  key('ArrowDown');
  key('Tab');
  expect(input.value).toBe('/memory ');
  edit('/mem  keep  spaces');
  key('Enter');
  expect(onCommand).toHaveBeenCalledExactlyOnceWith('memory', ' keep  spaces');
  expect(onSubmit).not.toHaveBeenCalled();
});

it('blocks oversized messages before reaching the gateway', () => {
  const { edit, key, onSubmit, target } = setup();
  edit('é'.repeat(32769));
  key('Enter');
  expect(onSubmit).not.toHaveBeenCalled();
  expect(target.textContent).toContain('64 KiB');
});
it('blocks unknown slash commands but allows slash characters in prose', () => {
  const { target, edit, key, onSubmit, onCommand } = setup();
  edit('/unknown stuff');
  key('Enter');
  expect(target.textContent).toContain('Unknown command');
  expect(onSubmit).not.toHaveBeenCalled();
  expect(onCommand).not.toHaveBeenCalled();
  edit('see /unknown');
  key('Enter');
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith('see /unknown');
});

it('keeps reference directives in file names and attachments out of the Hermes request', async () => {
  const { target, edit, key, onSubmit } = setup();
  const picker = target.querySelector('input[type=file]') as HTMLInputElement;
  Object.defineProperty(picker, 'files', {
    value: [new File(['report @file:more.txt'], 'notes.txt'), new File(['innocent'], '@staged.txt')],
  });
  picker.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.waitFor(() => expect(target.textContent).toContain('notes.txt'));
  edit('summarize');
  key('Enter');
  expect(onSubmit).not.toHaveBeenCalled();
  expect(target.textContent?.match(/Hermes reference/g)).toHaveLength(2);
});
it('reviews text files and blocks sending when a file is unsupported', async () => {
  const { target, edit, onSubmit } = setup();
  const picker = target.querySelector('input[type=file]') as HTMLInputElement;
  Object.defineProperty(picker, 'files', {
    configurable: true,
    value: [
      new File(['hello'], 'notes.txt', { type: 'text/plain' }),
      new File(['image'], 'photo.png', { type: 'image/png' }),
    ],
  });
  picker.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 30));
  flushSync();
  expect(target.textContent).toContain('notes.txt');
  expect(target.textContent).toContain('photo.png');
  edit('please read');
  (target.querySelector('form') as HTMLFormElement).requestSubmit();
  expect(onSubmit).not.toHaveBeenCalled();
  (target.querySelector('[aria-label="Remove photo.png"]') as HTMLButtonElement).click();
  flushSync();
  (target.querySelector('form') as HTMLFormElement).requestSubmit();
  expect(onSubmit).toHaveBeenCalledOnce();
  expect(onSubmit.mock.calls[0][0]).toContain('please read');
  expect(onSubmit.mock.calls[0][0]).toContain('notes.txt');
  expect(onSubmit.mock.calls[0][0]).toContain('hello');
});

it('stages pasted and dropped files and blocks invalid UTF-8 without losing the draft', async () => {
  const { target, input, edit, onSubmit } = setup();
  edit('keep this');
  const paste = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(paste, 'clipboardData', { value: { files: [new File(['pasted'], 'paste.txt')] } });
  input.dispatchEvent(paste);
  const drop = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(drop, 'dataTransfer', {
    value: { files: [new File([new Uint8Array([0xff])], 'bad.txt')] },
  });
  (target.querySelector('form') as HTMLFormElement).dispatchEvent(drop);
  await new Promise((resolve) => setTimeout(resolve, 30));
  flushSync();
  expect(target.textContent).toContain('paste.txt');
  expect(target.textContent).toContain('bad.txt');
  expect(target.textContent).toContain('not valid UTF-8');
  (target.querySelector('form') as HTMLFormElement).requestSubmit();
  expect(onSubmit).not.toHaveBeenCalled();
  expect(input.value).toBe('keep this');
});
