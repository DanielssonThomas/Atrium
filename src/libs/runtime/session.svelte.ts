import { Reconnect } from './reconnect.svelte';
import type { Runtime, Setup, Snapshot } from '../native';

type Connection = 'checking' | 'setup' | 'connecting' | 'ready' | 'offline';
export class Conversation {
  setup = $state.raw<Setup>();
  snapshot = $state.raw<Snapshot>();
  phase = $state<Connection>('checking');
  draft = $state('');
  submitted = $state('');
  partial = $state('');
  operation = $state('');
  admitted = $state(false);
  stopping = $state(false);
  issue = $state('');
  private disposed = false;
  private busy = $state(false);
  private refreshDue = false;
  private reconnect = new Reconnect(() => {
    if (this.busy) this.refreshDue = true;
    else void this.connect();
  });
  private api: Runtime;
  constructor(api: Runtime) {
    this.api = api;
  }
  get retrySeconds() {
    return this.reconnect.seconds;
  }
  wake() {
    if (this.retrySeconds || (this.phase === 'ready' && this.active && !this.snapshot?.uncertain))
      void this.connect();
  }
  async clearUsage() {
    if (this.busy || this.operation) throw new Error('Wait for the current operation to finish.');
    this.busy = true;
    try {
      const usage = await this.api.clearUsage();
      if (this.setup) this.setup = { ...this.setup, usage };
      if (this.snapshot) this.snapshot = { ...this.snapshot, usage };
    } finally {
      this.busy = false;
      if (this.refreshDue) {
        this.refreshDue = false;
        void this.connect();
      }
    }
  }
  get canSend() {
    const s = this.snapshot;
    return (
      !this.disposed &&
      !!s &&
      this.modelAvailable &&
      !this.busy &&
      this.phase === 'ready' &&
      !this.operation &&
      !s.pending &&
      !s.running &&
      !s.uncertain &&
      !s.decisions
    );
  }
  get modelAvailable() {
    return !!this.setup?.selected && this.setup.online && this.setup.models.includes(this.setup.selected);
  }
  get stoppable() {
    if (this.operation && this.admitted) return this.operation;
    return this.phase === 'ready' ? this.snapshot?.pending : null;
  }
  get active() {
    return this.admitted || !!this.snapshot?.pending || !!this.snapshot?.running;
  }
  get label() {
    if (this.phase === 'offline') return 'Disconnected';
    if (this.phase === 'connecting') return 'Connecting';
    if (this.snapshot?.uncertain) return 'Unconfirmed turn';
    if (this.snapshot?.decisions) return 'Decision pending';
    if (this.stopping) return 'Stopping';
    if (this.active) return 'Thinking';
    if (this.operation) return 'Sending';
    if (this.phase === 'ready' && !this.modelAvailable) return 'Model offline';
    return {
      checking: 'Checking local setup',
      setup: 'Set up local AI',
      ready: 'Connected',
    }[this.phase];
  }
  private failed(error: unknown) {
    if (this.disposed) return;
    this.admitted = this.stopping = false;
    this.submitted = this.partial = '';
    this.phase = 'offline';
    this.issue = String(error);
    this.reconnect.failed(this.issue);
  }
  private accept(s: Snapshot) {
    this.snapshot = s;
    this.phase = 'ready';
    this.issue = '';
    this.partial = this.submitted = '';
    this.admitted = false;
    if (!s.pending && !s.running) this.stopping = false;
    this.reconnect.restored(this.active && !s.uncertain);
  }
  async connect() {
    if (this.disposed || this.busy || this.operation) return;
    this.busy = true;
    this.reconnect.clear();
    try {
      const setup = await this.api.inspect();
      if (this.disposed) return;
      this.setup = setup;
      if (!setup.selected) {
        this.issue = '';
        this.phase = 'setup';
        return;
      }
      if (this.phase !== 'ready') this.phase = 'connecting';
      const snapshot = await this.api.resume();
      if (!this.disposed) this.accept(snapshot);
    } catch (error) {
      this.failed(error);
    } finally {
      this.busy = false;
    }
  }
  async configure(model: string, automatic: boolean) {
    if (!this.setup?.launcher || this.setup.selected || this.busy) return;
    this.reconnect.clear();
    this.busy = true;
    this.issue = '';
    this.phase = 'connecting';
    try {
      await this.api.configure(this.setup.launcher, model, automatic);
    } catch (error) {
      this.issue = String(error);
      this.phase = 'setup';
      return;
    } finally {
      this.busy = false;
    }
    await this.connect();
  }
  async send(text: string) {
    if (!this.canSend || !this.snapshot || !text.trim()) return;
    const id = crypto.randomUUID();
    this.operation = id;
    this.submitted = text;
    this.issue = '';
    try {
      const answer = await this.api.submit(id, this.snapshot.session, text, (chunk) => {
        if (this.disposed || this.operation !== id || chunk.operation !== id) return;
        if (!this.admitted && this.draft === text) this.draft = '';
        this.admitted = true;
        this.partial = chunk.text;
      });
      if (!this.disposed) {
        if (!answer.uncertain && this.draft === text) this.draft = '';
        this.accept(answer);
      }
    } catch (error) {
      this.failed(error);
    } finally {
      this.operation = '';
    }
  }
  async stop() {
    const operation = this.stoppable;
    if (this.stopping || !operation) return;
    this.stopping = true;
    try {
      await this.api.cancel(operation, !this.operation);
    } catch (error) {
      this.issue = String(error);
      this.stopping = false;
    }
  }
  async resolve(recovery: string) {
    if (
      this.busy ||
      this.disposed ||
      this.phase !== 'ready' ||
      !this.snapshot?.uncertain ||
      !recovery ||
      this.snapshot.recovery !== recovery
    )
      return;
    this.busy = true;
    try {
      const state = await this.api.resolve(recovery);
      if (!this.disposed) this.accept(state);
    } catch (error) {
      this.failed(error);
    } finally {
      this.busy = false;
    }
  }
  dispose() {
    this.disposed = true;
    this.reconnect.clear();
  }
}
