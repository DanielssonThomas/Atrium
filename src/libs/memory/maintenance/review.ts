import { blocked, type Binding, type LocalRoute, type Schedule } from './policy';
export type { Schedule } from './policy';

// The owner supplies one isolated, versioned scope. Versions increase across all changes
// in that scope and must never be reused, even after a deletion.
export interface Fact {
  id: string;
  text: string;
  source: string;
  version: number;
  protected: boolean;
}

export interface Suggestion {
  kind: 'conflict' | 'link' | 'stale';
  target: number;
  evidence: number;
}
export interface Proposal extends Suggestion {
  run: number;
  targetId: string;
  evidenceId: string;
}
interface Run {
  category: 'maintenance';
  start: number;
  end: number | null;
  model: string;
  effort: Schedule['effort'];
  ceiling: number;
  tokens: number | null;
  outcome: string;
}
export interface Change {
  id: string;
  evidenceId: string;
  version: number;
  before: string;
  after: string;
  time: number;
  run: number;
  tokens: number;
  undoOf?: number;
}

export interface Store extends Binding {
  // Current records ordered by increasing version, equivalent to a range query on the store index.
  facts: Fact[];
  sequence: number;
  checkpoint: number;
  runs: Run[];
  changes: Change[];
  proposals: Proposal[];
  skipped?: { time: number; reason: string };
}
export interface Request {
  model: string;
  effort: Schedule['effort'];
  ceiling: number;
  records: Pick<Fact, 'text' | 'version'>[];
}
export interface Route extends LocalRoute {
  // A qualified adapter must enforce the combined input/output cap before dispatch.
  infer(request: Request): Promise<{ tokens: number; suggestions: Suggestion[] }>;
}

function due(last: Run | undefined, schedule: Schedule, now: number) {
  const day = 86400000;
  const slot = Math.floor(now / day) * day + schedule.hourUTC * 3600000;
  if (!Number.isSafeInteger(now) || now < slot) return false;
  return (
    !last || Math.floor(last.start / day) + (schedule.frequency === 'weekly' ? 7 : 1) <= Math.floor(now / day)
  );
}

function proposals(results: Suggestion[], batch: Fact[], run: number): Proposal[] {
  if (!Array.isArray(results) || results.length > 32) throw Error();
  return results.map(({ kind, target, evidence }) => {
    const a = batch.find((f) => f.version === target);
    const b = batch.find((f) => f.version === evidence);
    if (!a || !b || !['conflict', 'link', 'stale'].includes(kind) || (kind !== 'stale' && a === b))
      throw Error();
    // Model output carries only references. Resolve the actual evidence from the owner.
    return { kind, target, evidence, run, targetId: a.id, evidenceId: b.id };
  });
}

// Call on a scheduler tick, never while rendering. Reserve the period before awaiting inference.
// The owning adapter must serialize ticks per scope and persist run reservations across restart.
export async function tick(store: Store, schedule: Schedule, route: Route, clock: () => number) {
  const start = clock();
  const skip = (reason: string) => {
    store.skipped = { time: start, reason };
    return reason;
  };
  const problem = blocked(store, schedule, route);
  if (problem) return skip(problem);
  const last = store.runs.at(-1);
  if (last && last.end === null) return skip('Review already running.');
  if (!due(last, schedule, start)) return skip('Review not due.');
  const { sequence, checkpoint, scope } = store;
  const policy = { ...schedule };
  const run: Run = {
    start,
    end: null,
    model: policy.model,
    effort: policy.effort,
    ceiling: policy.ceiling,
    category: 'maintenance',
    tokens: 0,
    outcome: 'Running',
  };
  store.runs.push(run);
  const finish = (reason: string) => {
    run.end = clock();
    run.outcome = reason;
    return reason;
  };
  let low = 0;
  let high = store.facts.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (store.facts[middle].version <= checkpoint) low = middle + 1;
    else high = middle;
  }
  const changes = store.facts.slice(low, low + 32);
  if (!changes.length) return finish('No changes.');
  const batch = changes.filter((f) => f.protected === false);
  const through = changes[changes.length - 1].version;
  if (!batch.length) {
    store.checkpoint = through;
    return finish('Protected records skipped.');
  }
  if (batch.some((f) => !f.source.trim() || !f.text.trim() || f.text.length > 2048))
    return finish('Missing or oversized evidence.');
  const records = batch.map(({ version, text }) => ({ version, text }));
  if (new TextEncoder().encode(JSON.stringify(records)).length > policy.ceiling)
    return finish('Input exceeds conservative token ceiling.');
  run.tokens = null;
  try {
    const result = await route.infer({
      model: policy.model,
      effort: policy.effort,
      ceiling: policy.ceiling,
      records,
    });
    if (!Number.isSafeInteger(result.tokens) || result.tokens < 0) return finish('Unknown usage.');
    run.tokens = result.tokens;
    if (run.tokens > policy.ceiling) return finish('Token ceiling exceeded.');
    if (
      store.sequence !== sequence ||
      store.checkpoint !== checkpoint ||
      store.scope !== scope ||
      blocked(store, schedule, route) ||
      JSON.stringify(schedule) !== JSON.stringify(policy)
    )
      return finish('Scope, permissions or source changed.');
    const pending = proposals(result.suggestions, batch, start);
    store.proposals.push(...pending);
    store.checkpoint = through;
    return finish(pending.length ? 'Review required.' : 'No proposals.');
  } catch {
    return finish('Review failed. Check local model and evidence.');
  }
}
