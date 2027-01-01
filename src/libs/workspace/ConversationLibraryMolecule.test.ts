// @vitest-environment jsdom
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import ConversationLibraryMolecule from './ConversationLibraryMolecule.svelte';

const entries = [
  { session: 'first-private', provider: 'ollama', model: 'local', changed: 1700000000, messages: 1 },
  { session: 'second-private', provider: 'chatgpt', model: 'remote', changed: 1700000200, messages: 4 },
] as const;
let instance: ReturnType<typeof mount>;
afterEach(() => {
  unmount(instance);
  document.body.replaceChildren();
});

function render(disabled = false) {
  const list = vi.fn(async () => [...entries]);
  const reopen = vi.fn(async (_session: string) => {});
  const fresh = vi.fn(async () => {});
  instance = mount(ConversationLibraryMolecule, {
    target: document.body,
    props: { list, reopen, fresh, disabled },
  });
  flushSync();
  return { list, reopen, fresh };
}

function button(label: string) {
  const control = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.trim() === label);
  if (!control) throw new Error(`Missing ${label}`);
  return control;
}

async function click(label: string) {
  button(label).click();
  await tick();
}

it('loads on demand and confirms the exact conversation with its previous destination', async () => {
  const { list, reopen, fresh } = render();
  expect(list).not.toHaveBeenCalled();
  await click('Conversations');
  expect(list).toHaveBeenCalledTimes(1);
  expect(button('Conversations').getAttribute('aria-expanded')).toBe('true');
  const select = document.querySelector('select');
  if (!select) throw new Error('Missing conversation selector');
  expect(select.textContent).toContain('Ollama · local · 1 message');
  expect(select.textContent).toContain('ChatGPT · remote · 4 messages');
  expect(select.textContent).toContain('2023');
  expect(document.body.innerHTML).not.toContain('second-private');
  select.selectedIndex = 2;
  select.dispatchEvent(new Event('change'));
  await tick();
  expect(reopen).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('ChatGPT');
  await click('Reopen');
  expect(reopen).toHaveBeenCalledExactlyOnceWith('second-private');
  expect(fresh).not.toHaveBeenCalled();
});

it('allows cancelling a new chat and prevents duplicate submissions', async () => {
  const { list, fresh } = render();
  let finish!: () => void;
  fresh.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  await click('New chat');
  expect(document.body.textContent).toContain('draft');
  await click('Cancel');
  expect(document.activeElement).toBe(button('New chat'));
  expect(fresh).not.toHaveBeenCalled();
  await click('New chat');
  await click('Start new chat');
  await click('Start new chat');
  expect(fresh).toHaveBeenCalledTimes(1);
  expect(list).not.toHaveBeenCalled();
  finish();
  await tick();
});

it('blocks operations during active work', async () => {
  const { list, fresh } = render(true);
  expect(button('New chat').disabled).toBe(true);
  expect(button('Conversations').disabled).toBe(true);
  await click('Conversations');
  await click('New chat');
  expect(list).not.toHaveBeenCalled();
  expect(fresh).not.toHaveBeenCalled();
});

it('announces failures safely and allows another attempt', async () => {
  const { list, fresh } = render();
  list.mockRejectedValueOnce(new Error('private')).mockResolvedValueOnce([]);
  await click('Conversations');
  expect(document.querySelector('[role=alert]')?.textContent).toContain('load');
  await click('Retry');
  expect(document.body.textContent).toContain('No previous conversations');
  fresh.mockRejectedValueOnce(new Error('private'));
  await click('New chat');
  await click('Start new chat');
  expect(document.querySelector('[role=alert]')?.textContent).toContain('start');
  expect(document.body.textContent).not.toContain('private');
  await click('Start new chat');
  expect(fresh).toHaveBeenCalledTimes(2);
});
