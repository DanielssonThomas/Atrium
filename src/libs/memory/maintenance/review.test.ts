import { expect, it, vi } from 'vitest';
import { approve, forget, undo } from './changes';
import { tick, type Schedule, type Store, type Route } from './review';

function fixture() {
  const scope = 'profile-a/work';
  const facts = [
    { id: 'a', text: 'Office A', source: 'entry 1', version: 1, protected: false },
    { id: 'b', text: 'Office B', source: 'entry 2', version: 2, protected: false },
  ];
  const schedule: Schedule = {
    scope,
    enabled: true,
    consent: true,
    model: 'local',
    effort: 'low',
    hourUTC: 8,
    frequency: 'daily',
    ceiling: 100,
    edits: true,
  };
  const store: Store = {
    scope,
    approved: true,
    facts,
    sequence: 2,
    checkpoint: 0,
    runs: [],
    proposals: [],
    changes: [],
  };
  const reply = { tokens: 63, suggestions: [{ kind: 'conflict' as const, target: 1, evidence: 2 }] };
  const infer = vi.fn<Route['infer']>(async () => reply);
  const route: Route = { local: true, model: 'local', infer };
  const now = Date.UTC(2027, 0, 1, 8);
  const run = (time = now) => tick(store, schedule, route, () => time);
  return { store, schedule, route, infer, run, now, reply };
}

it('blocks native storage, disabled, capped, early, unapproved and mismatched routes before any read or call', async () => {
  const { store, schedule, route, infer, run, now } = fixture();
  const facts = vi.fn(() => []);
  Object.defineProperty(store, 'facts', { get: facts });
  store.approved = false;
  expect(await run()).toMatch(/qualified/);
  store.approved = true;
  schedule.enabled = false;
  expect(await run()).toMatch(/disabled/);
  schedule.enabled = true;
  schedule.ceiling = 0;
  expect(await run()).toMatch(/ceiling/);
  schedule.ceiling = 100;
  expect(await run(now - 1)).toMatch(/due/);
  schedule.consent = false;
  expect(await run()).toMatch(/consent/);
  schedule.consent = true;
  route.local = false;
  expect(await run()).toMatch(/local/);
  route.local = true;
  schedule.scope = 'profile-a/personal';
  expect(await run()).toMatch(/scope/);
  expect(facts).not.toHaveBeenCalled();
  expect(infer).not.toHaveBeenCalled();
});

it('captures scoped conflicts without automatic edits, charges once and records exact reversible changes', async () => {
  const { store, schedule, run, infer, now } = fixture();
  const first = run();
  expect(await run()).toMatch(/due|running/);
  await first;
  expect(infer).toHaveBeenCalledOnce();
  expect(store.checkpoint).toBe(2);
  expect(store.facts.find((f) => f.id === 'a')?.text).toBe('Office A');
  expect(store.runs[0]).toMatchObject({ start: now, end: now, tokens: 63, category: 'maintenance' });
  const proposal = store.proposals[0];
  expect(proposal).toMatchObject({ kind: 'conflict', target: 1, evidence: 2 });
  expect(approve(store, schedule, proposal, 'Office B', now)).toBe(true);
  expect(store.changes[0]).toMatchObject({ before: 'Office A', after: 'Office B', tokens: 63 });
  expect(approve(store, schedule, proposal, 'Office B', now)).toBe(false);
  expect(undo(store, schedule, store.changes[0], now)).toBe(true);
  expect(store.facts.find((f) => f.id === 'a')?.text).toBe('Office A');
  expect(store.changes).toHaveLength(2);
  expect(store.facts.map((f) => f.version)).toEqual([2, 4]);
});

