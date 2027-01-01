// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { audioPreferences } from './preferences.svelte';

beforeEach(() => localStorage.clear());

it('restores explicit choices by profile without starting audio or replacing missing choices', () => {
  const mic = { selected: '' };
  const speech = { selected: 'default' };
  const prefs = audioPreferences('one', mic, speech);
  prefs.selectInput('missing-mic');
  prefs.selectVoice('missing-voice');
  const other = { selected: '' };
  audioPreferences('two', other, { selected: 'default' }).selectInput('other-mic');
  const restoredMic = { selected: '' };
  const restoredSpeech = { selected: 'default' };
  const restored = audioPreferences('one', restoredMic, restoredSpeech);
  expect([restoredMic.selected, restoredSpeech.selected, restored.saved]).toEqual([
    'missing-mic',
    'missing-voice',
    true,
  ]);
  expect(other.selected).toBe('other-mic');
});

it('persists reset choices and handles profiles with unusual characters independently', () => {
  const mic = { selected: '' };
  const speech = { selected: '' };
  const prefs = audioPreferences('a:b', mic, speech);
  prefs.selectInput('mic');
  prefs.selectVoice('voice');
  prefs.selectInput('');
  prefs.selectVoice('');
  const nextMic = { selected: 'default' };
  const nextSpeech = { selected: 'default' };
  audioPreferences('a:b', nextMic, nextSpeech);
  expect([nextMic.selected, nextSpeech.selected]).toEqual(['', '']);
  expect(audioPreferences('a', { selected: '' }, { selected: '' }).saved).toBe(true);
});

it('reports failed reads and writes while preserving the explicit in-memory choice', () => {
  const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw Error();
  });
  const mic = { selected: '' };
  const prefs = audioPreferences('one', mic, { selected: '' });
  expect(prefs.saved).toBe(false);
  get.mockRestore();
  const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw Error();
  });
  prefs.setSilent(true);
  expect([prefs.silent, prefs.saved]).toEqual([true, false]);
  prefs.selectInput('mic');
  expect([mic.selected, prefs.saved]).toEqual(['mic', false]);
  set.mockRestore();
  prefs.selectVoice('voice');
  expect(prefs.saved).toBe(true);
  const nextMic = { selected: '' };
  expect(audioPreferences('one', nextMic, { selected: '' }).silent).toBe(true);
  expect(audioPreferences('two', { selected: '' }, { selected: '' }).silent).toBe(false);
  expect(nextMic.selected).toBe('mic');
});

it('restores tuning independently, repairs malformed fields and preserves legacy choices on reset', () => {
  const key = 'atrium.voice.preferences.one';
  localStorage.setItem(key, JSON.stringify({ input: 'mic', voice: 'local' }));
  const restore = (profile: string) => audioPreferences(profile, { selected: '' }, { selected: '' });
  const defaults = { rate: 1, pitch: 1, volume: 1 };
  const prefs = restore('one');
  expect(prefs.playback).toEqual(defaults);
  const tuned = { rate: 1.2, pitch: 0.8, volume: 0.4 };
  prefs.setPlayback(tuned);
  expect(restore('one').playback).toEqual(tuned);
  expect(restore('two').playback).toEqual(defaults);
  prefs.setPlayback(defaults);
  expect(JSON.parse(localStorage.getItem(key) ?? '{}')).toMatchObject({ input: 'mic', voice: 'local' });
  localStorage.setItem(key, JSON.stringify({ playback: { rate: '2', pitch: 100, volume: 0 } }));
  expect(restore('one').playback).toEqual(defaults);
});
