import { Reconnect } from './reconnect.svelte';
import type { Progress, Runtime, Provider, Setup, Snapshot, RouteFilter } from '../native';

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
  accepted = $state('');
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
  private get shouldRefresh() {
    return !this.snapshot?.uncertain && (this.active || !!this.snapshot?.decisions);
  }
  wake() {
    if (this.retrySeconds || (this.phase === 'ready' && this.shouldRefresh)) void this.connect();
  }
  async clearUsage(filter?: RouteFilter) {
    if (this.busy || this.operation) throw new Error('Wait for the current operation to finish.');
    this.busy = true;
    try {
      const usage = await this.api.clearUsage(filter);
      if (this.setup) this.setup = { ...this.setup, usage };
      if (this.snapshot)
        this.snapshot = {
          ...this.snapshot,
          usage,
          context: { ...this.snapshot.context, last_input: null, last_output: null },
        };
    } finally {
      this.busy = false;
      if (this.refreshDue) {
        this.refreshDue = false;
        void this.connect();
      }
    }
  }
  activity() {
    return this.api.activity();
  }
  get canSend() {
    return this.settled && this.modelAvailable;
  }
  get settled() {
    const s = this.snapshot;
    return (
      !this.disposed &&
      !!s &&
      !this.busy &&
      this.phase === 'ready' &&
      !this.operation &&
      !s.pending &&
      !s.running &&
      !s.uncertain &&
      !s.decisions
    );
  }
  private available(model: string, provider: Provider) {
    const s = this.setup;
    if (!s) return false;
    if (provider === 'chatgpt') return !!model;
    if (provider === 'hermes') return !!s.local.port && s.local.models.includes(model);
    return s.online && s.models.includes(model);
  }
  get modelAvailable() {
    return !!this.setup?.selected && this.available(this.setup.selected, this.setup.provider);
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
      checking: 'Checking models',
      setup: 'Choose a model',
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
    this.reconnect.restored(this.shouldRefresh);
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
  async configure(model: string, automatic: boolean, provider: Provider) {
    if (!this.setup?.launcher || this.setup.selected || this.busy) return;
    this.reconnect.clear();
    this.busy = true;
    this.issue = '';
    this.phase = 'connecting';
    try {
      await this.api.configure(this.setup.launcher, model, automatic, provider);
    } catch (error) {
      this.issue = String(error);
      this.phase = 'setup';
      return;
    } finally {
      this.busy = false;
    }
    await this.connect();
  }
  async send(text: string, png?: string) {
    if (!this.canSend || !this.snapshot || !text.trim()) return;
    const id = crypto.randomUUID();
    const originalDraft = this.draft;
    const previousLength = this.snapshot.history.length;
    this.operation = id;
    this.submitted = text;
    this.issue = '';
    try {
      const publish = (chunk: Progress) => {
        if (this.disposed || this.operation !== id || chunk.operation !== id) return;
        if (!this.admitted && this.draft === originalDraft) this.draft = '';
        this.accepted = id;
        this.admitted = true;
        this.partial = chunk.text;
      };
      const answer = await this.api.submit(id, this.snapshot.session, text, publish, png);
      if (!this.disposed) {
        if (!this.admitted && !answer.uncertain && this.draft === originalDraft) this.draft = '';
        if (!answer.uncertain) this.accepted = id;
        this.accept(answer);
        const last = answer.history.at(-1);
        if (
          answer.history.length > previousLength &&
          last?.role === 'assistant' &&
          answer.outcome === 'completed' &&
          !answer.uncertain &&
          !answer.running &&
          !answer.pending
        )
          return last.text;
      }
    } catch (error) {
      this.failed(error);
    } finally {
      this.operation = '';
    }
  }
  async restart(expected: string, model?: string, provider: Provider = 'ollama', note?: string) {
    const allowed = model
      ? this.settled &&
        this.available(model, provider) &&
        (model !== this.setup?.selected || provider !== this.setup.provider)
      : this.canSend;
    if (!allowed || this.snapshot?.session !== expected || (note !== undefined && (!note.trim() || model)))
      throw new Error('Review the current conversation first.');
    this.busy = true;
    try {
      const state = note
        ? await this.api.restart(expected, undefined, undefined, note)
        : model
          ? await this.api.restart(expected, model, provider)
          : await this.api.restart(expected);
      if (model && this.setup && !this.disposed) {
        if (state.model !== model || state.session === expected)
          throw new Error('Review the model and reconnect.');
        this.setup = { ...this.setup, selected: model, provider };
      }
      if (!this.disposed) this.accept(state);
    } catch (error) {
      this.failed(error);
      throw error;
    } finally {
      this.busy = false;
    }
  }
  conversations() {
    return this.api.conversations();
  }
  async reopen(expected: string, target: string) {
    if (!this.settled || this.snapshot?.session !== expected || !target || target === expected)
      throw new Error('Review the current conversation first.');
    this.busy = true;
    try {
      const state = await this.api.reopen(expected, target);
      const setup = await this.api.inspect();
      if (state.session !== target || state.model !== setup.selected)
        throw new Error('Reconnect to verify the active conversation.');
      if (!this.disposed) {
        this.setup = setup;
        this.accept(state);
      }
    } catch (error) {
      this.failed(error);
      throw error;
    } finally {
      this.busy = false;
    }
  }
  async reasoning(expected: string, effort?: string) {
    if (this.snapshot?.session !== expected || !this.settled)
      throw new Error('Wait for a settled conversation and retry.');
    if (effort) this.busy = true;
    try {
      return await this.api.reasoning(expected, effort);
    } finally {
      if (effort) this.busy = false;
    }
  }
  async stop() {
    const operation = this.stoppable;
    if (this.stopping || !operation) return;
    this.stopping = true;
    try {
      await this.api.cancel(operation, !this.operation);
    } catch (error) {
      if (this.disposed || operation !== this.stoppable) return;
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
