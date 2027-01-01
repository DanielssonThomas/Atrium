import type { Services } from '../native';
type Source = Services['playbackSource'];

// Map -50..-12 dBFS onto the petal range, with
// a fast attack and a slower release at the 50 ms update interval.
function envelope(rms: number, previous: number, intensity: number) {
  if (intensity === 0) return 0;
  const db = 20 * Math.log10(Math.max(0.00001, rms));
  const target = Math.min(1, Math.max(0, (db + 50) / 38) * 2 * intensity);
  const level = previous + (target - previous) * (target > previous ? 0.85 : 0.31);
  return level < 0.003 ? 0 : level;
}

export class Visualizer {
  private optedIn = $state(false);
  private strength = $state(0.5);
  private kind = $state<'audio' | 'video'>('audio');
  motion = $state(true);
  private runningTrack = $state(false);
  private connected = $state(false);
  get active() {
    return this.connected && this.runningTrack;
  }
  get available() {
    return this.source.supported?.() ?? true;
  }
  get media() {
    return this.kind;
  }
  set media(value: 'audio' | 'video') {
    if (this.disposed || value === this.kind) return;
    this.kind = value;
    this.optedIn = false;
    this.invalidate();
  }
  bands = $state<number[]>([0, 0, 0, 0]);
  failed = $state(false);
  private allowed = false;
  private disposed = false;
  private generation = 0;
  private running = false;
  private stop?: () => Promise<void>;
  private key: string;

  constructor(
    private source: Source,
    profileId: string,
  ) {
    this.key = `atrium.visualizer.intensity.${profileId}`;
    try {
      const stored = localStorage.getItem(this.key);
      const value = Number(stored);
      if (stored !== null && Number.isFinite(value) && value >= 0 && value <= 1) this.strength = value;
    } catch {
      /* Storage is optional. */
    }
  }
  get enabled() {
    return this.optedIn;
  }
  set enabled(value: boolean) {
    if (this.disposed || value === this.optedIn) return;
    this.optedIn = value && this.available;
    if (value) this.failed = false;
    this.invalidate();
  }
  get intensity() {
    return this.strength;
  }
  set intensity(value: number) {
    if (!Number.isFinite(value)) return;
    const wasSilent = this.strength === 0;
    this.strength = Math.max(0, Math.min(1, value));
    if (wasSilent !== (this.strength === 0)) this.invalidate();
    try {
      localStorage.setItem(this.key, String(this.strength));
    } catch {
      /* Storage is optional. */
    }
  }
  update(allowed: boolean) {
    if (this.disposed || this.allowed === allowed) return;
    this.allowed = allowed;
    this.invalidate();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.invalidate();
  }
  private invalidate() {
    this.generation++;
    this.connected = false;
    this.bands = [0, 0, 0, 0];
    void this.reconcile();
  }
  private async reconcile() {
    if (this.running) return;
    this.running = true;
    try {
      while (true) {
        if (this.stop) {
          const stop = this.stop;
          this.stop = undefined;
          try {
            await stop();
          } catch {
            this.failed = true;
            this.optedIn = false;
            return;
          }
        }
        if (this.disposed || !this.allowed || !this.optedIn || this.strength === 0 || this.failed) return;
        const generation = this.generation;
        try {
          this.runningTrack = true;
          const stop = await this.source.start(
            (values) => {
              if (
                generation !== this.generation ||
                !this.active ||
                values.length !== 4 ||
                !values.every(Number.isFinite)
              )
                return;
              this.bands = values.map((value, i) => envelope(value, this.bands[i], this.strength));
            },
            () => {
              if (generation !== this.generation) return;
              this.failed = true;
              this.optedIn = false;
              this.invalidate();
            },
            (running) => {
              if (generation !== this.generation) return;
              this.runningTrack = running;
              if (!running) this.bands = [0, 0, 0, 0];
            },
            this.kind,
          );
          this.stop = stop;
          if (generation === this.generation) {
            this.connected = true;
            return;
          }
        } catch {
          if (generation === this.generation) {
            this.failed = true;
            this.optedIn = false;
            this.connected = false;
            return;
          }
        }
      }
    } finally {
      this.running = false;
      if (this.stop && (!this.connected || this.disposed)) void this.reconcile();
    }
  }
}
