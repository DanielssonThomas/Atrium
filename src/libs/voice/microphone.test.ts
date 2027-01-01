// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Microphone } from './microphone.svelte';

let mic: Microphone;
let track: MediaStreamTrack;
let process: (event: unknown) => void;
const stop = vi.fn();
const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
const access = vi.fn(async () => stream);
const frames = vi.fn<(samples: number[]) => void>();
const finish = vi.fn();
const lost = vi.fn(() => mic.close());
function audio(volume: number, count = 1) {
  const block = new Float32Array(1024);
  for (let i = 0; i < block.length; i++) block[i] = i % 2 ? volume : -volume;
  for (let i = 0; i < count; i++) process({ inputBuffer: { getChannelData: () => block } });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  track = Object.assign(new EventTarget(), {
    readyState: 'live',
    muted: false,
    stop,
    getSettings: () => ({ deviceId: 'desk' }),
  }) as unknown as MediaStreamTrack;
  const mediaDevices = Object.assign(new EventTarget(), {
    getUserMedia: access,
    enumerateDevices: async () => [{ deviceId: 'desk', kind: 'audioinput' }],
  });
  vi.stubGlobal('navigator', { mediaDevices });
  vi.stubGlobal(
    'AudioContext',
    class {
      sampleRate = 16000;
      async resume() {}
      async close() {}
      createMediaStreamSource() {
        return { connect: vi.fn() };
      }
      createScriptProcessor() {
        return {
          connect: vi.fn(),
          disconnect: vi.fn(),
          set onaudioprocess(handler: typeof process | null) {
            if (handler) process = handler;
          },
        };
      }
    },
  );
  mic = new Microphone(lost, finish);
});
afterEach(() => {
  mic.close();
  mic.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('opens only by request and streams independent passive frames without ending or recording', async () => {
  await vi.advanceTimersByTimeAsync(0);
  expect(access).not.toHaveBeenCalled();
  await mic.monitor(frames);
  expect(mic.deviceId).toBe('desk');
  audio(1);
  audio(0);
  expect(frames.mock.calls[0][0]).toHaveLength(1024);
  expect(frames.mock.calls[0][0].slice(0, 2)).toEqual([-32768, 32767]);
  expect(Math.abs(frames.mock.calls[1][0][0])).toBe(0);
  expect(mic.monitoring).toBe(true);
  expect(mic.recording || mic.listening).toBe(false);
  await vi.advanceTimersByTimeAsync(60000);
  expect(finish).not.toHaveBeenCalled();
  expect(mic.close()).toEqual([]);
  audio(1);
  expect(frames).toHaveBeenCalledTimes(2);
});

it('uses one stream, keeps a bounded quiet onset and ends after about 900ms silence', async () => {
  await mic.monitor(frames);
  audio(1);
  mic.beginRequest();
  expect(mic.recording).toBe(true);
  expect(mic.monitoring).toBe(false);
  audio(0, 20);
  audio(0.001);
  audio(0.1, 3);
  mic.beginRequest();
  audio(0, 14);
  expect(finish).not.toHaveBeenCalled();
  audio(0);
  expect(finish).toHaveBeenCalledOnce();
  const pcm = mic.close();
  expect(pcm.length).toBeLessThanOrEqual(23 * 1024);
  expect(pcm).toContain(33);
  expect(pcm).toContain(3277);
  expect(pcm).not.toContain(32767);
  expect(frames).toHaveBeenCalledOnce();
  expect(access).toHaveBeenCalledOnce();
});

it('discards quiet input on timeout and never replays it on manual capture', async () => {
  await mic.monitor(frames);
  mic.beginRequest();
  audio(0.001, 90);
  await vi.advanceTimersByTimeAsync(6000);
  expect(finish).toHaveBeenCalledOnce();
  expect(mic.close()).toEqual([]);
  const stale = process;
  await mic.open();
  stale({ inputBuffer: { getChannelData: () => new Float32Array([1]) } });
  audio(0.5);
  expect(mic.close()).toEqual(Array(512).fill([-16384, 16384]).flat());
});

it('caps continuous speech even when the audio clock runs ahead', async () => {
  await mic.monitor(frames);
  mic.beginRequest();
  audio(0.5, 470);
  await vi.advanceTimersByTimeAsync(30000);
  expect(finish).toHaveBeenCalledOnce();
  expect(mic.close()).toHaveLength(480000);
});

it('cancels a pending monitor and rejects a competing capture', async () => {
  const pending = mic.monitor(frames);
  const conflict = mic.open();
  expect(mic.pending).toBe(true);
  mic.close();
  await pending;
  await expect(conflict).rejects.toThrow();
  expect(access).toHaveBeenCalledOnce();
  expect(stop).toHaveBeenCalledOnce();
  expect(mic.monitoring || mic.live).toBe(false);
});

it('stops the request on lost input and cancels all deadlines', async () => {
  await mic.monitor(frames);
  mic.beginRequest();
  track.dispatchEvent(new Event('ended'));
  audio(1);
  await vi.advanceTimersByTimeAsync(30000);
  expect(lost).toHaveBeenCalledOnce();
  expect(stop).toHaveBeenCalledOnce();
  expect(finish).not.toHaveBeenCalled();
  expect(mic.close()).toEqual([]);
});

it('ignores a late permission rejection after a manual turn starts', async () => {
  access.mockRejectedValueOnce(new Error('denied'));
  const pending = mic.monitor(frames);
  mic.close();
  await mic.open();
  await pending;
  expect(mic.recording).toBe(true);
  expect(stop).not.toHaveBeenCalled();
});
