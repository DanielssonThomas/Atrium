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
