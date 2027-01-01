// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { SvelteMap } from 'svelte/reactivity';
import { expect, it, vi } from 'vitest';
import type { Conversation } from '../runtime';
import type { Voice } from '../voice';
import ControlsOrganism from './ControlsOrganism.svelte';

it('retains independent work and decision access through narration and interruption', async () => {
  const events = new SvelteMap([
    ['talking', true],
    ['listening', false],
  ]);
  const voice = {
    mic: {},
    get talking() {
      return events.get('talking');
    },
    get listening() {
      return events.get('listening');
    },
  } as Voice;
  const session = {
    phase: 'ready',
    label: 'Decision pending',
    active: true,
    snapshot: { active_runs: 2, decisions: 1 },
  } as unknown as Conversation;
  const toggle = vi.fn();
  const target = document.createElement('div');
  const controls = mount(ControlsOrganism, {
    target,
    props: { session, voice, toggle, panel: null, assistant: 'Atrium' },
  });
  try {
    for (const [speaking, listening, label] of [
      [true, false, 'Talking'],
      [true, true, 'Listening'],
      [false, false, 'Thinking'],
    ] as const) {
      flushSync(() => {
        events.set('talking', speaking);
        events.set('listening', listening);
      });
      const status = target.querySelector('[role="status"]')?.textContent;
      expect(status).toContain(label);
      expect(status).toContain('2 active runs');
      expect(status).toContain('Decision pending');
      target.querySelector<HTMLButtonElement>('[aria-label="History"]')?.click();
      expect(toggle).toHaveBeenLastCalledWith('History');
    }
  } finally {
    await unmount(controls);
  }
});
