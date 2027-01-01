// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { Profiles } from '../../profiles';
import type { Services } from '../../native';

it('requires desktop approval for the profile and withdraws layout tools on detach', async () => {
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
  const target = document.createElement('div');
  document.body.append(target);
  const detach = vi.fn();
  const connect = vi.fn(async () => detach);
  const profiles = new Profiles();
  const services = {
    workspace: { connect },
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
  try {
    flushSync();
    await tick();
    await tick();
    expect(connect).toHaveBeenCalledWith(
      profiles.current.id,
      expect.any(Array),
      expect.any(Function),
      expect.any(Function),
    );
    expect(target.textContent).toContain('Allow layout tools');
    expect(target.querySelector('[data-surface]')).toBeNull();
  } finally {
    await unmount(app);
    target.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
  expect(detach).toHaveBeenCalledOnce();
});
