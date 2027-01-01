// One deadline for both pending-turn refresh and connection recovery.
export class Reconnect {
  seconds = $state(0);
  private attempts = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private connect: () => void;

  constructor(connect: () => void) {
    this.connect = connect;
  }

  clear() {
    clearTimeout(this.timer);
    this.seconds = 0;
  }

  restored(pending: boolean) {
    this.clear();
    this.attempts = 0;
    if (pending) this.timer = setTimeout(this.connect, 2500);
  }

  failed(issue: string) {
    this.clear();
    if (/mismatch|restore the original|declined|unsupported/i.test(issue)) return;
    const ceiling = Math.min(30000, 1200 * 2 ** this.attempts);
    this.attempts = Math.min(this.attempts + 1, 5);
    const deadline = Date.now() + Math.ceil(ceiling * (0.7 + Math.random() * 0.3));
    const tick = () => {
      const remaining = Math.min(ceiling, Math.max(0, deadline - Date.now()));
      this.seconds = Math.ceil(remaining / 1000);
      if (remaining === 0) this.connect();
      else this.timer = setTimeout(tick, remaining % 1000 || 1000);
    };
    tick();
  }
}
