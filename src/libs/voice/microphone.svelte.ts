const rate = 16000;
const seconds = 30;

export class Microphone {
  devices = $state<MediaDeviceInfo[]>([]);
  selected = $state('');
  pending = $state(false);
  recording = $state(false);
  listening = $state(false);
  level = $state(0);
  private stream?: MediaStream;
  private track?: MediaStreamTrack;
  private context?: AudioContext;
  private processor?: ScriptProcessorNode;
  private samples: number[] = [];
  private generation = 0;
  private inventory = 0;
  private timer?: ReturnType<typeof setTimeout>;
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

  async open() {
    this.pending = true;
    const generation = ++this.generation;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: this.selected ? { exact: this.selected } : undefined,
        channelCount: 1,
        echoCancellation: true,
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
    this.active = track.getSettings().deviceId ?? '';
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
    this.timer = setTimeout(this.finish, seconds * 1000);
    await context.resume();
    if (generation !== this.generation) return;
    if (context.sampleRate !== rate) throw new Error('Unsupported microphone sample rate');
    this.pending = false;
    this.recording = true;
    // Keep the output silent. One callback owns the mono PCM buffer for this turn.
    const input = context.createMediaStreamSource(stream);
    const processor = context.createScriptProcessor(1024, 1, 1);
    this.processor = processor;
    processor.onaudioprocess = (event) => {
      if (generation !== this.generation) return;
      if (!this.live) return this.lost();
      const channel = event.inputBuffer.getChannelData(0);
      let peak = 0;
      for (const sample of channel) {
        const value = Math.max(-1, Math.min(1, sample));
        peak = Math.max(peak, Math.abs(value));
        this.samples.push(Math.round(value * (value < 0 ? 32768 : 32767)));
        if (this.samples.length === seconds * rate) return this.finish();
      }
      this.level = peak;
      this.listening = true;
    };
    input.connect(processor);
    processor.connect(context.destination);
  }

  close() {
    ++this.generation;
    clearTimeout(this.timer);
    this.pending = this.recording = this.listening = false;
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
    const samples = this.samples;
    this.samples = [];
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
