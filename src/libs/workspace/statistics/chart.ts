import { safeField } from '../routes';
import type { Route, RouteFilter } from '../../native';

const metrics = {
  tokens: ['Reported usage', 'tokens'],
  completed: ['Completed', 'turns'],
  unsuccessful: ['Failed, cancelled or interrupted', 'turns'],
  allowance: ['Last reported account allowance', 'tokens'],
  estimate: ['Estimated cost', 'µUSD'],
  settled: ['Settled charges', 'µUSD'],
  cpu: ['CPU time', 'ms'],
  gpu: ['GPU time', 'ms'],
  inference: ['Inference time', 'ms'],
  ram: ['Peak memory', 'MiB'],
} as const;

export type Metric = keyof typeof metrics;
export const choices = Object.entries(metrics);
export type Chart = ReturnType<typeof chart>;
export const valueLabel = (value: number | null, unit: string) =>
  value == null ? 'Unknown' : `${value.toLocaleString()} ${unit}`;

function rollup(rows: Route[], metric: Metric) {
  let total = 0,
    covered = 0,
    value = 0;
  let observed = 0,
    reset: number | null = null;
  let invalid = false;
  const routes = new Set<string>();
  for (const row of rows) {
    total += row.turns;
    if (metric === 'tokens') {
      covered += row.covered;
      if (row.covered && (row.input == null || row.output == null)) invalid = true;
      value += (row.input ?? 0) + (row.output ?? 0);
    } else if (metric === 'completed' || metric === 'unsuccessful') {
      if (row.outcome === 'unknown') continue;
      covered += row.turns;
      if ((metric === 'completed') === (row.outcome === 'completed')) value += row.turns;
    } else {
      const reading = row.signals?.[metric];
      if (!reading) continue;
      covered += reading.covered;
      if (!reading.covered) continue;
      if (reading.value == null) {
        invalid = true;
        continue;
      }
      if (metric === 'allowance') {
        routes.add(JSON.stringify([row.provider, row.model]));
        const stamp = row.signals?.observed ?? 0;
        if (stamp === observed && value !== reading.value) invalid = true;
        if (stamp >= observed) {
          observed = stamp;
          value = reading.value;
          reset = row.signals?.reset ?? null;
        }
      } else if (metric === 'ram') value = Math.max(value, reading.value);
      else value += reading.value;
    }
  }
  const known = covered && !invalid && routes.size <= 1 && Number.isSafeInteger(value);
  return {
    total,
    covered,
    value: known ? value : null,
    observed: known && observed ? observed : null,
    reset: known ? reset : null,
  };
}

export function chart(rows: Route[], filter: RouteFilter, metric: Metric, read: number) {
  const groups = new Map<string, Route[]>();
  for (const row of rows) {
    const group = groups.get(row.date) ?? [];
    group.push(row);
    groups.set(row.date, group);
  }
  const dates = [...groups.keys()].sort();
  const from = filter.from || dates[0] || '';
  const through = filter.through || dates.at(-1) || '';
  const [label, unit] = metrics[metric];
  const summary = rollup(rows, metric);
  const days = dates.slice(-366).map((date) => ({ date, ...rollup(groups.get(date) ?? [], metric) }));
  return {
    ...summary,
    days,
    from,
    through,
    metric,
    label,
    unit,
    read,
    filter,
    source: 'Local conversation receipts',
    zone: 'UTC',
    truncated: dates.length > days.length,
  };
}

export function shareable(data: Chart) {
  const span = Date.parse(data.through) - Date.parse(data.from);
  return (
    data.total > 0 &&
    span >= 0 &&
    span < 366 * 86400000 &&
    !data.truncated &&
    Object.values(data.filter).every((v) => v.length <= 128)
  );
}

export function chartCsv(data: Chart) {
  const lines = data.days.map((d) =>
    [
      safeField(d.date),
      data.metric,
      data.unit,
      d.value ?? 'unknown',
      d.covered,
      d.total,
      d.observed ?? '',
      d.reset ?? '',
      safeField(data.filter.provider || 'all'),
      safeField(data.filter.model || 'all'),
      safeField(data.filter.outcome || 'all'),
      data.read,
    ].join(','),
  );
  return [
    'date_utc,metric,unit,value,reported_turns,turns,observed_epoch,reset_epoch,provider,model,outcome,read_epoch_ms',
    ...lines,
    '',
  ].join('\r\n');
}
