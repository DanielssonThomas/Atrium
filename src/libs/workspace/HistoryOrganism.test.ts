// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, expect, it } from 'vitest';
import type { Conversation } from '../runtime';
import HistoryOrganism from './HistoryOrganism.svelte';

let instance: ReturnType<typeof mount>;
afterEach(() => {
  unmount(instance);
  document.body.replaceChildren();
});

function required<T extends Element>(target: HTMLElement, selector: string) {
  const element = target.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

function render() {
  const state = new SvelteMap([
    ['session', 'first'],
    ['partial', ''],
  ]);
  const history = [
    { role: 'user', text: 'Needle <img>' },
    { role: 'assistant', text: 'Another message' },
  ];
  const session = {
    get snapshot() {
      return {
        session: state.get('session'),
        history,
        decisions: 2,
        outcome: state.get('outcome') ?? 'completed',
      };
    },
    submitted: 'Current request',
    get issue() {
      return state.get('issue') ?? '';
    },
    get partial() {
      return state.get('partial');
    },
  } as Conversation;
  const target = document.createElement('div');
  document.body.append(target);
  instance = mount(HistoryOrganism, { target, props: { session, assistant: 'Helper' } });
  flushSync();
  const input = required<HTMLInputElement>(target, 'input[type=search]');
  expect(input?.getAttribute('aria-label')).toBe('Search this conversation');
  function search(value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    flushSync();
  }
  return { target, input, search, state, history };
}

it('surfaces a rejected skill request without inserting it in the transcript', () => {
  const { target, state } = render();
  state.set('issue', 'Hermes could not verify this skill.');
  flushSync();
  expect(target.querySelector('[role=alert]')?.textContent).toContain('verify this skill');
  expect(target.querySelector('[role=log]')?.textContent).not.toContain('verify this skill');
});

it('keeps conversations discoverable while the current session has decisions', () => {
  const { target } = render();
  expect(target.textContent).toContain('Conversations');
  expect(target.textContent).toContain('2 pending decisions');
  expect(target.textContent).toContain('Current request');
});

it('filters saved message text literally and clears back to the full conversation', () => {
  const { target, input, search, history } = render();
  search('NEEDLE');
  expect(target.textContent).toContain('Needle <img>');
  expect(target.querySelector('img')).toBeNull();
  expect(target.textContent).not.toContain('Another message');
  expect(target.querySelector('output')?.textContent).toContain('1 match');
  search('Helper');
  expect(target.querySelector('output')?.textContent).toContain('0 matches');
  expect(target.textContent).not.toContain('Your conversation will appear here');
  required<HTMLButtonElement>(target, 'button[aria-label="Clear search"]').click();
  flushSync();
  expect(input.value).toBe('');
  expect(document.activeElement).toBe(input);
  expect(target.textContent).toContain('Another message');
  expect(history).toHaveLength(2);
});

it('keeps streaming and turn status visible without following the stream during search', () => {
  const { target, state, search } = render();
  const log = required<HTMLElement>(target, '[role=log]');
  Object.defineProperty(log, 'scrollHeight', { value: 500 });
  log.scrollTop = 42;
  search('missing');
  state.set('partial', 'Live reply');
  flushSync();
  expect(log.scrollTop).toBe(42);
  expect(log.textContent).toContain('Live reply');
  expect(log.textContent).toContain('Current request');
  expect(log.textContent).toContain('2 pending decisions');
  expect(log.textContent).toContain('Last turn · completed');
});

it('resets the query when the session changes', () => {
  const { target, search, state } = render();
  search('needle');
  state.set('session', 'second');
  flushSync();
  expect(required<HTMLInputElement>(target, 'input')?.value).toBe('');
  expect(target.textContent).toContain('Another message');
});

it('preserves the filter through a replacement snapshot in the same conversation', () => {
  const { input, search, state } = render();
  search('Needle');
  state.set('outcome', 'new receipt');
  flushSync();
  expect(input.value).toBe('Needle');
});
