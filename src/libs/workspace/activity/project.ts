// Validate only the bounded projection requested by the review query. No URLs or commands.
type ObjectRow = Record<string, unknown>;
function object(value: unknown): ObjectRow {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error();
  return value as ObjectRow;
}
function label(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 512 || /[\p{Cc}\p{Cf}]/u.test(value))
    throw Error();
  return value;
}
function timestamp(value: unknown) {
  const iso = label(value);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(iso) || !Number.isFinite(Date.parse(iso)))
    throw Error();
  return iso;
}
function number(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw Error();
  return value;
}
function document(row: ObjectRow) {
  return {
    number: number(row.number),
    title: label(row.title),
    state: label(row.state),
    updated: timestamp(row.updatedAt),
  };
}
function repository(row: ObjectRow) {
  const name = label(row.nameWithOwner);
  if (!/^[\w.-]+\/[\w.-]+$/.test(name)) throw Error();
  return name;
}
function list(value: unknown, max: number) {
  const { nodes, totalCount } = object(value);
  if (
    !Array.isArray(nodes) ||
    nodes.length > max ||
    typeof totalCount !== 'number' ||
    !Number.isSafeInteger(totalCount) ||
    totalCount < nodes.length
  )
    throw Error();
  return { rows: nodes.map(object), total: totalCount };
}
export function parseProject(raw: string) {
  const value = object(JSON.parse(raw));
  if (value.errors) throw Error();
  const repo = object(object(value.data).repository);
  const pr = object(repo.pullRequest);
  const commits = object(pr.commits).nodes;
  if (!Array.isArray(commits) || commits.length !== 1) throw Error();
  const head = object(object(commits[0]).commit);
  const revision = label(head.oid);
  if (revision !== pr.headRefOid || !/^[0-9a-f]{40}$/.test(revision)) throw Error();
  const issues = list(pr.closingIssuesReferences, 12);
  const checks =
    head.statusCheckRollup === null
      ? { rows: [], total: 0 }
      : list(object(head.statusCheckRollup).contexts, 24);
  const runs = checks.rows
    .filter((row) => row.__typename === 'CheckRun')
    .map((row) => {
      const completed = row.status === 'COMPLETED';
      return {
        name: label(row.name),
        completed,
        result: completed ? label(row.conclusion) : label(row.status),
        at: completed ? timestamp(row.completedAt) : row.startedAt ? timestamp(row.startedAt) : null,
      };
    });
  return {
    repo: repository(repo),
    pr: document(pr),
    revision,
    issues: issues.rows.map((row) => ({ ...document(row), repo: repository(object(row.repository)) })),
    issueCount: issues.total,
    checkCount: checks.total,
    runs,
  };
}
