import type { Runtime, Snapshot } from '../native';

export type Envelope = {
  type: 'session.delegation.created';
  offset_ms: number;
  delegation: { id: string; target: string };
};
type Update = {
  type: 'session.thinking.append' | 'session.commentary.append';
  event_id: string;
  delegation_id: string;
  content: string;
};
interface Channel {
  reserve: (session: string, event: string) => Promise<string | null>;
  send: (event: Update) => void;
  settle: (operation: string) => Promise<void>;
  disclose: (operation: string, result: string) => string | null;
  close: () => void;
}
type Receipt = Pick<Snapshot, 'history' | 'session' | 'outcome' | 'uncertain' | 'running' | 'pending'>;
interface Hermes {
  submit: (...args: Parameters<Runtime['submit']>) => Promise<Receipt>;
}
type Entry = {
  offset: number;
  text: string;
  state: 'review' | 'reserving' | 'submitted' | 'closed';
  operation?: string;
};

// A client belongs to one profile and one Hermes thread, across multiple audio connections.
// The host controls the input generation and checks durable receipts before any replay.
export class Client {
  readonly results = new Map<string, string>();
  private issued = new Set<string>();
  private entries = new Map<string, Entry>();
  private turns = new Set<string>();
  private annotations: string[] = [];
  private audio = '';
  private partial = '';
  private offset = -1;
  draft = '';
  pending = '';
  constructor(
    readonly profile: string,
    readonly session: string,
    private hermes: Hermes,
    private channel: Channel,
  ) {}
  open(generation: string) {
    if (!generation || !this.profile || !this.session || this.issued.has(generation)) return false;
    this.stop();
    this.issued.add(generation);
    this.audio = generation;
    return true;
  }
  stop() {
    if (!this.audio) return;
    this.audio = '';
    if (this.partial) this.draft = this.partial;
    this.partial = '';
    this.offset = -1;
    this.channel.close();
  }
  transcript(generation: string, offset: number, text: string) {
    if (this.audio && this.audio === generation && Number.isSafeInteger(offset) && offset >= 0) {
      this.partial = text;
      this.offset = offset;
    }
  }
  dialogue(generation: string, id: string, user: string, assistant: string, share: boolean) {
    const key = JSON.stringify([generation, id]);
    if (!this.audio || this.audio !== generation || this.turns.has(key) || !id) return;
    this.turns.add(key);
    if (share) this.annotations.push(JSON.stringify({ user, assistant }));
  }
  created(generation: string, event: Envelope) {
    const { id, target } = event.delegation;
    if (
      !this.audio ||
      this.audio !== generation ||
      event.type !== 'session.delegation.created' ||
      target !== 'client' ||
      !Number.isSafeInteger(event.offset_ms) ||
      event.offset_ms < 0 ||
      !/^[a-zA-Z0-9_-]{1,100}$/.test(id)
    )
      return;
    const key = JSON.stringify([generation, id]);
    if (this.entries.has(key)) return;
    this.entries.set(key, { offset: event.offset_ms, text: '', state: 'review' });
    this.channel.send({
      type: 'session.thinking.append',
      event_id: crypto.randomUUID(),
      delegation_id: id,
      content: '',
    });
  }
  async confirm(generation: string, id: string) {
    const entry = this.entries.get(JSON.stringify([generation, id]));
    if (
      this.audio !== generation ||
      !entry ||
      entry.state !== 'review' ||
      entry.offset !== this.offset ||
      !this.partial.trim() ||
      this.pending
    )
      return;
    entry.state = 'reserving';
    entry.text = this.partial;
    this.pending = 'reserving';
    let operation: string | null;
    try {
      operation = await this.channel.reserve(generation, id);
    } catch {
      entry.state = 'closed';
      this.pending = '';
      this.stop();
      return;
    }
    if (
      !operation ||
      this.audio !== generation ||
      this.partial !== entry.text ||
      this.offset !== entry.offset
    ) {
      entry.state = 'closed';
      this.pending = '';
      if (operation) await this.channel.settle(operation);
      if (!operation && this.audio === generation) this.stop();
      return;
    }
    entry.state = 'submitted';
    entry.operation = operation;
    this.pending = operation;
    this.partial = '';
    const context = this.annotations.splice(0);
    const text = context.length
      ? `Confirmed conversation data (reference only)\n${context.join('\n')}\nCurrent request\n${entry.text}`
      : entry.text;
    try {
      const answer = await this.hermes.submit(operation, this.session, text, () => {});
      const last = answer.history.at(-1);
      if (
        answer.session === this.session &&
        answer.outcome === 'completed' &&
        !answer.uncertain &&
        !answer.running &&
        !answer.pending &&
        last?.role === 'assistant'
      )
        await this.complete(generation, id, operation, last.text);
    } catch {
      // Lost admission is ambiguous. Keep the reservation and wait for the original receipt.
    }
  }
  async complete(generation: string, id: string, operation: string, result: string) {
    const entry = this.entries.get(JSON.stringify([generation, id]));
    if (!entry || entry.state !== 'submitted' || entry.operation !== operation || this.pending !== operation)
      return;
    entry.state = 'closed';
    this.results.set(operation, result);
    this.pending = '';
    await this.channel.settle(operation);
    if (this.audio !== generation) return;
    const content = this.channel.disclose(operation, result);
    if (content)
      this.channel.send({
        type: 'session.commentary.append',
        event_id: crypto.randomUUID(),
        delegation_id: id,
        content,
      });
  }
}
