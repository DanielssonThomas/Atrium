import type { Route } from '../native';
export function selectRoutes(source: Route[], model: string, outcome: string, start: string, end: string) {
  const rows = source.filter(
    (row) =>
      (!model || (row.model ?? '?') === model) &&
      (!outcome || row.outcome === outcome) &&
      (!start || row.date >= start) &&
      (!end || row.date <= end),
  );
  const turns = rows.reduce((n, r) => n + r.turns, 0);
  const covered = rows.reduce((n, r) => n + r.covered, 0);
  const tokens =
    !covered || rows.some((r) => r.covered > 0 && (r.input == null || r.output == null))
      ? null
      : rows.reduce((n, r) => n + (r.input ?? 0) + (r.output ?? 0), 0);
  return { rows, turns, covered, tokens };
}

export function routeCsv(rows: Route[]) {
  const header = 'date_utc,model,outcome,settled_turns,reported_turns,input_tokens,output_tokens';
  const safe = (name: string | null) => (name && /^[a-z0-9][a-z0-9.:_/-]*$/i.test(name) ? name : 'unknown');
  const lines = rows.map(({ date, model, outcome, turns, covered, input, output }) =>
    [safe(date), safe(model), safe(outcome), turns, covered, input, output].join(','),
  );
  return [header, ...lines, ''].join('\r\n');
}
