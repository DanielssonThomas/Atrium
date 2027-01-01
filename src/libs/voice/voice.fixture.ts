// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { Voice } from './voice.svelte';
import VoiceOrganism from './VoiceOrganism.svelte';

const track = Object.assign(new EventTarget(), {
  stop: vi.fn(),
  readyState: 'live',
  muted: false,
  getSettings: () => ({ deviceId: 'usb' }),
});
const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
const access = vi.fn(async (_: MediaStreamConstraints) => stream);
const processor = {
  connect: vi.fn(),
  disconnect: vi.fn(),
  onaudioprocess: null as null | ((event: unknown) => void),
};
function audio() {
  processor.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array([0.75, -1, 1, 0]) } });
}
const devices = Object.assign(new EventTarget(), {
  getUserMedia: access,
  enumerateDevices: async () => [{ deviceId: 'usb', kind: 'audioinput', label: 'USB' }],
});
let pcm: number[];
const engine = {
  prepare: vi.fn(async () => {}),
  release: vi.fn(async () => {}),
  transcribe: vi.fn(async (samples: number[]) => {
    pcm = samples.slice();
    return ' draft ';
  }),
};
const draft = vi.fn();
let voice: Voice;
let component: ReturnType<typeof mount>;
const speak = vi.fn();
const cancel = vi.fn();
const voices = [{ localService: false, name: 'Cloud', voiceURI: 'cloud', lang: 'en-US' }];
beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal('navigator', { mediaDevices: devices });
  vi.stubGlobal(
    'AudioContext',
    class {
      sampleRate = 16000;
      createMediaStreamSource() {
        return { connect: vi.fn(), disconnect: vi.fn() };
      }
      createScriptProcessor() {
        return processor;
      }
      async resume() {}
      async close() {}
    },
  );
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(public text: string) {}
    },
  );
  vi.stubGlobal(
    'speechSynthesis',
    Object.assign(new EventTarget(), { speak, cancel, getVoices: () => [...voices] }),
  );
  voice = new Voice(engine, draft, undefined, {
    profile: 'atrium',
    name: 'Atrium',
    engine: {
      start: vi.fn(),
      stop: vi.fn(async () => {}),
      frame: vi.fn(async () => 2000),
      reveal: vi.fn(async () => {}),
    },
  });
  component = mount(VoiceOrganism, { target: document.body, props: { voice, latest: 'Latest answer' } });
  flushSync();
});
afterEach(() => {
  unmount(component);
  voice.dispose();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
function click(label: string) {
  const found = [...document.querySelectorAll('button')].find((btn) => btn.textContent?.trim() === label);
  if (!found) throw new Error(`Missing ${label}`);
  found.click();
  flushSync();
}
const settle = () => vi.advanceTimersByTimeAsync(0);
export async function reopen() {
  await unmount(component);
  component = mount(VoiceOrganism, { target: document.body, props: { voice, latest: '' } });
}
export { track, access, audio, devices, pcm, engine, draft, voice, speak, cancel, voices, click, settle };
