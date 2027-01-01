import { vi } from 'vitest';
import { Wake } from './wake.svelte';

export function setup(profile = 'first') {
  let receive = (_samples: number[]) => {};
  const mic = {
    devices: [],
    selected: 'usb',
    deviceId: 'usb',
    monitoring: false,
    pending: false,
    monitor: vi.fn(async (callback: typeof receive) => {
      receive = callback;
      mic.monitoring = true;
    }),
    close: vi.fn(() => {
      mic.monitoring = false;
      return [] as number[];
    }),
    forget: vi.fn(),
  };
  const engine = {
    start: vi.fn(async () => {}),
    frame: vi.fn(async (): Promise<number | null> => 2000),
    stop: vi.fn(async () => {}),
    reveal: vi.fn(async () => {}),
  };
  const request = vi.fn(() => {
    mic.monitoring = false;
  });
  const wake = new Wake({ engine, profile, name: 'Atlas' }, mic, () => true, request);
  return {
    wake,
    mic,
    engine,
    request,
    receive: (amplitude = 2000) => {
      const frame = Array(1024).fill(amplitude);
      receive(frame);
      return frame;
    },
  };
}
