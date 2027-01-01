// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { Speech } from './speech.svelte';
import { Voice } from './voice.svelte';

it('speaks only fresh opted-in answers and abandons a pending read across mute', () => {
  const voice = new Voice({ prepare: vi.fn(), release: vi.fn(), transcribe: vi.fn() }, vi.fn());
  const speak = vi.spyOn(voice.speech, 'read').mockImplementation(() => {});
  const visible = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  try {
    voice.reader()('silent');
    voice.autoRead = true;
    const interrupted = voice.reader();
    voice.setMuted(true);
    voice.setMuted(false);
    interrupted('old');
    expect(speak).not.toHaveBeenCalled();
    const current = voice.reader();
    current('new');
    current('replayed');
    expect(speak).toHaveBeenCalledExactlyOnceWith('new');
  } finally {
    visible.mockRestore();
    voice.dispose();
  }
});

it('stops active playback on output loss and ignores its late end', () => {
  const voices: SpeechSynthesisVoice[] = [];
  const speak = vi.fn();
  const devices = new EventTarget();
  vi.stubGlobal('navigator', { mediaDevices: devices });
  vi.stubGlobal(
    'speechSynthesis',
    Object.assign(new EventTarget(), { speak, cancel: vi.fn(), getVoices: () => voices }),
  );
  vi.stubGlobal('SpeechSynthesisUtterance', class {});
  const voice = new Speech(vi.fn());
  voice.enable();
  try {
    voices.push({ default: true, localService: true, name: 'Local', voiceURI: 'local', lang: 'en-US' });
    speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    expect(speak).not.toHaveBeenCalled();
    voice.read('First');
    const first = speak.mock.calls[0][0];
    expect(voice.queued).toBe(true);
    expect(voice.talking).toBe(false);
    first.onstart();
    voice.playback = { rate: 1.2, pitch: 0.8, volume: 0.6 };
    expect(first).toMatchObject({ rate: 1, pitch: 1, volume: 1 });
    expect(speak).toHaveBeenCalledTimes(1);
    expect(voice.talking).toBe(true);
    devices.dispatchEvent(new Event('devicechange'));
    expect(voice.talking).toBe(false);
    expect(voice.lastPlayback).toBe('Interrupted');
    voice.read('Second');
    const second = speak.mock.calls[1][0];
    expect(second).toMatchObject(voice.playback);
    second.onstart();
    first.onend();
    expect(voice.talking).toBe(true);
    second.onend();
    expect(voice.talking).toBe(false);
    expect(voice.lastPlayback).toBe('Finished');
  } finally {
    voice.dispose();
    vi.unstubAllGlobals();
  }
});
