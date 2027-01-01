import type { MemoryReport } from './report';

type Day = MemoryReport['days'][number];
const count = (value: number) => Number.isSafeInteger(value) && value >= 0;

/** Export only the public aggregate fields, never arbitrary report content. */
export function activityCsv(days: Day[]): string {
  const rows = days.filter((day) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) return false;
    const parsed = new Date(`${day.date}T00:00:00Z`);
    return (
      !Number.isNaN(parsed.valueOf()) &&
      parsed.toISOString().slice(0, 10) === day.date &&
      count(day.turns) &&
      (day.tokens === null || count(day.tokens))
    );
  });
  return `date,settled_turns,reported_tokens\r\n${rows
    .map((day) => `${day.date},${day.turns},${day.tokens ?? ''}\r\n`)
    .join('')}`;
}
