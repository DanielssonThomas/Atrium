import type { Recognizer } from '../native';

export type VoiceEngine = {
  prepare(recognizer: Recognizer): Promise<number | null | void>;
  transcribe(samples: number[], recognizer: Recognizer): Promise<string>;
  release(): Promise<void>;
};

export const modes = ['Efficient', 'Balanced', 'Responsive'] as const;
type Mode = (typeof modes)[number];
const key = 'atrium.voice.resources';
export const defaultSeconds = 120;

function valid(seconds: number) {
  return Number.isInteger(seconds) && seconds > 0 && seconds <= 2147483;
}

// Profiles share the native recognizer. An old release must finish before the
// next profile prepares the same engine, including during an in-flight load.
type Engine = Pick<VoiceEngine, 'prepare' | 'release'>;
const queues = new WeakMap<Engine, Promise<void>>();

export class Resources {
  recognizer = $state<Recognizer>('Tiny');
  private loaded?: Recognizer;
  mode = $state<Mode>('Balanced');
  seconds = $state(defaultSeconds);
  state = $state('Released');
  loadBytes = $state<number | null>(null);
  lastRelease = $state('');
  saved = $state(true);
  private busy = $state(false);
  private disposed = false;
  private timer?: ReturnType<typeof setTimeout>;
  private idle = performance.now();
  private wall = Date.now();
  private policy = 0;

  constructor(private engine: Engine) {
    try {
      const prefs = JSON.parse(localStorage.getItem(key) ?? '{}');
      if (prefs.recognizer === 'Base') this.recognizer = 'Base';
      if (valid(prefs.seconds)) this.seconds = prefs.seconds;
      if (modes.includes(prefs.mode)) this.mode = prefs.mode;
    } catch {
      this.saved = false;
    }
    this.schedule();
  }

  private enqueue(run: () => Promise<void>) {
    const pending = (queues.get(this.engine) ?? Promise.resolve()).then(run);
    queues.set(this.engine, pending);
    return pending;
  }

  select(mode: Mode) {
    this.mode = mode;
    this.save();
  }

  get canChange() {
    return !this.busy && !this.disposed && this.state !== 'Loading' && this.state !== 'Releasing';
  }

  changeRecognizer(choice: Recognizer) {
    if (!this.canChange) return false;
    if (this.recognizer === choice) return true;
    this.recognizer = choice;
    this.save(true);
    return true;
  }

  timeout(seconds: number) {
    if (!valid(seconds)) return false;
    this.seconds = seconds;
    this.save();
    return true;
  }

  private save(replace = false) {
    ++this.policy;
    if (replace) this.release(true);
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ mode: this.mode, seconds: this.seconds, recognizer: this.recognizer }),
      );
      this.saved = true;
    } catch {
      this.saved = false;
    }
    this.resume();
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
    return this.enqueue(async () => {
      if (this.disposed || (!this.busy && this.mode !== 'Responsive')) return;
      if (this.state !== 'Ready' || this.loaded !== this.recognizer) {
        this.loadBytes = null;
        this.state = 'Loading';
        try {
          const choice = this.recognizer;
          this.loadBytes = (await this.engine.prepare(choice)) ?? null;
          this.loaded = choice;
          this.state = 'Ready';
        } catch {
          this.state = 'Unavailable';
        }
      }
    });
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

  private release(replacing = false) {
    const policy = this.policy;
    if (replacing && this.state !== 'Released') this.state = 'Releasing';
    void this.enqueue(async () => {
      if ((!replacing && policy !== this.policy) || this.state === 'Released') return;
      this.state = 'Releasing';
      try {
        await this.engine.release();
        this.loaded = undefined;
        this.loadBytes = null;
        this.state = 'Released';
        this.lastRelease = 'Confirmed';
      } catch {
        this.state = 'Release failed';
        this.lastRelease = 'Failed';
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
