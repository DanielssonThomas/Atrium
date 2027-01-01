export type VoiceEngine = {
  prepare(): Promise<void>;
  transcribe(samples: number[]): Promise<string>;
  release(): Promise<void>;
};

export const modes = ['Efficient', 'Balanced', 'Responsive'] as const;
type Mode = (typeof modes)[number];
const key = 'atrium.voice.resources';
export const defaultSeconds = 120;

function valid(seconds: number) {
  return Number.isInteger(seconds) && seconds > 0 && seconds <= 2147483;
}

// Recognition owns weights. System speech is acquired per utterance by the OS.
export class Resources {
  mode = $state<Mode>('Balanced');
  seconds = $state(defaultSeconds);
  state = $state('Released');
  saved = $state(true);
  private busy = false;
  private disposed = false;
  private timer?: ReturnType<typeof setTimeout>;
  private idle = performance.now();
  private wall = Date.now();
  private queue = Promise.resolve();
  private policy = 0;

  constructor(private engine: Pick<VoiceEngine, 'prepare' | 'release'>) {
    try {
      const prefs = JSON.parse(localStorage.getItem(key) ?? '{}');
      if (valid(prefs.seconds)) this.seconds = prefs.seconds;
      if (modes.includes(prefs.mode)) this.mode = prefs.mode;
    } catch {
      this.saved = false;
    }
    this.schedule();
  }

  select(mode: Mode) {
    this.mode = mode;
    this.save();
  }

  timeout(seconds: number) {
    if (!valid(seconds)) return false;
    this.seconds = seconds;
    this.save();
    return true;
  }

  private save() {
    ++this.policy;
    try {
      localStorage.setItem(key, JSON.stringify({ mode: this.mode, seconds: this.seconds }));
      this.saved = true;
    } catch {
      this.saved = false;
    }
    this.schedule();
  }

  begin() {
    this.resume();
    this.busy = true;
    clearTimeout(this.timer);
  }

  end() {
    this.busy = false;
    this.idle = performance.now();
    this.wall = Date.now();
    this.schedule();
  }

  resume() {
    // performance.now can pause over sleep. Include sleep without extending idle on clock rollback.
    this.idle = Math.min(this.idle, performance.now() - (Date.now() - this.wall));
    this.schedule();
  }

  ready() {
    this.queue = this.queue.then(async () => {
      if (this.disposed || (!this.busy && this.mode !== 'Responsive')) return;
      if (this.state !== 'Ready') {
        this.state = 'Loading';
        try {
          await this.engine.prepare();
          this.state = 'Ready';
        } catch {
          this.state = 'Unavailable';
        }
      }
    });
    return this.queue;
  }

  private schedule() {
    clearTimeout(this.timer);
    if (this.disposed || this.busy) return;
    if (this.mode === 'Responsive') {
      if (this.state !== 'Ready' && this.state !== 'Loading') void this.ready();
      return;
    }
    const remaining = this.seconds * 1000 - (performance.now() - this.idle);
    if (this.state === 'Released' && this.mode === 'Balanced') return;
    if (this.mode === 'Balanced' && remaining > 0) {
      this.timer = setTimeout(() => this.schedule(), Math.ceil(remaining));
    } else {
      this.release();
    }
  }

  private release() {
    const policy = this.policy;
    this.queue = this.queue.then(async () => {
      if (policy !== this.policy || this.state === 'Released') return;
      this.state = 'Releasing';
      try {
        await this.engine.release();
        this.state = 'Released';
      } catch {
        this.state = 'Release failed';
      }
    });
  }

  retry() {
    if (this.busy) return;
    if (this.state === 'Release failed') this.release();
    if (this.mode === 'Responsive') void this.ready();
    else if (this.state === 'Unavailable') this.release();
  }

  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    this.release();
  }
}
