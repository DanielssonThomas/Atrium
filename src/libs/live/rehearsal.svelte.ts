import { Client } from './client';
import type { Services, RehearsalReport } from '../native';

// Only the fixed synthetic work owner is wired into the rehearsal. It has no account or mic access.
export class Rehearsal {
  generation = $state('');
  speaking = $state(false);
  pending = $state(false);
  reading = $state.raw<RehearsalReport>();
  work = $state('');
  result = $state('');
  message = $state('');
  private serial = 0;
  private polling = false;
  private client: Client;
  private sequence = 0;
  constructor(
    profile: string,
    private broker: Services['limits']['rehearse'],
  ) {
    this.client = new Client(
      profile,
      'example-session',
      {
        submit: async (operation, session) => {
          this.work = operation;
          await new Promise((resolve) => setTimeout(resolve, 3000));
          return {
            session,
            history: [{ role: 'assistant', text: 'Sample ready.' }],
            outcome: 'completed',
            pending: null,
            uncertain: false,
            running: false,
          };
        },
      },
      {
        reserve: async (session, event) => {
          const report = await broker({ action: 'delegate', session, event }).catch(() => null);
          if (!report) {
            if (this.generation === session) this.stop('Admission unknown. Review outstanding usage.');
            return null;
          }
          if (this.generation === session) this.apply(report);
          if (!report.fresh && this.generation === session)
            this.stop('Review existing operation. No automatic replay.');
          return report.fresh ? report.operation : null;
        },
        disclose: (_id, result) => (result === 'Sample ready.' ? result : null),
        send: (event) => {
          if (event.type === 'session.commentary.append') this.speaking = true;
        },
        close: () => {
          this.speaking = false;
        },
        settle: async (operation) => {
          const report = await broker({ action: 'settle', operation });
          if (this.work === operation) {
            this.work = '';
            this.result = 'Completed · ' + operation;
          }
          if (!this.generation) this.reading = report;
        },
      },
    );
  }
  async start() {
    if (this.generation || this.pending) return;
    const turn = ++this.serial;
    this.pending = true;
    this.message = '';
    try {
      const data = await this.broker({ action: 'start' });
      if (turn !== this.serial) {
        if (data.session) await this.broker({ action: 'stop', session: data.session });
        return;
      }
      if (data.session && this.client.open(data.session)) this.generation = data.session;
      this.apply(data);
    } catch {
      if (turn === this.serial) this.stop('Start unavailable. Stay local.');
    } finally {
      if (turn === this.serial) this.pending = false;
    }
  }
  private apply(data: RehearsalReport) {
    this.reading = data;
    if (data.reason) {
      this.generation = '';
      this.stop(data.reason);
    } else if (data.warning) this.message = 'Spending warning · rehearsal continues.';
  }
  async poll(dialogue = false) {
    const session = this.generation;
    if (!session || (this.polling && !dialogue)) return;
    this.polling = true;
    try {
      const data = await this.broker({ action: dialogue ? 'dialogue' : 'poll', session });
      if (session === this.generation) {
        this.apply(data);
        if (dialogue && this.generation) this.speaking = true;
      }
    } catch {
      if (this.generation === session) this.stop('Connection lost. Review outstanding usage.');
    } finally {
      this.polling = false;
    }
  }
  async delegate() {
    const generation = this.generation;
    if (!generation || this.work || this.client.pending) return;
    const offset = ++this.sequence;
    const id = 'fixture_' + offset;
    this.result = '';
    this.client.transcript(generation, offset, 'Check the example.');
    this.client.created(generation, {
      type: 'session.delegation.created',
      offset_ms: offset,
      delegation: { id, target: 'client' },
    });
    await this.client.confirm(generation, id);
    if (this.generation === generation && this.client.pending)
      this.stop('Check original receipt. No automatic replay.');
  }
  stop(message = 'Returned to local voice.') {
    const session = this.generation;
    this.generation = '';
    this.speaking = false;
    this.pending = false;
    this.message = message;
    this.client.stop();
    const turn = ++this.serial;
    if (session)
      void this.broker({ action: 'stop', session }).then(
        (report) => {
          if (turn === this.serial) this.reading = report;
        },
        () => {
          if (turn === this.serial) this.message = 'Local return. Settlement unknown.';
        },
      );
  }
}
