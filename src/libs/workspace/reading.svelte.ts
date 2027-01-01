import type { Reply } from '../runtime';

// Keep the exact turn under the reader until the user chooses the newer answer.
export class Reading {
  private pinned = $state.raw<Reply>();
  private dismissed = $state('');
  expanded = $state(false);
  sticky = $state(true);
  constructor(private latest: () => Reply | undefined) {}
  get current() {
    const live = this.latest();
    return this.pinned && this.pinned.session === live?.session && this.pinned.operation !== live?.operation
      ? this.pinned
      : live;
  }
  get incoming() {
    return this.current?.operation !== this.latest()?.operation;
  }
  get closed() {
    return this.dismissed === this.current?.operation;
  }
  toggle(value: boolean) {
    this.expanded = value;
    this.pinned = value ? this.current : undefined;
    this.sticky = true;
    this.dismissed = '';
  }
  private wasCompact = false;
  sync(compact: boolean) {
    const changed = this.wasCompact !== compact;
    this.wasCompact = compact;
    const live = this.latest();
    if (changed || !live || this.pinned?.session !== live.session) {
      this.expanded = false;
      this.pinned = undefined;
    } else if (live.operation === this.pinned.operation) this.pinned = live;
  }
  dismiss() {
    const current = this.current;
    this.toggle(false);
    this.dismissed = current?.operation ?? '';
  }
  follow() {
    this.pinned = this.latest();
    this.sticky = true;
  }
}
