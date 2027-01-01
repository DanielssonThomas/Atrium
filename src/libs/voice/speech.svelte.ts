import { normalizePlayback } from './playback';

export type Observer = (event: 'start' | 'finished' | 'failed' | 'interrupted') => void;

export class Speech {
  playback = $state.raw(normalizePlayback());
  voices = $state.raw<SpeechSynthesisVoice[]>([]);
  selected = $state('');
  talking = $state(false);
  queued = $state(false);
  lastPlayback = $state('');
  private observe?: Observer;
  private current?: SpeechSynthesisUtterance;
  private synth?: SpeechSynthesis;

  constructor(private done: (message: string) => void) {}

  enable() {
    this.synth = window.speechSynthesis;
    this.synth?.addEventListener('voiceschanged', this.refresh);
    navigator.mediaDevices?.addEventListener('devicechange', this.changed);
    this.refresh();
  }

  get selectedVoice() {
    return this.voices.find((v) => v.voiceURI === this.selected);
  }

  private refresh = () => {
    this.voices = this.synth?.getVoices().filter((v) => v.localService) ?? [];
    if (!this.selected && this.voices.length) {
      this.selected = (this.voices.find((v) => v.default) ?? this.voices[0]).voiceURI;
    }
    const current = this.current;
    if (current && !this.voices.some((v) => v.voiceURI === current.voice?.voiceURI)) this.changed();
  };

  // Web Speech cannot identify the physical sink. Interrupt on any topology change.
  private changed = () => {
    if (!this.current) return;
    this.stop();
    this.done('Audio device changed. Select Read latest to retry.');
  };

  read(text: string, observe?: Observer) {
    this.refresh();
    const voice = this.selectedVoice;
    if (!this.synth || !voice || !text.trim()) {
      observe?.('failed');
      this.done(voice ? 'No answer to read.' : 'Install a local system voice or use text.');
      return;
    }
    try {
      const current = new SpeechSynthesisUtterance(text);
      this.current = current;
      this.observe = observe;
      current.voice = voice;
      current.lang = voice.lang;
      current.rate = this.playback.rate;
      current.pitch = this.playback.pitch;
      current.volume = this.playback.volume;
      current.onstart = () => {
        if (this.current !== current) return;
        this.talking = true;
        this.observe?.('start');
      };
      current.onend = () => this.finish(current, '');
      current.onerror = () => this.finish(current, 'Playback failed. Read the answer in chat.');
      this.queued = true;
      this.synth.speak(current);
    } catch {
      this.observe = undefined;
      this.stop();
      observe?.('failed');
      this.lastPlayback = 'Failed';
      this.done('Playback unavailable. Read the answer in chat.');
    }
  }

  private finish(current: SpeechSynthesisUtterance, message: string) {
    if (this.current !== current) return;
    this.current = undefined;
    this.queued = this.talking = false;
    this.lastPlayback = message ? 'Failed' : 'Finished';
    const observe = this.observe;
    this.observe = undefined;
    this.done(message);
    observe?.(message ? 'failed' : 'finished');
  }

  stop() {
    if (!this.current) return;
    this.current = undefined;
    this.queued = this.talking = false;
    this.lastPlayback = 'Interrupted';
    const observe = this.observe;
    this.observe = undefined;
    try {
      this.synth?.cancel();
    } catch {
      this.done('Playback cancellation failed. Check the system output.');
    }
    observe?.('interrupted');
  }

  dispose() {
    this.stop();
    this.synth?.removeEventListener('voiceschanged', this.refresh);
    navigator.mediaDevices?.removeEventListener('devicechange', this.changed);
    this.synth = undefined;
    this.voices = [];
  }
}
