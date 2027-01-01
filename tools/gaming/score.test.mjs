import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCsv, compare } from './score.mjs';

const csv = (times, field = 'MsBetweenPresents') => {
  let t = 0;
  return (
    'ProcessID,SwapChainAddress,TimeInSeconds,' +
    field +
    '\n' +
    times
      .map((x) => {
        t += x / 1000;
        return `1,abc,${t.toFixed(3)},${x}`;
      })
      .join('\n')
  );
};
const run = (low) => ({ low, p95: 20, p99: 30, spikes: 0 });
test('reads PresentMon 2.6.1 --v1_metrics spelling and fractional intervals', () => {
  const capture = csv(Array(6002).fill(100.01), 'msBetweenPresents');
  const run = analyzeCsv(capture);
  assert.equal(run.frames, 6001);
  assert.ok(Math.abs(run.low - 1000 / 100.01) < 1e-8);
});
test('slowest one percent, quantiles and spikes', () => {
  const result = analyzeCsv(csv(Array(594).fill(1000).concat(Array(6).fill(10000))));
  assert.equal(result.low, 0.1);
  assert.equal(result.p95, 1000);
  assert.equal(result.p99, 10000);
  assert.equal(result.spikes, 599);
});
test('accepts FrameTime and rejects bad, mixed, short and discontinuous data', () => {
  assert.ok(analyzeCsv(csv(Array(61).fill(10000), 'FrameTime')).low > 0);
  assert.throws(() => analyzeCsv(csv([10, NaN])));
  assert.throws(() => analyzeCsv(csv(Array(10).fill(10))));
  assert.throws(() => analyzeCsv(csv(Array(61).fill(10000)).replace('1,abc,30.000,', '2,abc,30.000,')));
  const mixed =
    csv(Array(61).fill(10000)) +
    '\n' +
    csv(Array(61).fill(10000)).split('\n').slice(1).join('\n').replaceAll('1,abc,', '2,def,');
  assert.ok(analyzeCsv(mixed, { processId: 1, swapchain: 'abc' }).low > 0);
  assert.throws(() => analyzeCsv(csv(Array(61).fill(10000)).replace('1,abc,30.000,', '1,abc,35.000,')));
});
test('requires alternating matched pairs and evaluates clear loss and uncertainty', () => {
  const pair = (b, c, order) => ({ baseline: run(b), condition: run(c), order });
  const pairs = [
    pair(100, 95, ['baseline', 'condition']),
    pair(100, 95, ['condition', 'baseline']),
    pair(100, 95, ['baseline', 'condition']),
  ];
  assert.equal(compare(pairs).verdict, 'fail');
  assert.equal(compare(pairs.map((p) => ({ ...p, condition: run(99) }))).verdict, 'pass');
  assert.equal(compare(pairs.map((p) => ({ ...p, condition: run(97) }))).verdict, 'inconclusive');
  assert.throws(() => compare(pairs.slice(0, 2)));
  assert.throws(() => compare(pairs.map((p) => ({ ...p, order: ['baseline', 'condition'] }))));
});
