import type { MemoryReport } from './report';
export type Observation = MemoryReport['observations'][number];

export function observedDays(observations: Observation[]) {
  const byDate = new Map<string, Observation>();
  for (const point of observations) byDate.set(point.date, point);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function difference(start: number | null | undefined, end: number | null | undefined) {
  if (start == null || end == null) return 'unknown';
  const delta = end - start;
  return delta < 0 ? `decrease of ${-delta}` : delta > 0 ? `increase of ${delta}` : 'no net change';
}

export function count(value: number | null, label: string) {
  return value === null ? `${label} unknown` : `${value.toLocaleString()} ${label}`;
}

export function interval(days: Observation[], from: string, to: string) {
  const rows = days.filter((day) => day.date >= from && day.date <= to);
  const span = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  return { rows, gaps: Math.max(0, span - rows.length) };
}

// Export only observed daily totals. Restrict every cell even if a legacy row is malformed.
export function observedCsv(rows: Observation[]) {
  const cell = (n: number | null) => (n !== null && Number.isSafeInteger(n) && n >= 0 ? n : 'unknown');
  return [
    'date_utc,preferences,notes',
    ...rows
      .filter(({ date }) => /^\d{4}-\d{2}-\d{2}$/.test(date))
      .map(({ date, preferences, notes }) => [date, cell(preferences), cell(notes)].join(',')),
  ].join('\r\n');
}
