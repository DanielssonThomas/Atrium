// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { watchVisibility } from './visibility';

const probe = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke: probe, isTauri: () => true }));

it('ignores a stale cover result after refocus and stops polling after disposal', async () => {
  vi.useFakeTimers();
  let resolve!: (value: boolean) => void;
  const first = new Promise<boolean>((done) => {
    resolve = done;
  });
  probe.mockReturnValueOnce(first).mockResolvedValue(true);
  const notify = vi.fn();
  const dispose = watchVisibility(notify);
  try {
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    resolve(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(notify.mock.calls).toEqual([[true]]);
    probe.mockResolvedValue(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(notify).toHaveBeenLastCalledWith(false);
  } finally {
    dispose();
    vi.useRealTimers();
  }
  window.dispatchEvent(new Event('blur'));
  expect(probe).toHaveBeenCalledTimes(3);
});
