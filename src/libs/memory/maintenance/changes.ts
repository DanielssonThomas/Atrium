import type { Change, Fact, Proposal, Schedule, Store } from './review';

function allowed(store: Store, schedule: Schedule) {
  return (
    store.approved === true &&
    schedule.scope === store.scope &&
    schedule.consent === true &&
    schedule.enabled === true &&
    schedule.edits === true
  );
}

function replace(store: Store, target: Fact, version: number, text: string) {
  store.facts = store.facts.filter((f) => f.id !== target.id);
  store.facts.push({ ...target, version, text });
  store.proposals = store.proposals.filter((p) => p.targetId !== target.id && p.evidenceId !== target.id);
}

// The reviewed proposal and replacement come from the owner. No model output is executable.
export function approve(
  store: Store,
  schedule: Schedule,
  proposal: Proposal,
  replacement: string,
  time: number,
) {
  if (
    !allowed(store, schedule) ||
    !store.proposals.includes(proposal) ||
    !replacement.trim() ||
    replacement.length > 2048
  )
    return false;
  const target = store.facts.find((f) => f.id === proposal.targetId && f.version === proposal.target);
  const evidence = store.facts.find((f) => f.id === proposal.evidenceId && f.version === proposal.evidence);
  const run = store.runs.find((r) => r.start === proposal.run);
  if (
    !target ||
    !evidence ||
    target.protected !== false ||
    evidence.protected !== false ||
    run?.tokens == null ||
    target.text === replacement
  )
    return false;
  const version = ++store.sequence;
  store.changes.push({
    id: target.id,
    evidenceId: evidence.id,
    version,
    before: target.text,
    after: replacement,
    time,
    run: proposal.run,
    tokens: run.tokens,
  });
  replace(store, target, version, replacement);
  return true;
}

export function undo(store: Store, schedule: Schedule, change: Change, time: number) {
  if (!allowed(store, schedule) || !store.changes.includes(change) || change.undoOf !== undefined)
    return false;
  const target = store.facts.find((f) => f.id === change.id && f.version === change.version);
  if (
    !target ||
    target.protected !== false ||
    target.text !== change.after ||
    !store.facts.some((f) => f.id === change.evidenceId && f.protected === false)
  )
    return false;
  const version = ++store.sequence;
  store.changes.push({
    ...change,
    version,
    before: change.after,
    after: change.before,
    time,
    undoOf: change.version,
  });
  replace(store, target, version, change.before);
  return true;
}

// The deletion transaction also removes dependent diffs. Anonymous usage survives.
export function forget(store: Store, id: string) {
  store.sequence++;
  store.facts = store.facts.filter((f) => f.id !== id);
  store.proposals = store.proposals.filter((p) => p.targetId !== id && p.evidenceId !== id);
  store.changes = store.changes.filter((c) => c.id !== id && c.evidenceId !== id);
}
