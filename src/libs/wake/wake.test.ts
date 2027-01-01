// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from 'vitest';
import { setup } from './testWake';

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
  let resolve!: (value: number) => void;
  engine.frame.mockReturnValue(
    new Promise<number>((done) => {
      resolve = done;
    }),
  );
  await wake.toggle();
  const frame = receive();
  wake.disable();
  expect(frame.some(Boolean)).toBe(false);
  resolve(2000);
  await Promise.resolve();
  await wake.resume();
  expect(request).not.toHaveBeenCalled();
  expect(mic.monitor).toHaveBeenCalledOnce();
});
it('fails closed on queue overload without replaying old frames', async () => {
  const { wake, engine, receive, mic } = setup();
  engine.frame.mockReturnValue(new Promise(() => {}));
  await wake.toggle();
  const queued = Array.from({ length: 6 }, () => receive());
  expect(queued.flat().some(Boolean)).toBe(false);
  expect(wake.enabled).toBe(false);
  expect(mic.monitoring).toBe(false);
});
