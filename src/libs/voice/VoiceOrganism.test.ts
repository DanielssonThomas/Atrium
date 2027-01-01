// @vitest-environment jsdom
import { flushSync } from 'svelte';
import { expect, it, vi } from 'vitest';

import {
  reopen,
  track,
  access,
  audio,
  devices,
  pcm,
  engine,
  draft,
  voice,
  speak,
  cancel,
  voices,
  click,
  settle,
} from './voice.fixture';
it('keeps test hits out of the composer and closes the microphone when leaving voice settings', async () => {
  click('Start detector test');
  await settle();
  expect(voice.mic.monitoring).toBe(true);
  audio();
  await settle();
  expect(voice.wake?.hits).toBe(1);
  expect(voice.recording).toBe(false);
  expect(draft).not.toHaveBeenCalled();
  await reopen();
  expect(voice.mic.monitoring).toBe(false);
  expect(voice.wake?.enabled).toBe(false);
});
it('turns a keyword into one editable local draft and disarms immediately on mute', async () => {
  click('Enable wake');
  await settle();
  expect(voice.mic.monitoring).toBe(true);
  audio();
  await settle();
  expect(voice.recording).toBe(true);
  expect(draft).not.toHaveBeenCalled();
  expect(access).toHaveBeenCalledOnce();
  audio();
  click('Finish');
  await settle();
  expect(draft).toHaveBeenCalledExactlyOnceWith('draft');
  expect(pcm).toHaveLength(4);
  expect(voice.mic.monitoring).toBe(true);
  click('Mute');
  expect(voice.mic.monitoring).toBe(false);
  expect(voice.wake?.enabled).toBe(false);
  click('Unmute');
  expect(voice.mic.monitoring).toBe(false);
});
it('uses the exact input only on request, captures mono i16 and inserts once after stop', async () => {
  await settle();
  expect(access).not.toHaveBeenCalled();
  const select = document.querySelector('select');
  if (!select) throw new Error('Missing input selector');
  select.value = 'usb';
  select.dispatchEvent(new Event('change', { bubbles: true }));
  click('Record');
  expect(voice.listening).toBe(false);
  await settle();
  expect(access.mock.calls[0][0].audio).toMatchObject({ deviceId: { exact: 'usb' } });
  audio();
  expect(voice.listening).toBe(true);
  expect(voice.level).toBeGreaterThan(0);
  flushSync();
  click('Finish');
  expect(track.stop).toHaveBeenCalledOnce();
  await settle();
  expect(engine.transcribe).toHaveBeenCalledOnce();
  expect(pcm).toEqual([24575, -32768, 32767, 0]);
  expect(engine.transcribe.mock.calls[0][0]).toEqual([0, 0, 0, 0]);
  expect(draft).toHaveBeenCalledExactlyOnceWith('draft');
  expect(voice.listening).toBe(false);
});
it('closes a late stream after mute and discards a pending transcript on loss', async () => {
  voice.toggle();
  voice.setMuted(true);
  await settle();
  expect(track.stop).toHaveBeenCalledOnce();
  voice.setMuted(false);
  voice.toggle();
  await settle();
  audio();
  let finish!: (s: string) => void;
  engine.transcribe.mockReturnValueOnce(
    new Promise<string>((resolve) => {
      finish = resolve;
    }),
  );
  voice.toggle();
  await settle();
  vi.spyOn(devices, 'enumerateDevices').mockResolvedValueOnce([]);
  devices.dispatchEvent(new Event('devicechange'));
  await settle();
  finish('stale');
  await settle();
  expect(draft).not.toHaveBeenCalled();
  expect(voice.message).toMatch(/lost/i);
});
it('flushes immediately on hardware mute without restarting', async () => {
  voice.toggle();
  await settle();
  audio();
  track.dispatchEvent(new Event('mute'));
  track.dispatchEvent(new Event('unmute'));
  expect(track.stop).toHaveBeenCalledOnce();
  expect(voice.listening).toBe(false);
  expect(engine.transcribe).not.toHaveBeenCalled();
});
it('finishes after 30 seconds', async () => {
  voice.toggle();
  await settle();
  audio();
  await vi.advanceTimersByTimeAsync(30000);
  expect(track.stop).toHaveBeenCalledOnce();
  expect(draft).toHaveBeenCalledOnce();
});
it('previews the selected local voice with no connection or microphone', async () => {
  voices.push({ localService: true, name: 'Preview', voiceURI: 'preview', lang: 'en-US' });
  try {
    speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    await settle();
    click('Test voice');
    expect(speak.mock.calls[0][0].voice.name).toBe('Preview');
    expect(access).not.toHaveBeenCalled();
    click('Stop playback');
    expect(voice.speaking).toBe(false);
  } finally {
    voices.pop();
  }
});
it('refuses remote speech and ignores interrupted queued callbacks', async () => {
  voice.read('Private');
  expect(speak).not.toHaveBeenCalled();
  voices.push({ localService: true, name: 'Local', voiceURI: 'local', lang: 'en-US' });
  speechSynthesis.dispatchEvent(new Event('voiceschanged'));
  await settle();
  click('Read latest');
  const utterance = speak.mock.calls[0][0];
  expect(utterance.text).toBe('Latest answer');
  expect(utterance.voice.name).toBe('Local');
  expect(voice.talking).toBe(false);
  utterance.onstart();
  expect(voice.talking).toBe(true);
  voice.setMuted(true);
  utterance.onstart?.();
  expect(cancel).toHaveBeenCalled();
  expect(voice.talking).toBe(false);
});

it('does not send PCM captured before a device failure at finish', async () => {
  voice.toggle();
  await settle();
  audio();
  track.readyState = 'ended';
  voice.toggle();
  await settle();
  track.readyState = 'live';
  expect(engine.transcribe).not.toHaveBeenCalled();
  expect(voice.message).toMatch(/lost/i);
});

it('recovers from denied access without opening another track', async () => {
  access.mockRejectedValueOnce(new Error());
  voice.toggle();
  await settle();
  expect(voice.message).toMatch(/microphone unavailable/i);
  expect(voice.pending).toBe(false);
  expect(engine.prepare).not.toHaveBeenCalled();
  expect(access).toHaveBeenCalledOnce();
});

it('keeps passive detector frames and silent worker replies outside voice activity', async () => {
  voice.resources.timeout(5);
  click('Record');
  await settle();
  audio();
  click('Finish');
  await settle();
  expect(voice.resources.state).toBe('Ready');
  click('Start detector test');
  await settle();
  await vi.advanceTimersByTimeAsync(4000);
  audio();
  voice.reader()('worker update');
  await settle();
  expect(voice.listening).toBe(false);
  expect(voice.talking).toBe(false);
  expect(engine.release).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1000);
  expect(engine.release).toHaveBeenCalledOnce();
  expect(voice.resources.state).toBe('Released');
});

it('reports the selected local voice as unavailable when another voice is installed', async () => {
  voices.push({ localService: true, name: 'Other', voiceURI: 'other', lang: 'en-US' });
  try {
    voice.preferences.selectVoice('missing');
    speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    await settle();
    expect(document.body.textContent).toMatch(/Playback\s*· Unavailable/);
    click('Read latest');
    expect(speak).not.toHaveBeenCalled();
    expect(voice.message).toBe('');
  } finally {
    voices.pop();
  }
});
