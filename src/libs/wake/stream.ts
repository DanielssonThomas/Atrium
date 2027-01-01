import type { Services } from '../native';

// Serialize inference and cap pending audio to 256 ms, even if the native worker stalls.
export class Stream {
  readonly id = crypto.randomUUID();
  private queue: number[][] = [];
  private recent: number[] = [];
  private closed = false;
  constructor(
    private engine: Services['wake'],
    private match: (peak: number) => void,
    private lost: () => void,
  ) {}

  async start(phrase: string) {
    await this.engine.start(this.id, phrase);
    if (this.closed) this.release();
  }
  push = (frame: number[]) => {
    if (this.closed || this.queue.length >= 5) {
      frame.fill(0);
      if (!this.closed) this.lost();
      return;
    }
    this.queue.push(frame);
    if (this.queue.length === 1) void this.process();
  };
  private async process() {
    try {
      while (!this.closed && this.queue.length) {
        const frame = this.queue[0];
        const rms = Math.sqrt(frame.reduce((n, s) => n + s * s, 0) / frame.length);
        this.recent.push(rms);
        if (this.recent.length > 25) this.recent.shift();
        const hit = await this.engine.frame(this.id, frame);
        frame.fill(0);
        this.queue.shift();
        if (hit && !this.closed) this.match(Math.max(...this.recent));
      }
    } catch {
      if (!this.closed) this.lost();
    }
  }
  close() {
    this.closed = true;
    for (const frame of this.queue) frame.fill(0);
    this.queue = [];
    this.recent = [];
    this.release();
  }
  private release() {
    void this.engine.stop(this.id).catch(() => {});
  }
}
