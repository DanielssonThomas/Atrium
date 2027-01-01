import type { Progress, Snapshot } from '../native';

type State =
  | 'sending'
  | 'streaming'
  | 'complete'
  | 'interrupted'
  | 'unknown'
  | 'review'
  | 'decision'
  | 'pending'
  | 'cancelled'
  | 'failed';
export type Reply = Readonly<{
  operation: string;
  session: string;
  state: State;
  text: string;
  index?: number;
}>;

function outcome(answer: Snapshot): State {
  if (answer.uncertain) return 'unknown';
  if (answer.decisions) return 'decision';
  if (answer.pending || answer.running) return 'pending';
  switch (answer.outcome) {
    case 'completed':
      return 'complete';
    case 'cancelled':
      return 'cancelled';
    case 'failed':
      return 'failed';
    case 'interrupted':
      return 'interrupted';
    default:
      return 'review';
  }
}

// Only the direct submit promise belongs to this local operation. A resume
// snapshot has no terminal operation ID and cannot authorize reading from history.
export class Turn {
  private admission = '';
  private current = $state.raw<Reply>();
  get reply() {
    return this.current;
  }
  begin(operation: string, session: string) {
    this.admission = '';
    this.current = { operation, session, state: 'sending', text: '' };
  }
  update(chunk: Progress) {
    const live = this.current;
    if (
      !live ||
      live.operation !== chunk.operation ||
      !chunk.admission ||
      (this.admission && this.admission !== chunk.admission)
    )
      return false;
    this.admission = chunk.admission;
    this.current = { ...live, state: 'streaming', text: chunk.text };
    return true;
  }
  finish(before: Snapshot, question: string, answer: Snapshot) {
    const live = this.current;
    if (!live || live.session !== answer.session) {
      this.clear();
      return;
    }
    const state = outcome(answer);
    if (state !== 'complete') {
      this.current = { ...live, state };
      return;
    }
    const start = before.history.length;
    const added = answer.history.slice(start);
    const [user, assistant] = added;
    const aligned = before.history.every(
      (row, i) => row.role === answer.history[i]?.role && row.text === answer.history[i]?.text,
    );
    if (
      !aligned ||
      user?.role !== 'user' ||
      (answer.submitted_index == null ? user.text !== question : answer.submitted_index !== start) ||
      added.length > 2 ||
      (assistant && assistant.role !== 'assistant')
    ) {
      this.current = { ...live, state: 'review', text: '' };
      return;
    }
    const text = assistant?.text ?? '';
    this.current = { ...live, state, text, index: assistant ? start + 1 : undefined };
    return text || undefined;
  }
  reconcile(answer?: Snapshot) {
    const live = this.current;
    if (!live) return;
    if (answer && answer.session !== live.session) return this.clear();
    if (!answer) {
      this.current = { ...live, state: 'unknown' };
      return;
    }
    if (!['pending', 'decision', 'unknown'].includes(live.state)) return;
    const state = outcome(answer);
    this.current = { ...live, state: state === 'complete' ? 'review' : state };
  }
  clear() {
    this.current = undefined;
  }
}
