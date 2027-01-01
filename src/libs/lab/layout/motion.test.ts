import { afterEach, expect, test, vi } from 'vitest';
import { motion } from './motion';
import { place, travel } from './place';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function drive(width: number) {
  let now = 0;
  let next: FrameRequestCallback | undefined;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    next = callback;
    return 1;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {
    next = undefined;
  });
  const stage = { x: 16, y: 128, width, height: 396 };
  const edge = (value: number) => place(stage, 'anchored', value, 0, null).b?.x;
  const changes = [0];
  let last = edge(0);
  const report = vi.fn();
  const animator = motion((value) => {
    if (edge(value) !== last) changes.push(now);
    last = edge(value);
  }, report);
  function advance(until: number) {
    while (next && now < until) {
      now += 1000 / 60;
      const callback = next;
      next = undefined;
      callback(now);
    }
  }
  const move = (target: number) => animator.move(target, travel(width));
  return {
    move,
    report,
    delay: (ms: number) => {
      now += ms;
    },
    changes,
    advance,
    edge,
    current: () => last,
    pending: () => !!next,
  };
}

test.each([728, 1188])('a steady 60 Hz clock moves the actual boundary without stalls at %d', (width) => {
  const run = drive(width);
  run.move(1);
  run.advance(2000);
  expect(run.current()).toBe(run.edge(1));
  expect(run.pending()).toBe(false);
  const intervals = run.changes.slice(1).map((time, index) => time - run.changes[index]);
  expect(Math.max(...intervals)).toBeLessThanOrEqual(50);
  expect(intervals.sort((a, b) => a - b)[Math.ceil(intervals.length * 0.95) - 1]).toBeLessThanOrEqual(20);
});

test('interruption restores the divider and leaves no scheduled frames', () => {
  const run = drive(1188);
  run.move(1);
  run.advance(300);
  expect(run.current()).toBeGreaterThan(run.edge(0) ?? 0);
  run.move(0);
  run.advance(2000);
  expect(run.current()).toBe(run.edge(0));
  expect(run.pending()).toBe(false);
});

test('a late first callback remains visible even when subsequent frames are smooth', () => {
  const run = drive(1188);
  run.move(1);
  run.delay(100);
  run.advance(2000);
  const [sample] = run.report.mock.calls[0];
  expect(sample.max).toBeLessThan(20);
  expect(sample.first).toBeCloseTo(100 + 1000 / 60);
});
