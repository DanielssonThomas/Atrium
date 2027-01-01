// @vitest-environment jsdom
import { mount, unmount, flushSync } from 'svelte';
import { expect, vi, it } from 'vitest';
import ServerMolecule from './ServerMolecule.svelte';

it('displays the local executable before starting once and refreshing discovery', async () => {
  const server = { locate: vi.fn(async () => 'C:/Apps/ollama.exe'), start: vi.fn(async () => {}) };
  const refresh = vi.fn();
  const target = document.createElement('div');
  const app = mount(ServerMolecule, { target, props: { server, refresh } });
  try {
    await vi.waitFor(() => expect(target.textContent).toContain('C:/Apps/ollama.exe'));
    expect(server.start).not.toHaveBeenCalled();
    target.querySelector('button')?.click();
    target.querySelector('button')?.click();
    flushSync();
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(server.start).toHaveBeenCalledExactlyOnceWith('C:/Apps/ollama.exe');
  } finally {
    await unmount(app);
  }
});
it('does not imply a failed service is running', async () => {
  const server = {
    locate: vi.fn(async () => 'C:/Apps/ollama.exe'),
    start: vi.fn(async () => {
      throw 'Startup failed';
    }),
  };
  const refresh = vi.fn();
  const target = document.createElement('div');
  const app = mount(ServerMolecule, { target, props: { server, refresh } });
  try {
    await vi.waitFor(() => expect(target.querySelector('button')).toBeTruthy());
    target.querySelector('button')?.click();
    await vi.waitFor(() => expect(target.textContent).toContain('Startup failed'));
    expect(refresh).not.toHaveBeenCalled();
  } finally {
    await unmount(app);
  }
});

it('explains an external or unavailable online service without offering stop', async () => {
  const server = { locate: vi.fn(async () => null), start: vi.fn(async () => {}) };
  for (const owns of [
    vi.fn(async () => false),
    vi.fn(async () => {
      throw Error('unavailable');
    }),
  ]) {
    const stop = vi.fn(async () => {});
    const target = document.createElement('div');
    const app = mount(ServerMolecule, {
      target,
      props: { server, refresh: vi.fn(), online: true, owns, stop },
    });
    try {
      await vi.waitFor(() => expect(target.textContent).toContain('managed outside Atrium'));
      expect(target.textContent).not.toContain('Stop Ollama');
      expect(stop).not.toHaveBeenCalled();
    } finally {
      await unmount(app);
    }
  }
});

it('confirms an owned stop once, shows pending state and refreshes after success', async () => {
  const server = { locate: vi.fn(async () => null), start: vi.fn(async () => {}) };
  let finish!: () => void;
  const stop = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const refresh = vi.fn();
  const target = document.createElement('div');
  const app = mount(ServerMolecule, {
    target,
    props: { server, refresh, online: true, owns: async () => true, stop },
  });
  try {
    await vi.waitFor(() => expect(target.textContent).toContain('Stop Ollama'));
    target.querySelector('button')?.click();
    flushSync();
    expect(stop).not.toHaveBeenCalled();
    const confirm = [...target.querySelectorAll('button')].find((button) =>
      button.textContent?.includes('Confirm stop'),
    );
    expect(confirm).toBeTruthy();
    confirm?.click();
    confirm?.click();
    flushSync();
    expect(stop).toHaveBeenCalledOnce();
    expect(target.textContent).toContain('Stopping');
    expect(refresh).not.toHaveBeenCalled();
    finish();
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  } finally {
    await unmount(app);
  }
});

it('reports a refused stop without refreshing', async () => {
  const server = { locate: vi.fn(async () => null), start: vi.fn(async () => {}) };
  const refresh = vi.fn();
  const target = document.createElement('div');
  const app = mount(ServerMolecule, {
    target,
    props: {
      server,
      refresh,
      online: true,
      owns: async () => true,
      stop: async () => {
        throw Error('Stop refused');
      },
    },
  });
  try {
    await vi.waitFor(() => expect(target.textContent).toContain('Stop Ollama'));
    target.querySelector('button')?.click();
    flushSync();
    [...target.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('Confirm stop'))
      ?.click();
    await vi.waitFor(() =>
      expect(target.querySelector('[role=alert]')?.textContent).toContain('Stop refused'),
    );
    expect(refresh).not.toHaveBeenCalled();
  } finally {
    await unmount(app);
  }
});
