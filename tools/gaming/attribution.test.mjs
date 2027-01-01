import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attribute } from './attribution.mjs';

const proc = (pid, parent, cpu, extra = {}) => ({
  pid,
  parent,
  cpu,
  started: 100 + pid,
  privateBytes: pid * 1024,
  ...extra,
});
const frame = (elapsed, processes) => ({ elapsed, busy: 10 + elapsed * 2, processes });

test('attributes each lifetime once across desktop, independent, nested and shared components', () => {
  const snapshot = (t) =>
    frame(t, [
      proc(1, 0, t * 0.25),
      proc(2, 1, t * 0.125, { webview: true }),
      proc(3, 0, t * 0.125),
      proc(4, 3, t * 0.25),
      proc(5, 4, t * 0.25),
      proc(6, 0, t * 0.125),
      proc(7, 0, t * 0.25, { name: 'private-fixture-process' }),
    ]);
  const result = attribute({ desktop: [1], gateway: [3], worker: [4], shared: [6] }, [
    snapshot(0),
    snapshot(2),
  ]);
  const [sample] = result.intervals;
  assert.equal(sample.groups.desktop.cores, 0.25);
  assert.equal(sample.groups.webview.cores, 0.125);
  assert.equal(sample.groups.worker.cores, 0.5);
  assert.equal(sample.groups.worker.privateBytes, 9216);
  assert.equal(sample.groups.gateway.cores, 0.125);
  assert.equal(sample.groups.shared.cores, 0.125);
  assert.equal(sample.groups.other.cores, 0.25);
  assert.equal(sample.ownedCores, 1);
  assert.equal(sample.busyCores, 2);
  assert.equal(sample.residualCores, 0.625);
  assert.equal(sample.groups.desktop.dedicatedBytes, null);
  assert.equal(sample.groups.desktop.busiestEnginePct, null);
  assert.equal(JSON.stringify(result).includes('private-fixture-process'), false);
  assert.deepEqual(result.unassigned.sort(), ['audio', 'connector', 'detector', 'inference']);
});

test('rejects duplicate roots, absent roots, duplicate PIDs and invalid timing', () => {
  const first = frame(0, [proc(1, 0, 1)]);
  const next = frame(1, [proc(1, 0, 2)]);
  assert.throws(() => attribute({ desktop: [1], shared: [1] }, [first, next]));
  assert.throws(() => attribute({ desktop: [2] }, [first, next]));
  assert.throws(() => attribute({}, [first, frame(1, [proc(1, 0, 0), proc(1, 0, 1)])]));
  assert.throws(() => attribute({}, [first, first]));
  assert.throws(() => attribute({}, [first, { ...next, busy: 9 }]));
});

test('exposes churn, PID reuse, inaccessible counters and negative residual without assigning replacements', () => {
  const first = frame(0, [proc(1, 0, 2), proc(2, 1, 1), proc(3, 1, 3)]);
  const second = frame(1, [proc(1, 0, 100, { started: 999 }), proc(2, 1, 4), proc(4, 1, null)]);
  const third = frame(2, [proc(1, 0, 101, { started: 999 }), proc(4, 1, null)]);
  const report = attribute({ desktop: [1] }, [first, second, third]);
  const [a, b] = report.intervals;
  assert.equal(a.ownedCores, 3);
  assert.equal(a.residualCores, -1);
  assert.equal(a.arrivals, 2);
  assert.equal(a.departures, 2);
  assert.equal(a.missingRoots, 1);
  assert.equal(a.groups.other.privateProcesses, 0);
  assert.equal(a.groups.other.privateBytes, null);
  assert.equal(b.ownedCores, null);
  assert.equal(b.groups.other.cores, 1);
  assert.equal(b.missingCpu, 1);
  assert.equal(b.missingRoots, 1);
});

test('computes a time-weighted observed mean, range and net GPU load per engine with partial memory explicit', () => {
  const sample = (t, cpu) =>
    frame(t, [
      proc(1, 0, cpu, { gpu: { dedicated: 5, shared: 3, engines: { a: 40, b: 20 } } }),
      proc(2, 1, 0, { privateBytes: null, gpu: { dedicated: 10, shared: 9, engines: { a: 15, b: 25 } } }),
    ]);
  const report = attribute({ desktop: [1] }, [sample(0, 0), sample(1, 1), sample(4, 1)]);
  assert.deepEqual(report.ownedCores, { mean: 0.25, min: 0, max: 1 });
  const group = report.intervals[0].groups.desktop;
  assert.equal(group.busiestEnginePct, 55);
  assert.equal(group.dedicatedBytes, 15);
  assert.equal(group.sharedBytes, 12);
  assert.equal(group.privateBytes, null);
});
test('preserves observed GPU coverage when another helper reports no GPU instance', () => {
  const snapshot = (t) =>
    frame(t, [
      proc(1, 0, t, { gpu: { dedicated: 35, shared: 7, engines: { graphics: 40, compute: 30 } } }),
      proc(2, 1, t, { webview: true }),
      proc(3, 1, t, {
        webview: true,
        gpu: { dedicated: 6, shared: 4, engines: { graphics: 5, compute: 25 } },
      }),
    ]);
  const [sample] = attribute({ desktop: [1] }, [snapshot(0), snapshot(1)]).intervals;
  assert.equal(sample.ownedBusiestEnginePct, 55);
  assert.equal(sample.groups.webview.busiestEnginePct, 25);
  assert.equal(sample.groups.webview.gpuMemoryProcesses, 1);
  assert.equal(sample.groups.webview.gpuEngineProcesses, 1);
  assert.equal(sample.groups.webview.dedicatedBytes, 6);
  assert.equal(sample.groups.webview.sharedBytes, 4);
});
test('does not silently claim complete CPU coverage for a counter reset or new helper', () => {
  const snapshots = [
    frame(0, [proc(1, 0, 2), proc(2, 1, 7)]),
    frame(1, [proc(1, 0, 3), proc(2, 1, 1), proc(3, 1, 3)]),
  ];
  const sample = attribute({ desktop: [1] }, snapshots).intervals[0];
  assert.equal(sample.groups.desktop.cores, 1);
  assert.equal(sample.groups.desktop.cpuProcesses, 1);
  assert.equal(sample.groups.desktop.count, 3);
  assert.equal(sample.arrivals, 1);
  assert.equal(sample.missingCpu, 1);
});
