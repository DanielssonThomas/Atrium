// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, expect, it, vi } from 'vitest';
import ContextOrganism from './ContextOrganism.svelte';

let instance: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (instance) unmount(instance);
  instance = undefined;
  document.body.innerHTML = '';
});
function render(restart = vi.fn(async (_session: string) => {})) {
  const state = new SvelteMap<string, string | number | boolean | null>([
    ['session', 'one'],
    ['tokens', 100],
    ['limit', null],
    ['source', 'Hermes'],
    ['busy', false],
  ]);
  const target = document.createElement('div');
  document.body.append(target);
  instance = mount(ContextOrganism, {
    target,
    props: {
      profile: 'Sample',
      get session() {
        return state.get('session') as string;
      },
      get tokens() {
        return state.get('tokens') as number | null;
      },
      get limit() {
        return state.get('limit') as number | null;
      },
      get source() {
        return state.get('source') as string | null;
      },
      get busy() {
        return state.get('busy') as boolean;
      },
      restart,
      hasDraft: true,
    },
  });
  flushSync();
  return { target, state, restart };
}
function button(target: HTMLElement, label: string) {
  const found = [...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
  if (!found) throw new Error(`Missing button: ${label}`);
  return found;
}
function click(target: HTMLElement, label: string) {
  button(target, label).click();
  flushSync();
}

it('shows reported totals and unknown limits without estimated occupancy, updating on rollover', () => {
  const { target, state } = render();
  expect(target.textContent).toContain('100');
  expect(target.textContent).toContain('Hermes');
  expect(target.textContent).toMatch(/window.*unknown/i);
  expect(target.querySelector('progress')).toBeNull();
  state.set('session', 'two');
  state.set('tokens', null);
  state.set('source', null);
  flushSync();
  expect(target.textContent).not.toContain('100');
  expect(target.textContent).toMatch(/unknown/i);
  state.set('tokens', 25);
  state.set('limit', 100);
  state.set('source', 'Hermes');
  flushSync();
  expect(target.querySelector('progress')?.value).toBe(25);
});
it('requires confirmation and explains preservation and no transfer', () => {
  const { target, restart } = render();
  click(target, 'Start fresh…');
  expect(target.textContent).toMatch(/draft/i);
  expect(target.textContent).toMatch(/messages.*not.*transfer/i);
  expect(target.textContent).toMatch(/profile/i);
  expect(target.textContent).toMatch(/memory/i);
  expect(restart).not.toHaveBeenCalled();
  click(target, 'Start fresh conversation');
  expect(restart).toHaveBeenCalledExactlyOnceWith('one');
});
it('resets confirmation on session change or busy and prevents duplicate pending calls', () => {
  const restart = vi.fn((_session: string) => new Promise<void>(() => {}));
  const { target, state } = render(restart);
  click(target, 'Start fresh…');
  state.set('session', 'two');
  flushSync();
  expect(target.textContent).not.toContain('Start fresh conversation');
  click(target, 'Start fresh…');
  state.set('busy', true);
  flushSync();
  expect(button(target, 'Start fresh…').disabled).toBe(true);
  state.set('busy', false);
  flushSync();
  click(target, 'Start fresh…');
  const confirm = button(target, 'Start fresh conversation');
  confirm.click();
  confirm.click();
  flushSync();
  expect(restart).toHaveBeenCalledExactlyOnceWith('two');
  expect(confirm.disabled).toBe(true);
});

it('shows remaining, optional last turn and observation time with session in details', () => {
  const target = document.createElement('div');
  instance = mount(ContextOrganism, {
    target,
    props: {
      profile: 'Sample',
      session: 'session-one',
      tokens: 125,
      limit: 100,
      source: 'Hermes',
      observed: 1700000000,
      lastInput: 7,
      lastOutput: 0,
      busy: false,
      restart: async () => {},
      hasDraft: false,
    },
  });
  flushSync();
  expect(target.textContent).toMatch(/remaining:\s*0/i);
  expect(target.textContent).toMatch(/last.*input:\s*7/i);
  expect(target.textContent).toMatch(/last.*output:\s*0/i);
  expect(target.textContent).toContain(new Date(1700000000 * 1000).toLocaleString());
  expect(target.querySelector('details')?.textContent).toContain('session-one');
  expect(target.querySelector('details')?.open).toBe(false);
});

it('explains a missing live gauge once on a cold session', () => {
  const { target, state } = render();
  state.set('tokens', null);
  state.set('source', null);
  flushSync();
  expect(target.textContent?.match(/unknown/gi)).toHaveLength(1);
  expect(target.textContent).toMatch(/Hermes/);
  expect(target.querySelector('progress')).toBeNull();
});
