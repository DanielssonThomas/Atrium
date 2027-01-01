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
