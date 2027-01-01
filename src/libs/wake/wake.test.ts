// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from 'vitest';
import { Wake } from './wake.svelte';

function setup(profile = 'first') {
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
    frame: vi.fn(async () => true),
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
    receive: () => {
      const frame = Array(1024).fill(2000);
      receive(frame);
      return frame;
    },
  };
}
beforeEach(() => localStorage.clear());
it('never pools calibration across Windows role aliases that can follow a different device', async () => {
  for (const alias of ['default', 'communications']) {
    const { mic, wake } = setup();
    mic.deviceId = mic.selected = alias;
    wake.calibrate();
    await wake.sample();
    expect(mic.monitoring).toBe(false);
    expect(wake.status).toContain('specific microphone');
    expect(wake.calibrating).toBe(false);
  }
});
it('starts only on opt-in, opens one request for overlapping hits and re-arms after completion', async () => {
  const { wake, mic, engine, request, receive } = setup();
  expect(mic.monitor).not.toHaveBeenCalled();
  await wake.toggle();
  expect(engine.start).toHaveBeenCalledWith(expect.any(String), 'Atlas');
  const first = receive(),
    next = receive();
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  expect([...first, ...next].some(Boolean)).toBe(false);
  expect(wake.hits).toBe(1);
  await wake.resume();
  expect(mic.monitor).toHaveBeenCalledTimes(2);
  wake.disable();
});
it('counts hits during a detector test without revealing the workspace or opening a request', async () => {
  const { wake, engine, request, receive, mic } = setup();
  const enable: (testOnly?: boolean) => Promise<void> = wake.toggle.bind(wake);
  await enable(true);
  receive();
  await vi.waitFor(() => expect(wake.hits).toBe(1));
  expect(engine.reveal).not.toHaveBeenCalled();
  expect(request).not.toHaveBeenCalled();
  receive();
  await vi.waitFor(() => expect(wake.hits).toBe(2));
  wake.pause();
  await wake.resume();
  expect(mic.monitoring).toBe(false);
  expect(wake.enabled).toBe(false);
  await wake.toggle();
  receive();
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  wake.disable();
});
it('discards late hits after interruption and does not reopen the input', async () => {
  const { wake, engine, request, receive, mic } = setup();
  let resolve!: (value: boolean) => void;
  engine.frame.mockReturnValue(
    new Promise<boolean>((done) => {
      resolve = done;
    }),
  );
  await wake.toggle();
  const frame = receive();
  wake.disable();
  expect(frame.some(Boolean)).toBe(false);
  resolve(true);
  await Promise.resolve();
  await wake.resume();
  expect(request).not.toHaveBeenCalled();
  expect(mic.monitor).toHaveBeenCalledOnce();
});
it('keeps only derived calibration per profile, input and phrase and supports deletion', async () => {
  const { wake, receive, mic, request } = setup();
  wake.calibrate();
  for (let i = 1; i <= 5; i++) {
    await wake.sample();
    receive();
    await vi.waitFor(() => expect(wake.count).toBe(i));
  }
  expect(wake.ready).toBe(true);
  expect(wake.status).toContain('-38 dBFS');
  expect(request).not.toHaveBeenCalled();
  wake.apply();
  expect(wake.calibrated).toBe(true);
  expect(setup('second').wake.calibrated).toBe(false);
  mic.selected = 'other';
  expect(wake.calibrated).toBe(false);
  mic.selected = 'usb';
  wake.setLonger(true);
  expect(wake.calibrated).toBe(false);
  wake.setLonger(false);
  expect(setup().wake.calibrated).toBe(true);
  wake.remove();
  expect(setup().wake.calibrated).toBe(false);
});
it('fails closed on queue overload without replaying old frames', async () => {
  const { wake, engine, receive, mic } = setup();
  engine.frame.mockReturnValue(new Promise(() => {}));
  await wake.toggle();
  const queued = Array.from({ length: 6 }, receive);
  expect(queued.flat().some(Boolean)).toBe(false);
  expect(wake.enabled).toBe(false);
  expect(mic.monitoring).toBe(false);
});
