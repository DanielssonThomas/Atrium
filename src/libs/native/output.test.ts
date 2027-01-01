// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { playbackSource } from './output';
import { Visualizer } from '../visualizer';

const original = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'captureStream');
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
  if (original) Object.defineProperty(HTMLMediaElement.prototype, 'captureStream', original);
  else Reflect.deleteProperty(HTMLMediaElement.prototype, 'captureStream');
});

function fixture() {
  vi.useFakeTimers();
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Windows NT 10.0');
  const stop = vi.fn();
  const audio = Object.assign(new EventTarget(), { stop, readyState: 'live', muted: false });
  const capture = vi.fn(() => ({
    getTracks: () => [audio],
    getAudioTracks: () => [audio],
    getVideoTracks: () => [],
  }));
  Object.defineProperty(HTMLMediaElement.prototype, 'captureStream', { value: capture, configurable: true });
  const connect = vi.fn();
  const close = vi.fn();
  let bin = 4;
  const analyse = vi.fn((data: Float32Array) => {
    data.fill(-Infinity);
    if (bin) data[bin] = -12;
  });
  const analyser = { frequencyBinCount: 1024, getFloatFrequencyData: analyse };
  const source = vi.fn(() => ({ connect, disconnect: vi.fn() }));
  vi.stubGlobal(
    'AudioContext',
    class {
      state = 'running';
      sampleRate = 48000;
      createMediaStreamSource = source;
      createAnalyser = () => analyser;
      resume = async () => {};
      close = close;
    },
  );
  function player(tag: 'audio' | 'video', url = 'blob:fixture') {
    const node = document.createElement(tag);
    Object.defineProperties(node, { currentSrc: { value: url }, paused: { value: false } });
    node.setAttribute('data-visualizer-source', '');
    document.body.append(node);
    node.dispatchEvent(new Event('playing'));
    return node;
  }
  const v = new Visualizer(playbackSource, 'sample');
  v.enabled = true;
  v.update(true);
  return {
    v,
    player,
    capture,
    connect,
    close,
    analyse,
    analyser,
    audio,
    stop,
    tone: (value: number) => {
      bin = value;
    },
  };
}

it('observes one approved card, excludes unrelated speech and never routes a second audio output', async () => {
  const { v, player, capture, connect, close, analyse, analyser, audio, stop, tone } = fixture();
  await vi.advanceTimersByTimeAsync(60);
  const speech = document.createElement('audio');
  document.body.append(speech);
  speech.dispatchEvent(new Event('playing'));
  player('video');
  player('audio', 'https://invalid.example/');
  expect(capture).not.toHaveBeenCalled();
  expect(v.active).toBe(false);
  const first = player('audio');
  const next = player('audio');
  await vi.advanceTimersByTimeAsync(60);
  expect(v.active).toBe(true);
  expect(capture).toHaveBeenCalledOnce();
  expect(connect).toHaveBeenCalledExactlyOnceWith(analyser);
  expect(Math.max(...analyse.mock.calls[0][0])).toBe(0);
  for (const [index, bin] of [4, 21, 64, 300].entries()) {
    tone(bin);
    await vi.advanceTimersByTimeAsync(600);
    expect(v.bands[index]).toBeGreaterThan(0.9);
    expect(v.bands.filter((x) => x > 0.02)).toHaveLength(1);
  }
  tone(0);
  await vi.advanceTimersByTimeAsync(1500);
  expect(v.bands).toEqual([0, 0, 0, 0]);
  first.remove();
  await vi.advanceTimersByTimeAsync(80);
  expect(stop).toHaveBeenCalledOnce();
  expect(capture).toHaveBeenCalledTimes(2);
  next.muted = true;
  await vi.advanceTimersByTimeAsync(60);
  expect(v.active).toBe(false);
  expect(stop).toHaveBeenCalledTimes(2);
  v.update(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(close).toHaveBeenCalledOnce();
  v.update(true);
  player('audio');
  await vi.advanceTimersByTimeAsync(60);
  audio.dispatchEvent(new Event('ended'));
  await vi.advanceTimersByTimeAsync(60);
  expect(v.failed).toBe(true);
  expect(v.enabled).toBe(false);
  const calls = analyse.mock.calls.length;
  player('audio');
  await vi.advanceTimersByTimeAsync(1000);
  expect(analyse).toHaveBeenCalledTimes(calls);
  v.dispose();
});

it('stops analysis on source change, revokes opt-in and avoids restarting on late media events', async () => {
  const { v, player, stop, capture } = fixture();
  player('audio');
  await vi.advanceTimersByTimeAsync(60);
  expect(v.active).toBe(true);
  v.media = 'video';
  player('video');
  await vi.advanceTimersByTimeAsync(60);
  expect(stop).toHaveBeenCalledOnce();
  expect(v.enabled).toBe(false);
  expect(capture).toHaveBeenCalledOnce();
  v.enabled = true;
  await vi.advanceTimersByTimeAsync(60);
  expect(capture).toHaveBeenCalledTimes(2);
  v.dispose();
  expect(stop).toHaveBeenCalledTimes(2);
});

it('waits for WebView2 to attach the audio track after capture starts', async () => {
  const { v, player, capture, audio, connect } = fixture();
  let attached = false;
  capture.mockReturnValueOnce({
    getTracks: () => (attached ? [audio] : []),
    getAudioTracks: () => (attached ? [audio] : []),
    getVideoTracks: () => [],
  });
  player('audio');
  await vi.advanceTimersByTimeAsync(150);
  expect(v.enabled).toBe(true);
  expect(connect).not.toHaveBeenCalled();
  attached = true;
  await vi.advanceTimersByTimeAsync(120);
  expect(v.active).toBe(true);
  expect(connect).toHaveBeenCalledOnce();
  v.dispose();
});
