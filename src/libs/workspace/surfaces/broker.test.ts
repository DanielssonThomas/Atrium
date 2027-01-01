import { expect, it, vi } from 'vitest';
import { Broker, type View } from './broker';
import type { Mutation } from './contract';
import { layout, type Scene } from './layout';

const scope = { version: 1, profile: 'atrium' };
const bounds = { x: 24, y: 126, width: 420, height: 215 };
const safe = { ...bounds, width: 1200, height: 480 };
const note = { kind: 'note', title: 'Private title', body: 'Private data', source: 'fixture' } as const;
const open = (id: string): Mutation => ({ id, action: 'open', content: note, bounds });

function setup() {
  let scene: Scene = { cards: [] };
  let offline = false,
    fail = false;
  const present = vi.fn((next: Scene) => {
    if (fail) throw Error('renderer detached');
    scene = next;
  });
  const measure = (): View | null =>
    offline
      ? null
      : {
          safe,
          focus: null,
          surfaces: layout(scene, safe).map((c) => ({
            id: c.id,
            kind: c.content.kind,
            contentVersion: c.contentVersion,
            bounds: c.box,
            ready: true,
            visibility: 'visible',
          })),
        };
  const b = new Broker('atrium', { present, measure });
  const read = () => b.call('workspace.snapshot', scope);
  expect(read()).toEqual({ status: 'denied' });
  b.authorize();
  const start = read() as { epoch: string; revision: number };
  const apply = (mutations: unknown[], override = {}) =>
    b.call('workspace.apply', {
      ...scope,
      operation: 'batch',
      mutations,
      epoch: start.epoch,
      revision: start.revision,
      ...override,
    });
  return {
    b,
    read,
    apply,
    start,
    present,
    offline(value = true) {
      offline = value;
    },
    fail(value = true) {
      fail = value;
    },
  };
}
it('denies invalid authority and malformed payloads before any edits, rejects partial batches and replay', () => {
  const { apply, start, b, present, read } = setup();
  expect(apply([open('a')], { profile: 'other' })).toEqual({ status: 'denied' });
  expect(apply([open('a')], { epoch: 'old' })).toEqual({ status: 'denied' });
  expect(apply([open('a')], { version: 2 })).toEqual({ status: 'denied' });
  expect(apply([open('a'), { action: 'shell', id: 'a' }])).toEqual({ status: 'denied' });
  expect(apply([{ ...open('a'), url: 'file:///private' }])).toEqual({ status: 'denied' });
  expect(apply([open('a'), open('a')])).toEqual({ status: 'invalid' });
  expect(present).not.toHaveBeenCalled();
  expect(apply([open('a')])).toMatchObject({ status: 'applied', revision: 1 });
  expect(apply([open('b')], { operation: 'second' })).toMatchObject({ status: 'conflict' });
  expect(apply([open('b')], { revision: 1 })).toMatchObject({ status: 'conflict' });
  expect(present).toHaveBeenCalledOnce();
  expect(JSON.stringify(read())).not.toContain('Private');
  expect(b.call('workspace.events', { ...scope, after: 0, epoch: start.epoch })).toMatchObject({
    events: [{ source: 'applied', operation: 'batch', revision: 1 }],
  });
  b.revoke();
  expect(read()).toEqual({ status: 'denied' });
  b.authorize();
  expect(apply([open('b')], { revision: 1 })).toEqual({ status: 'denied' });
});
it('refuses late calls after expiration', () => {
  vi.useFakeTimers();
  try {
    const { apply, present } = setup();
    vi.advanceTimersByTime(120001);
    expect(apply([open('a')])).toEqual({ status: 'denied' });
    expect(present).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
  }
});
it('does not apply hidden requests or replay a mutation on renderer recovery', () => {
  const { offline, fail, apply, read, b, present } = setup();
  offline();
  expect(read()).toEqual({ status: 'unknown' });
  expect(apply([open('a')])).toEqual({ status: 'unknown' });
  expect(present).not.toHaveBeenCalled();
  offline(false);
  fail();
  expect(apply([open('a')])).toMatchObject({ status: 'unknown', operation: 'batch' });
  expect(read()).toMatchObject({ status: 'unknown' });
  fail(false);
  b.restore();
  expect(read()).toMatchObject({ revision: 1, surfaces: [{ id: 'a' }] });
  expect(apply([open('a')])).toMatchObject({ status: 'conflict' });
  expect(present).toHaveBeenCalledTimes(2);
  expect(present.mock.calls[1][0]).toBe(present.mock.calls[0][0]);
});
it('clamps cards to changed safe bounds independently of content rendering', () => {
  const scene = { cards: [{ id: 'one', contentVersion: 1, content: note, minimized: false, bounds }] };
  const narrow = { x: 610, y: 114, width: 250, height: 190 };
  expect(layout(scene, narrow)[0].box).toEqual(narrow);
  expect(layout(scene, safe)[0].box).toEqual(bounds);
});

it('advertises stats.query and denies aggregate access with layout permission alone', async () => {
  const { tools } = await import('./contract');
  expect(tools.map((t) => t.name)).toContain('stats.query');
  const b = new Broker('atrium', { measure: () => null, present: () => {} });
  b.authorize();
  expect(
    await b.call('stats.query', {
      ...scope,
      from: '2026-03-01',
      through: '2026-03-29',
      metric: 'tokens',
      model: '',
      provider: '',
      outcome: '',
    }),
  ).toEqual({ status: 'denied' });
});
