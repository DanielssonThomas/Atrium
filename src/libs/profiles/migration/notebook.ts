import type { MigrationRecord, Services } from '../../native';
import { protectedText, requireValid, validateIdentity, type Identity } from '../identity';

export interface Proposal {
  index: number;
  status: 'Retained' | 'Rewritten' | 'Excluded' | 'Unresolved';
  reason: string;
  before?: string;
  record?: MigrationRecord;
}

function classify(row: unknown, index: number, seen: Set<string>): Proposal {
  const excluded = {
    index,
    status: 'Excluded',
    reason: 'Unsupported or protected data. No destination.',
  } as const;
  const unresolved = {
    index,
    status: 'Unresolved',
    reason: 'Check the source and resolve manually. No destination.',
  } as const;
  if (!row || typeof row !== 'object' || Object.keys(row).some((k) => k !== 'kind' && k !== 'text'))
    return excluded;
  const { kind, text: before } = row as Record<string, unknown>;
  if (
    typeof kind !== 'string' ||
    typeof before !== 'string' ||
    before.length > 240 ||
    protectedText(before) ||
    /[§@/\\<>\p{Cc}\p{Cf}]/u.test(before)
  )
    return excluded;
  if (['credential', 'hook', 'permission', 'task', 'instruction', 'path'].includes(kind)) return excluded;
  if (!['preference', 'fact', 'relationship', 'convention'].includes(kind)) return unresolved;
  const text = before.trim();
  if (!text || seen.has(text.toLowerCase())) return unresolved;
  seen.add(text.toLowerCase());
  return {
    index,
    status: text === before ? 'Retained' : 'Rewritten',
    before,
    record: { index, kind, text },
    reason:
      (text === before ? 'Compatible plain text' : 'Trim outer spaces') +
      (kind === 'preference' ? ' → USER.md' : ' → MEMORY.md'),
  };
}

export interface Review {
  identity: Identity;
  rows: Proposal[];
  source: File;
  revision: string;
}

export async function inspect(source: File): Promise<Review> {
  requireValid(source.size <= 65536, 'Use a JSON export of at most 64 KiB.');
  const revision = await source.text();
  let data: { identity: unknown; notebook: unknown[] };
  try {
    data = JSON.parse(revision);
  } catch {
    throw Error('Use a JSON export with identity and notebook.');
  }
  requireValid(
    data && Array.isArray(data.notebook) && data.notebook.length <= 256,
    'Use up to 256 notebook entries.',
  );
  const identity: unknown = data.identity;
  validateIdentity(identity);
  const seen = new Set<string>();
  const rows: Proposal[] = data.notebook.map((row: unknown, index: number) => classify(row, index + 1, seen));
  // Never project arbitrary keys or values into the preview.
  for (const key of Object.keys(data))
    if (!['identity', 'notebook'].includes(key)) {
      rows.push({
        index: rows.length + 1,
        status: 'Excluded',
        reason: 'Extra export field. No destination.',
      });
    }
  return { identity, rows, source, revision };
}

export async function fresh(review: Review) {
  const message = 'The source changed or became unavailable. Reopen it for a new review.';
  try {
    requireValid((await review.source.text()) === review.revision, message);
  } catch {
    throw Error(message);
  }
}

async function fingerprint(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(result), (v) => v.toString(16).padStart(2, '0')).join('');
}

export async function approve(
  review: Review,
  modes: string[],
  rows: number[],
  persona: boolean,
  owner: string,
) {
  await fresh(review);
  const identity = {
    ...review.identity,
    guidance: persona ? review.identity.guidance : '',
    modes: review.identity.modes.filter((mode) => modes.includes(mode.id)),
  };
  validateIdentity(identity);
  const records = review.rows.flatMap((row) => (row.record && rows.includes(row.index) ? [row.record] : []));
  const digest = await fingerprint([review.revision, identity, records, owner]);
  const key = 'atrium.migration.' + digest;
  const id = localStorage.getItem(key) ?? crypto.randomUUID();
  localStorage.setItem(key, id);
  return { id, digest, records, identity, key, owner };
}

export type Candidate = Awaited<ReturnType<typeof approve>>;

export async function check(
  review: Review,
  candidate: Candidate,
  migrate: Services['migrate'],
  stage = false,
) {
  const { id, digest, records, key, identity, owner } = candidate;
  requireValid(
    (await fingerprint([review.revision, identity, records, owner])) === digest,
    'The approved selection changed. Reopen the notebook and review the selection again.',
  );
  requireValid(localStorage.getItem(key) === id, 'The candidate changed. Review it again.');
  await fresh(review);
  if (stage) await migrate(id, digest, records, false);
  await migrate(id, digest, records, true);
  await fresh(review);
}
