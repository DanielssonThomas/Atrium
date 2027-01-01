export const rate = 16000;
const maximum = 30 * rate;
const onset = 0.32 * rate;
const pause = 0.9 * rate;
const wait = 6 * rate;

// A manual turn records immediately. A wake request keeps only recent quiet
// input until speech starts. Both clocks bound capture even if callbacks stall.
export class Utterance {
  private samples: number[] = [];
  private elapsed = 0;
  private quiet = 0;
  private heard = false;
  private ended = false;
  private start = Date.now();
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private request: boolean,
    private finish: () => void,
  ) {
    this.deadline(request ? wait : maximum);
  }

  private deadline(limit: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(this.end, this.start + (limit * 1000) / rate - Date.now());
  }

  private end = () => {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.timer);
    this.finish();
  };

  append(frame: number[]) {
    if (this.ended) return;
    if (this.request) {
      // Frame RMS rejects isolated peaks and lets quieter syllables ride the pre-roll.
      const power = frame.reduce((sum, sample) => sum + sample * sample, 0);
      if (power > frame.length * 300 ** 2) {
        if (!this.heard) this.deadline(maximum);
        this.heard = true;
        this.quiet = 0;
      } else {
        this.quiet += frame.length;
      }
    }
    const length = Math.min(frame.length, maximum - this.elapsed);
    for (let i = 0; i < length; i++) this.samples.push(frame[i]);
    this.elapsed += length;
    if (this.request && !this.heard) {
      if (this.samples.length > onset) this.samples.splice(0, this.samples.length - onset);
      if (this.elapsed >= wait) this.end();
    } else if (this.elapsed >= maximum || this.quiet >= pause) {
      this.end();
    }
  }

  take() {
    this.ended = true;
    clearTimeout(this.timer);
    if (this.request && !this.heard) {
      this.samples.fill(0);
      return [];
    }
    return this.samples;
  }
}
