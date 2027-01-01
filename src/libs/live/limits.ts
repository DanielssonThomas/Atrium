import type { Limits } from '../native';
export type { Limits } from '../native';

export const fields = [
  ['idleSeconds', 'Inactivity (seconds)', false],
  ['sessionSeconds', 'Session (seconds)', false],
  ['dailyCents', 'Daily limit (USD)', true],
  ['monthlyCents', 'Monthly limit (USD)', true],
  ['warningPercent', 'Spending warning (%)', false],
] as const;

export type Draft = Record<keyof Limits, string>;

export function format(value: Limits): Draft {
  const draft = {} as Draft;
  for (const [key, , money] of fields) {
    draft[key] = money ? (value[key] / 100).toFixed(2) : String(value[key]);
  }
  return draft;
}

export function parse(draft: Draft): Limits | null {
  const limits = {} as Limits;
  for (const [key, , money] of fields) {
    const raw = draft[key].trim();
    if (!(money ? /^\d+(?:\.\d{1,2})?$/ : /^\d+$/).test(raw)) return null;
    const [whole, fraction = ''] = raw.split('.');
    const value = money ? Number(whole + fraction.padEnd(2, '0')) : Number(raw);
    if (value > 2147483647 || (!money && value === 0)) return null;
    if (key === 'warningPercent' && value >= 100) return null;
    limits[key] = value;
  }
  return limits;
}
