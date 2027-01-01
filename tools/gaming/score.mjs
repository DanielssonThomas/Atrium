import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// CSV fields may be quoted and may contain commas or newlines.
function rows(text) {
  const result = [];
  let row = [],
    field = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field.replace(/\r$/, ''));
      result.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (quoted) throw Error('Malformed CSV');
  if (field || row.length) {
    row.push(field.replace(/\r$/, ''));
    result.push(row);
  }
  return result;
}
const median = (values) => {
  const a = [...values].sort((x, y) => x - y),
    m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
};
const spread = (a) => ({ min: Math.min(...a), max: Math.max(...a) });

export function analyzeCsv(text, selection = {}) {
  const records = rows(text.replace(/^\uFEFF/, ''));
  const headers = records.shift()?.map((x) => x.trim());
  if (!headers) throw Error('Empty CSV');
  const find = (name) => headers.findIndex((field) => field.toLowerCase() === name.toLowerCase());
  const pid = find('ProcessID'),
    swap = find('SwapChainAddress'),
    time = find('TimeInSeconds');
  const frame = find('MsBetweenPresents') >= 0 ? find('MsBetweenPresents') : find('FrameTime');
  if ([pid, swap, time, frame].some((x) => x < 0)) throw Error('Missing required CSV columns');
  let identity,
    previous,
    duration = 0;
  const frames = [];
  for (const row of records) {
    if (row.length === 1 && row[0] === '') continue;
    if (row.length !== headers.length) throw Error('Incomplete CSV row');
    if (selection.processId != null && row[pid] !== String(selection.processId)) continue;
    if (selection.swapchain != null && row[swap].toLowerCase() !== String(selection.swapchain).toLowerCase())
      continue;
    if (!row[pid] || !row[swap]) throw Error('Missing process or swapchain');
    const id = JSON.stringify([row[pid], row[swap].toLowerCase()]);
    if (identity && identity !== id) throw Error('Multiple processes or swapchains; select one explicitly');
    identity = id;
    if (!row[time].trim() || !row[frame].trim()) throw Error('Missing timing data');
    const t = Number(row[time]),
      ms = Number(row[frame]);
    if (!Number.isFinite(t) || !Number.isFinite(ms) || ms <= 0) throw Error('Invalid timing data');
    if (previous != null) {
      const delta = (t - previous) * 1000;
      if (delta <= 0 || Math.abs(delta - ms) > Math.max(5, ms * 0.05))
        throw Error('Discontinuous timing data');
      duration += delta / 1000;
      frames.push(ms);
    }
    previous = t;
  }
  if (duration < 600 || !frames.length) throw Error('Less than 600 seconds of contiguous samples');
  frames.sort((a, b) => a - b);
  const worst = frames.slice(-Math.ceil(frames.length * 0.01));
  const percentile = (p) => frames[Math.ceil(frames.length * p) - 1];
  return {
    seconds: duration,
    frames: frames.length,
    low: 1000 / (worst.reduce((a, b) => a + b, 0) / worst.length),
    p95: percentile(0.95),
    p99: percentile(0.99),
    spikes: frames.filter((x) => x > 50).length,
  };
}

export function compare(pairs) {
  if (!Array.isArray(pairs) || pairs.length < 3) throw Error('At least three matched pairs are required');
  let last;
  for (const p of pairs) {
    const order = JSON.stringify(p.order);
    if (!['["baseline","condition"]', '["condition","baseline"]'].includes(order) || order === last)
      throw Error('Pair order must alternate');
    if (![p.baseline?.low, p.condition?.low].every((x) => Number.isFinite(x) && x > 0))
      throw Error('Invalid run');
    last = order;
  }
  const baseline = pairs.map((p) => p.baseline.low),
    condition = pairs.map((p) => p.condition.low);
  const loss = 100 * (1 - median(condition) / median(baseline));
  const pairLoss = pairs.map((p) => 100 * (1 - p.condition.low / p.baseline.low));
  const range = spread(pairLoss);
  // Conservative fixed margin and paired range are a screening rule, not statistical confidence.
  const verdict =
    loss < 2.5 && range.max < 2.5 ? 'pass' : loss > 3.5 && range.min > 3.5 ? 'fail' : 'inconclusive';
  return {
    pairs,
    baselineMedian: median(baseline),
    baselineSpread: spread(baseline),
    conditionMedian: median(condition),
    conditionSpread: spread(condition),
    lossPercent: loss,
    pairedLossPercent: pairLoss,
    verdict,
    limitation:
      'Screening only: repeat noisy or borderline results. A score cannot establish controlled conditions, clean baseline, process accounting, or qualify the configuration.',
  };
}

function main() {
  const manifestPath = process.argv[2];
  if (!manifestPath || process.argv.length !== 3)
    throw Error('Usage: node tools/gaming/score.mjs manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!Array.isArray(manifest.pairs)) throw Error('Manifest requires pairs');
  const load = (spec) => {
    if (!spec || typeof spec.file !== 'string')
      throw Error('Each run needs file, processId and swapchain selectors');
    return analyzeCsv(readFileSync(resolve(dirname(resolve(manifestPath)), spec.file), 'utf8'), spec);
  };
  const pairs = manifest.pairs.map((p) => ({
    order: p.order,
    baseline: load(p.baseline),
    condition: load(p.condition),
  }));
  console.log(JSON.stringify(compare(pairs), null, 2));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`Analysis failed: ${error.code ? 'Cannot read or parse input' : error.message}`);
    process.exitCode = 1;
  }
}