it('rejects stale approvals, protected records, changed permissions and deleted supporting evidence', async () => {
  for (const fault of ['protected', 'stale', 'denied', 'deleted']) {
    const { store, schedule, run, now } = fixture();
    await run();
    const proposal = store.proposals[0];
    if (fault === 'protected') store.facts[0].protected = true;
    if (fault === 'stale') store.facts[1].version = ++store.sequence;
    if (fault === 'denied') schedule.edits = false;
    if (fault === 'deleted') forget(store, 'b');
    expect(approve(store, schedule, proposal, 'Office B', now)).toBe(false);
    expect(store.facts.find((f) => f.id === 'a')?.text).toBe('Office A');
  }
});

it('redacts deleted change history and cannot restore a forgotten record via a stale undo', async () => {
  const { store, schedule, run, now } = fixture();
  await run();
  expect(approve(store, schedule, store.proposals[0], 'Office B', now)).toBe(true);
  const old = store.changes[0];
  forget(store, 'a');
  expect(undo(store, schedule, old, now)).toBe(false);
  expect(JSON.stringify(store)).not.toContain('Office A');
  expect(store.facts).toHaveLength(1);
});

it('bounds reviewed changes, excludes protected data and refuses stale or over-budget results', async () => {
  const { store, schedule, infer, run, now, reply } = fixture();
  schedule.ceiling = 2048;
  for (let i = 3; i < 60; i++)
    store.facts.push({ ...store.facts[0], id: String(i), version: ++store.sequence, protected: i === 5 });
  const pending = run();
  forget(store, 'a');
  await pending;
  expect(store.proposals).toHaveLength(0);
  expect(store.checkpoint).toBe(0);
  expect(infer).toHaveBeenCalledWith(
    expect.objectContaining({ ceiling: 2048, effort: 'low', model: 'local', records: expect.any(Array) }),
  );
  const batch = infer.mock.calls;
  expect(batch[0][0].records.length).toBeLessThanOrEqual(32);
  expect(batch[0][0].records.some((f) => f.version === 5)).toBe(false);
  reply.tokens = 2049;
  expect(await run(now + 86400000)).toMatch(/ceiling/);
  expect(store.checkpoint).toBe(0);
});

it('reads a bounded interval without scanning a large history, then waits for the next weekly slot', async () => {
  const { store, schedule, run, infer, now } = fixture();
  schedule.frequency = 'weekly';
  schedule.ceiling = 4096;
  store.facts = Array.from({ length: 10000 }, (_, i) => ({
    ...store.facts[0],
    id: String(i),
    version: i + 1,
  }));
  store.checkpoint = 9000;
  store.sequence = 10000;
  let reads = 0;
  store.facts = new Proxy(store.facts, {
    get(target, key, receiver) {
      if (typeof key === 'string' && /^\d+$/.test(key)) reads++;
      return Reflect.get(target, key, receiver);
    },
  });
  infer.mockResolvedValue({ tokens: 50, suggestions: [] });
  await run();
  expect(store.checkpoint).toBe(9032);
  expect(reads).toBeLessThan(80);
  await run(now + 6 * 86400000);
  expect(infer).toHaveBeenCalledOnce();
  await run(now + 7 * 86400000);
  expect(store.checkpoint).toBe(9064);
});

it('keeps the checkpoint on failures, rejects invented evidence and logs unchanged runs', async () => {
  const { store, run, infer, now } = fixture();
  infer.mockRejectedValueOnce(Error('private provider details'));
  expect(await run()).toMatch(/failed/);
  expect(store.runs[0].tokens).toBeNull();
  infer.mockResolvedValueOnce({ tokens: 22, suggestions: [{ kind: 'link', target: 1, evidence: 9 }] });
  expect(await run(now + 86400000)).toMatch(/failed/);
  expect(store.checkpoint).toBe(0);
  expect(store.proposals).toHaveLength(0);
  expect(JSON.stringify(store)).not.toContain('private provider details');
  await run(now + 2 * 86400000);
  expect(await run(now + 3 * 86400000)).toBe('No changes.');
  expect(infer).toHaveBeenCalledTimes(3);
  expect(store.runs.at(-1)?.tokens).toBe(0);
});
