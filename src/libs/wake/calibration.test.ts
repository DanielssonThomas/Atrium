// @vitest-environment jsdom
import { it, expect, vi, beforeEach } from 'vitest';
import { setup } from './testWake';

beforeEach(() => localStorage.clear());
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
it('uses only the matched utterance volume after unrelated loud audio', async () => {
  const { wake, engine, request, receive } = setup();
  // A prior loud phrase, then a confirmed but quiet match, then an ordinary match.
  const frame = engine.frame
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(125)
    .mockResolvedValueOnce(800);
  localStorage.setItem('atrium.wake.v1.["first","Atlas","usb"]', '400');
  await wake.toggle();
  receive(9000);
  receive(125);
  await vi.waitFor(() => expect(frame).toHaveBeenCalledTimes(2));
  expect(engine.reveal).not.toHaveBeenCalled();
  receive(800);
  await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
  wake.disable();
});

it('does not pool examples when the input changes during inference', async () => {
  const { wake, mic, receive, request } = setup();
  wake.calibrate();
  await wake.sample();
  const samples = receive();
  mic.selected = 'headset';
  await vi.waitFor(() => expect(mic.monitoring).toBe(false));
  expect(samples.some(Boolean)).toBe(false);
  expect(wake.count).toBe(0);
  expect(wake.calibrating).toBe(false);
  expect(request).not.toHaveBeenCalled();
});

it('keeps test hits separate after a phrase change and recalibration', async () => {
  const { wake, receive } = setup();
  await wake.toggle(true);
  receive();
  await vi.waitFor(() => expect(wake.hits).toBe(1));
  wake.setLonger(true);
  expect(wake.hits).toBe(0);
  await wake.toggle(true);
  receive();
  await vi.waitFor(() => expect(wake.hits).toBe(1));
  wake.calibrate();
  for (let i = 1; i <= 5; i++) {
    await wake.sample();
    receive();
    await vi.waitFor(() => expect(wake.count).toBe(i));
  }
  wake.apply();
  expect(wake.hits).toBe(0);
});

it('rejects silence, clears pending examples on cancel and keeps the previous floor on save failure', async () => {
  const { wake, receive, mic, engine } = setup();
  const key = 'atrium.wake.v1.["first","Atlas","usb"]';
  localStorage.setItem(key, '300');
  vi.useFakeTimers();
  try {
    wake.calibrate();
    await wake.sample();
    await vi.advanceTimersByTimeAsync(6000);
    expect(wake.count).toBe(0);
    expect(mic.monitoring).toBe(false);
    expect(wake.status).toContain('No match');
    expect(engine.stop).toHaveBeenCalledOnce();
    for (let i = 0; i < 5; i++) {
      await wake.sample();
      receive();
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(wake.ready).toBe(true);
    const fail = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw Error('Quota');
    });
    wake.apply();
    expect(wake.status).toContain('Could not save');
    expect(localStorage.getItem(key)).toBe('300');
    fail.mockRestore();
    wake.cancel();
    expect(wake.count).toBe(0);
    expect(wake.calibrated).toBe(true);
    wake.remove();
    expect(localStorage.getItem(key)).toBeNull();
    expect(wake.calibrated).toBe(false);
  } finally {
    wake.disable();
    vi.restoreAllMocks();
    vi.useRealTimers();
  }
});
