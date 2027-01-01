// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { fromStore, writable } from 'svelte/store';
import { afterEach, expect, it, vi } from 'vitest';
import ComposerOrganism from './ComposerOrganism.svelte';

let instance: ReturnType<typeof mount>;
afterEach(() => {
  unmount(instance);
  document.body.innerHTML = '';
});

function setup(readSkills = vi.fn(async (_scope: string) => ['Memory', 'MEM', 'review', 'review'])) {
  const scope = fromStore(writable<string | undefined>('one'));
  const disabled = fromStore(writable(false));
  const onCommand = vi.fn();
  const onSubmit = vi.fn();
  instance = mount(ComposerOrganism, {
    target: document.body,
    props: {
      draft: '',
      get disabled() {
        return disabled.current;
      },
      get skillScope() {
        return scope.current;
      },
      readSkills,
      commands: [{ name: 'memory', aliases: ['mem'], description: 'Open memory' }],
      onCommand,
      onSubmit,
    },
  });
  flushSync();
  const input = document.querySelector('textarea') as HTMLTextAreaElement;
  function edit(value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  }
  function key(key: string) {
    input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    flushSync();
  }
  const send = () => document.forms[0].requestSubmit();
  return { scope, disabled, onCommand, onSubmit, input, edit, key, readSkills, send };
}

it('loads once per slash draft, filters collisions and completes without sending', async () => {
  const { edit, key, input, readSkills, onSubmit, onCommand } = setup();
  edit('see /review');
  expect(readSkills).not.toHaveBeenCalled();
  edit('/');
  await vi.waitFor(() => expect(document.querySelector('ul')?.textContent).toContain('Hermes skill'));
  expect(document.querySelectorAll('li')).toHaveLength(2);
  key('ArrowUp');
  expect(document.querySelector('[aria-current]')?.textContent).toContain('/review');
  key('Escape');
  expect(document.querySelector('li')).toBeNull();
  edit('/re');
  key('Tab');
  expect(input.value).toBe('/review ');
  expect(readSkills).toHaveBeenCalledExactlyOnceWith('one');
  expect(onSubmit).not.toHaveBeenCalled();
  edit('/MEM');
  key('Enter');
  expect(onCommand).toHaveBeenCalledExactlyOnceWith('memory', '');
  edit('/');
  expect(readSkills).toHaveBeenCalledTimes(2);
});

it('passes the complete original invocation only after explicit submission', async () => {
  const { edit, key, input, onSubmit } = setup();
  edit('/review');
  await vi.waitFor(() => expect(document.querySelector('ul')?.textContent).toContain('Hermes skill'));
  const draft = '/review   "keep  spaces"\nline two  ';
  edit(draft);
  expect(onSubmit).not.toHaveBeenCalled();
  key('Enter');
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith(draft);
  expect(input.value).toBe(draft);
});

it('invalidates results on scope changes, late arrival, failure and disconnect', async () => {
  let resolve!: (names: string[]) => void;
  const first = new Promise<string[]>((done) => {
    resolve = done;
  });
  const read = vi.fn(async (_scope: string) => ['fresh']).mockReturnValueOnce(first);
  const { edit, key, scope, onSubmit, input } = setup(read);
  edit('/');
  expect(document.body.textContent).toContain('Loading Hermes skills');
  key('Escape');
  scope.current = 'two';
  flushSync();
  await vi.waitFor(() => expect(document.body.textContent).toContain('fresh'));
  resolve(['old']);
  await first;
  flushSync();
  edit('/old args');
  key('Enter');
  expect(input.value).toBe('/old args');
  edit('/fresh args');
  read.mockRejectedValueOnce(new Error('offline'));
  scope.current = 'three';
  flushSync();
  key('Enter');
  await vi.waitFor(() => expect(document.body.textContent).toContain('Hermes skills unavailable'));
  scope.current = undefined;
  flushSync();
  key('Enter');
  expect(input.value).toBe('/fresh args');
  expect(onSubmit).not.toHaveBeenCalled();
  expect(read.mock.calls.flat()).toEqual(['one', 'two', 'three']);
});

it('keeps blocked drafts and their attachments', async () => {
  const { edit, input, onSubmit, disabled, send } = setup();
  edit('/');
  await vi.waitFor(() => expect(document.querySelector('ul')?.textContent).toContain('Hermes skill'));
  for (const draft of [
    '/rev',
    '/Review work',
    '/unknown',
    `/review ${'é'.repeat(32768)}`,
    '/review \n /more',
  ]) {
    edit(draft);
    send();
    flushSync();
    expect(input.value).toBe(draft);
  }
  expect(document.body.textContent).toMatch(/one skill/i);
  edit('/review');
  disabled.current = true;
  flushSync();
  send();
  disabled.current = false;
  const picker = document.querySelector('input') as HTMLInputElement;
  Object.defineProperty(picker, 'files', { value: [new File(['hello'], 'notes.txt')] });
  picker.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.waitFor(() => expect(document.body.textContent).toContain('notes.txt'));
  send();
  flushSync();
  expect(document.body.textContent).toContain('Remove staged files');
  expect(input.value).toBe('/review');
  expect(onSubmit).not.toHaveBeenCalled();
});
it('sends one PNG only with an explicit skill and retains it until admission', async () => {
  const { edit, input, onSubmit, send, scope } = setup();
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const file = new File([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], 'petal.png', {
    type: 'image/png',
  });
  const paste = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(paste, 'clipboardData', { value: { files: [file] } });
  input.dispatchEvent(paste);
  await vi.waitFor(() => expect(document.body.textContent).toContain('petal.png'));
  edit('plain');
  send();
  expect(onSubmit).not.toHaveBeenCalled();
  edit('/review "blue"');
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('Loading Hermes skills'));
  send();
  flushSync();
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith('/review "blue"', png);
  expect(input.value).toBe('/review "blue"');
  expect(document.querySelector('img')?.src).toBe(`data:image/png;base64,${png}`);
  scope.current = 'other';
  flushSync();
  await vi.waitFor(() => expect(document.body.textContent).not.toContain('Loading Hermes skills'));
  send();
  flushSync();
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[role=alert]')?.textContent).toContain('this conversation');
  expect(input.value).toBe('/review "blue"');
  expect(document.querySelector('img')?.src).toBe(`data:image/png;base64,${png}`);
});
