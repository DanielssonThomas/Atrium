// Store one amplitude floor per exact configuration. Never retain audio or a voice print.
export class Calibration {
  private readings = $state<number[]>([]);
  private identity = $state('');
  revision = $state(0);
  constructor(private key: () => string) {}
  get count() {
    return this.identity === this.key() ? this.readings.length : 0;
  }
  add(peak: number) {
    if (peak < 100) return false;
    if (this.identity !== this.key()) this.clear();
    this.identity = this.key();
    this.readings.push(peak);
    return true;
  }
  clear() {
    this.readings = [];
    this.identity = '';
  }
  get floor() {
    try {
      void this.revision;
      const value = Number(localStorage.getItem(this.key()));
      return Number.isInteger(value) && value >= 75 && value <= 6000 ? value : 0;
    } catch {
      return 0;
    }
  }
  get proposed() {
    if (this.count !== 5) return 0;
    // Robust against one loud example. A wake still needs an acoustic keyword match.
    const median = [...this.readings].sort((a, b) => a - b)[2];
    return Math.max(75, Math.min(6000, Math.round(median / 5)));
  }
  save() {
    const proposed = this.proposed;
    if (!proposed) return false;
    try {
      localStorage.setItem(this.key(), String(proposed));
      this.revision++;
      this.clear();
      return true;
    } catch {
      return false;
    }
  }
  remove() {
    try {
      localStorage.removeItem(this.key());
      this.revision++;
      return true;
    } catch {
      return false;
    }
  }
}
