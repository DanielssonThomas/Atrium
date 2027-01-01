// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TurnReviewMolecule from './TurnReviewMolecule.svelte';

let instance: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (instance) unmount(instance);
  instance = undefined;
  document.body.innerHTML = '';
});

function render(recovery: string | null, disabled = false, onResolve = vi.fn(async (_value: string) => {})) {
  const target = document.createElement('div');
  document.body.append(target);
  const state = new SvelteMap<string, string | boolean | null>([
    ['recovery', recovery],
    ['disabled', disabled],
  ]);
  instance = mount(TurnReviewMolecule, {
    target,
    props: {
      get recovery() {
        return state.get('recovery') as string | null;
      },
      get disabled() {
        return state.get('disabled') as boolean;
      },
      onResolve,
    },
  });
  flushSync();
  return { target, onResolve, state };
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

describe('turn recovery review', () => {
  it('explains an unconfirmed submission without allowing acknowledgment', () => {
    const { target, onResolve } = render(null);
    expect(target.textContent).toMatch(/unconfirmed/i);
    expect(target.textContent).toMatch(/duplicate/i);
    expect(target.textContent).toMatch(/Hermes/i);
    expect(target.textContent).toMatch(/reconnect/i);
    expect(target.querySelectorAll('button')).toHaveLength(0);
    expect(onResolve).not.toHaveBeenCalled();
  });

  it('requires two explicit actions and does not expose the recovery token', () => {
    const { target, onResolve } = render('opaque-secret');
    expect(target.textContent).toMatch(/unknown/i);
    expect(target.textContent).toMatch(/may have occurred/i);
    expect(target.textContent).toMatch(/Hermes/i);
    expect(target.textContent).not.toContain('opaque-secret');
    click(target, 'Review turn');
    expect(target.textContent).toMatch(/won.t rerun or undo/i);
    expect(target.textContent).toMatch(/queued work/i);
    expect(onResolve).not.toHaveBeenCalled();
    click(target, 'Acknowledge and continue');
    expect(onResolve).toHaveBeenCalledExactlyOnceWith('opaque-secret');
  });

  it('cancels on Escape or Cancel without submitting', () => {
    const { target, onResolve } = render('token');
    click(target, 'Review turn');
    button(target, 'Cancel').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    flushSync();
    expect(target.textContent).not.toMatch(/Acknowledge and continue/);
    click(target, 'Review turn');
    click(target, 'Cancel');
    expect(onResolve).not.toHaveBeenCalled();
    expect(target.textContent).not.toMatch(/Acknowledge and continue/);
  });

  it('requires a new review after recovery changes and ignores old completion', async () => {
    let finish!: () => void;
    const onResolve = vi.fn(
      (_value: string) =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const { target, state } = render('first', false, onResolve);
    click(target, 'Review turn');
    state.set('recovery', 'second');
    flushSync();
    expect(target.textContent).not.toMatch(/Acknowledge and continue/);
    click(target, 'Review turn');
    click(target, 'Acknowledge and continue');
    state.set('recovery', 'third');
    flushSync();
    click(target, 'Review turn');
    finish();
    await Promise.resolve();
    flushSync();
    expect(button(target, 'Acknowledge and continue').disabled).toBe(false);
    click(target, 'Acknowledge and continue');
    expect(onResolve.mock.calls.map(([token]) => token)).toEqual(['second', 'third']);
  });

  it('does not allow disabled actions or duplicate pending submissions', () => {
    const pending = vi.fn((_value: string) => new Promise<void>(() => {}));
    const { target, onResolve } = render('token', false, pending);
    click(target, 'Review turn');
    const confirm = button(target, 'Acknowledge and continue');
    confirm.click();
    confirm.click();
    flushSync();
    expect(onResolve).toHaveBeenCalledTimes(1);
    expect(confirm.disabled).toBe(true);
    if (instance) unmount(instance);
    instance = undefined;
    document.body.innerHTML = '';
    const disabled = render('token', true);
    expect(button(disabled.target, 'Review turn').disabled).toBe(true);
    click(disabled.target, 'Review turn');
    expect(disabled.onResolve).not.toHaveBeenCalled();
  });
});
