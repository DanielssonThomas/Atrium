import { rate, Utterance } from './capture/utterance';

type Monitor = (samples: number[]) => void;

export class Microphone {
  devices = $state<MediaDeviceInfo[]>([]);
  selected = $state('');
  pending = $state(false);
  listening = $state(false);
  level = $state(0);
  private stream?: MediaStream;
  private track?: MediaStreamTrack;
  private context?: AudioContext;
  private processor?: ScriptProcessorNode;
  private capture = $state.raw<Utterance>();
  private onFrame = $state.raw<Monitor>();
  private generation = 0;
  private inventory = 0;
  private active = '';

  constructor(
    private lost: () => void,
    private finish: () => void,
  ) {
    navigator.mediaDevices?.addEventListener('devicechange', this.refresh);
    void this.refresh();
  }

  private refresh = async () => {
    const id = ++this.inventory;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      if (id !== this.inventory) return;
      this.devices = devices.filter((d) => d.kind === 'audioinput' && d.deviceId);
      if (this.active && !this.devices.some((d) => d.deviceId === this.active)) this.lost();
    } catch {
      if (id === this.inventory && this.active) this.lost();
    }
  };

  get live() {
    return this.track?.readyState === 'live' && !this.track.muted;
  }

  get deviceId() {
    return this.active;
  }

  get monitoring() {
    return !!this.onFrame;
  }

  get recording() {
    return !!this.capture;
  }

  open() {
    return this.connect();
  }

  monitor(onFrame: Monitor) {
    return this.connect(onFrame);
  }

  beginRequest() {
    if (!this.monitoring) return;
    if (!this.live) return this.lost();
    this.onFrame = undefined;
    this.capture = new Utterance(true, this.finish);
  }

  private async connect(onFrame?: Monitor) {
    if (this.pending || this.stream) throw new Error('Microphone already in use');
    this.pending = true;
    const generation = ++this.generation;
    try {
      await this.acquire(generation, onFrame);
    } catch (error) {
      if (generation !== this.generation) return;
      this.close();
      throw error;
    }
  }

  private async acquire(generation: number, onFrame?: Monitor) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: this.selected ? { exact: this.selected } : undefined,
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
      },
      video: false,
    });
    if (generation !== this.generation) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.stream = stream;
    const [track] = stream.getAudioTracks();
    this.track = track;
    this.active = track?.getSettings().deviceId ?? '';
    if (!this.live || (this.selected && this.selected !== this.active)) {
      this.lost();
      return;
    }
    if (!this.selected && this.active) this.selected = this.active;
    track.addEventListener('ended', this.lost);
    track.addEventListener('mute', this.lost);
    void this.refresh();
    const context = new AudioContext({ sampleRate: rate });
    this.context = context;
    await context.resume();
    if (generation !== this.generation) return;
    if (context.sampleRate !== rate) throw new Error('Unsupported microphone sample rate');
    this.pending = false;
    if (onFrame) this.onFrame = onFrame;
    else this.capture = new Utterance(false, this.finish);
    // Keep the output silent. One callback owns the mono PCM buffer for this turn.
    const input = context.createMediaStreamSource(stream);
    const processor = context.createScriptProcessor(1024, 1, 1);
    this.processor = processor;
    processor.onaudioprocess = (event) => {
      if (generation !== this.generation) return;
      if (!this.live) return this.lost();
      const channel = event.inputBuffer.getChannelData(0);
      const frame: number[] = [];
      let peak = 0;
      for (const sample of channel) {
        const value = Math.max(-1, Math.min(1, sample));
        peak = Math.max(peak, Math.abs(value));
        frame.push(Math.round(value * (value < 0 ? 32768 : 32767)));
      }
      this.level = peak;
      if (this.onFrame) return this.onFrame(frame);
      this.listening = true;
      this.capture?.append(frame);
    };
    input.connect(processor);
    processor.connect(context.destination);
  }

  close() {
    ++this.generation;
    this.pending = this.listening = false;
    this.onFrame = undefined;
    this.level = 0;
    this.track?.removeEventListener('ended', this.lost);
    this.track?.removeEventListener('mute', this.lost);
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.track = undefined;
    this.stream = undefined;
    if (this.processor) {
      this.processor.onaudioprocess = null;
      this.processor.disconnect();
      this.processor = undefined;
    }
    void this.context?.close().catch(() => {});
    this.context = undefined;
    const samples = this.capture?.take() ?? [];
    this.capture = undefined;
    return samples;
  }

  forget() {
    this.active = '';
  }

  dispose() {
    ++this.inventory;
    navigator.mediaDevices?.removeEventListener('devicechange', this.refresh);
  }
}
