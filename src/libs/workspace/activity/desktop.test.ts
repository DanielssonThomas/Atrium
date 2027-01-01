// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { Profiles } from '../../profiles';
import type { Services } from '../../native';

it('opens Activity with a non-executable preview, confirms once and recovers on reopen', async () => {
  localStorage.clear();
  vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: true }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const { default: Workspace } = await import('../WorkspaceTemplate.svelte');
  const { AudioGate } = await import('../../voice');
  const profiles = new Profiles();
  const target = document.createElement('div');
  document.body.append(target);
  const check = { phase: 'working', task: 't_1', attempt: 9, operation: 'one', worker: 42 };
  const kanban = vi.fn(async (_profile: string, action: string) =>
    action === 'start' ? check : action === 'cancel' ? { ...check, phase: 'cancelled' } : null,
  );
  const services = {
    kanban,
    server: {},
    playbackSource: { start: vi.fn() },
    wake: {},
    speech: { prepare: vi.fn(), release: vi.fn() },
    createRuntime: () => ({ inspect: async () => ({ selected: null }) }),
  } as unknown as Services;
  const app = mount(Workspace, {
    target,
    props: { services, profiles, drafts: new Map(), gate: new AudioGate() },
  });
  async function click(name: string) {
    const button = [...target.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === name,
    );
    expect(button, name).toBeDefined();
    button?.click();
    await tick();
    await tick();
    flushSync();
  }
  try {
    flushSync();
    await click('Activity');
    await click('Preview check');
    expect(kanban.mock.calls.map((c) => c[1])).toEqual(['status']);
    expect(target.textContent).toContain('Coding unavailable');
    await click('Approve check');
    expect(target.textContent).toContain('Working');
    expect(target.textContent).toContain('t_1');
    await click('Close Activity');
    kanban.mockResolvedValueOnce(check);
    await click('Activity');
    expect(target.textContent).toContain('t_1');
    await click('Cancel check');
    expect(target.textContent).toContain('Cancelled');
    expect(kanban.mock.calls.map((c) => c[1])).toEqual(['status', 'start', 'status', 'cancel']);
    expect(kanban.mock.calls.every((c) => c[0] === profiles.current.id)).toBe(true);
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
