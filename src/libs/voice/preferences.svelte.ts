import type { Microphone } from './microphone.svelte';
import { normalizePlayback, type Playback } from './playback';
import type { Speech } from './speech.svelte';

// A profile owns its own explicit device choices; restoring them never starts audio.
export function audioPreferences(
  profile: string,
  mic: Pick<Microphone, 'selected'>,
  speech: Pick<Speech, 'selected'> & { playback?: Playback },
) {
  const key = `atrium.voice.preferences.${encodeURIComponent(profile)}`;
  speech.playback = normalizePlayback();
  let outputEpoch = 0;
  let silent = $state(false);
  let saved = $state(true);
  let input: string | undefined;
  let voice: string | undefined;
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      const prefs: unknown = JSON.parse(raw);
      if (!prefs || typeof prefs !== 'object') throw new Error('Invalid preferences');
      const record = prefs as Record<string, unknown>;
      silent = record.silent === true;
      if (record.input !== undefined && typeof record.input !== 'string') throw new Error('Invalid input');
      if (record.voice !== undefined && typeof record.voice !== 'string') throw new Error('Invalid voice');
      speech.playback = normalizePlayback(record.playback);
      input = record.input as string | undefined;
      voice = record.voice as string | undefined;
      if (input !== undefined) mic.selected = input;
      if (voice !== undefined) speech.selected = voice;
    }
  } catch {
    saved = false;
    silent = true;
  }

  function save() {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ version: 1, silent, input, voice, playback: speech.playback }),
      );
      saved = true;
    } catch {
      saved = false;
    }
  }

  return {
    get outputEpoch() {
      return outputEpoch;
    },
    get silent() {
      return silent;
    },
    setSilent(value: boolean) {
      outputEpoch++;
      silent = value;
      save();
    },
    get playback() {
      return speech.playback ?? normalizePlayback();
    },
    setPlayback(value: Playback) {
      speech.playback = normalizePlayback(value);
      save();
    },
    get saved() {
      return saved;
    },
    selectInput(value: string) {
      input = mic.selected = value;
      save();
    },
    selectVoice(value: string) {
      voice = speech.selected = value;
      save();
    },
  };
}
