import type { Route } from '../native';
export function selectRoutes(
  source: Route[],
  model: string,
  outcome: string,
  start: string,
  end: string,
  provider = '',
) {
  const rows = source.filter(
    (row) =>
      (!model || (row.model ?? '?') === model) &&
      (!provider || (row.provider ?? '?') === provider) &&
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
  const completed = rows.filter((r) => r.outcome === 'completed').reduce((n, r) => n + r.turns, 0);
  const unsuccessful = rows
    .filter((r) => ['failed', 'cancelled', 'interrupted'].includes(r.outcome))
    .reduce((n, r) => n + r.turns, 0);
  const unknown = turns - completed - unsuccessful;
  return { rows, turns, covered, tokens, completed, unsuccessful, unknown };
}

export const safeField = (name: string | null) =>
  name && /^[a-z0-9][a-z0-9.:_/-]*$/i.test(name) ? name : 'unknown';

export function routeCsv(rows: Route[]) {
  const header =
    'date_utc,configured_provider,model,outcome,settled_turns,reported_turns,input_tokens,output_tokens';
  const lines = rows.map(({ date, provider, model, outcome, turns, covered, input, output }) =>
    [
      safeField(date),
      safeField(provider),
      safeField(model),
      safeField(outcome),
      turns,
      covered,
      input,
      output,
    ].join(','),
  );
  return [header, ...lines, ''].join('\r\n');
}
