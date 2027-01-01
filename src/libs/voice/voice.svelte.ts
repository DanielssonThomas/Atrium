import { Microphone } from './microphone.svelte';
import { audioPreferences } from './preferences.svelte';
import { Wake, type WakeConfig } from '../wake';
import { Speech, type Observer } from './speech.svelte';
import { Resources, type VoiceEngine } from './resources.svelte';

// A window keeps this switch while replacing profile-specific capture and playback.
export class AudioGate {
  muted = $state(false);
}
export class Voice {
  get muted() {
    return this.gate.muted;
  }
  autoRead = $state(false);
  message = $state('');
  transcribing = $state(false);
  readonly resources: Resources;
  readonly mic = new Microphone(
    () => this.stop('Microphone lost. Select the input and record again.'),
    () => this.toggle(),
  );
  readonly speech = new Speech((message) => this.complete(message));
  private generation = 0;
  private disposed = false;
  private busy = $state(false);
  readonly wake?: Wake;
  readonly preferences: ReturnType<typeof audioPreferences>;
  private pendingSamples?: number[];

  constructor(
    private engine: VoiceEngine,
    private draft: (text: string) => void,
    private gate = new AudioGate(),
    wake?: WakeConfig,
  ) {
    this.preferences = audioPreferences(wake?.profile ?? 'atrium', this.mic, this.speech);
    if (!this.preferences.silent) this.speech.enable();
    this.resources = new Resources(engine);
    if (wake)
      this.wake = new Wake(
        wake,
        this.mic,
        () => !this.disposed && !this.muted && !this.busy,
        () => {
          if (this.disposed || this.muted || !this.mic.monitoring) return this.stop();
          this.generation++;
          this.message = '';
          this.busy = true;
          this.resources.begin();
          this.mic.beginRequest();
        },
      );
    window.addEventListener('pageshow', this.resume);
    window.addEventListener('focus', this.resume);
    document.addEventListener('visibilitychange', this.resume);
    window.addEventListener('pagehide', this.dispose);
  }
  private resume = () => this.resources.resume();

  get listening() {
    return this.mic.listening;
  }
  get talking() {
    return this.speech.talking;
  }
  get level() {
    return this.mic.level;
  }
  get recording() {
    return this.mic.recording;
  }
  get pending() {
    return this.mic.pending;
  }
  get speaking() {
    return this.speech.queued;
  }

  get canSpeak() {
    return !this.disposed && !this.muted && !this.preferences.silent;
  }
  setSilent(value: boolean) {
    this.preferences.setSilent(value);
    this.autoRead = false;
    if (!value) return this.speech.enable();
    const queued = this.speaking;
    this.speech.dispose();
    if (queued) this.complete('');
  }

  setMuted(muted: boolean) {
    this.gate.muted = muted;
    if (muted) this.stop();
  }

  toggle() {
    if (this.disposed || this.muted || this.transcribing) return;
    if (this.recording) {
      if (!this.mic.live) return this.stop('Microphone lost. Select the input and record again.');
      const samples = this.mic.close();
      if (samples.length) void this.transcribe(samples);
      else this.complete('No samples captured. Record again or type.');
      return;
    }
    if (this.pending) return this.stop();
    this.start();
    const generation = this.generation;
    this.mic.open().catch(() => {
      if (generation === this.generation)
        this.stop('Microphone unavailable. Check access and input or type instead.');
    });
  }

  private async transcribe(samples: number[]) {
    const generation = this.generation;
    this.transcribing = true;
    this.pendingSamples = samples;
    try {
      await this.resources.ready();
      if (generation !== this.generation) return;
      if (this.resources.state !== 'Ready') throw new Error('Unavailable');
      const text = (await this.engine.transcribe(samples, this.resources.recognizer)).trim();
      if (generation !== this.generation) return;
      if (text) this.draft(text);
      this.complete(text ? 'Review your draft before sending.' : 'No speech recognized. Try again or type.');
    } catch {
      if (generation === this.generation) this.complete('Local transcription failed. Try again or type.');
    } finally {
      samples.fill(0);
      if (this.pendingSamples === samples) this.pendingSamples = undefined;
    }
  }

  reader() {
    const generation = this.generation;
    const { outputEpoch } = this.preferences;
    const optedIn = this.autoRead && this.canSpeak && !this.busy && !document.hidden;
    return (reply?: string) => {
      if (!reply || !optedIn || !this.autoRead || this.busy || document.hidden) return;
      if (outputEpoch === this.preferences.outputEpoch && generation === this.generation) this.read(reply);
    };
  }

  read(text: string, observe?: Observer) {
    if (!this.canSpeak) return observe?.('interrupted');
    this.start();
    if (observe) this.speech.read(text, observe);
    else this.speech.read(text);
  }

  private start() {
    this.wake?.pause();
    this.reset();
    this.resources.begin();
    this.busy = true;
  }

  stop(message = '') {
    this.wake?.disable();
    this.reset(message);
  }

  private reset(message = '') {
    ++this.generation;
    this.mic.close().fill(0);
    this.pendingSamples?.fill(0);
    this.pendingSamples = undefined;
    this.speech.stop();
    this.complete(message, false);
  }

  private complete(message: string, resume = true) {
    this.mic.forget();
    this.transcribing = false;
    this.message = message;
    if (this.busy) this.resources.end();
    this.busy = false;
    if (resume) void this.wake?.resume();
  }

  dispose = () => {
    this.disposed = true;
    this.stop();
    this.mic.dispose();
    this.speech.dispose();
    this.resources.dispose();
    window.removeEventListener('pageshow', this.resume);
    window.removeEventListener('focus', this.resume);
    document.removeEventListener('visibilitychange', this.resume);
    window.removeEventListener('pagehide', this.dispose);
  };
}
