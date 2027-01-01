// One definition supplies the advertised MCP input schema, runtime validator and UI types.
type Rule<T> = { schema: object; accepts(value: unknown): value is T };
type Infer<R> = R extends Rule<infer T> ? T : never;
function rule<T>(schema: object, check: (value: unknown) => boolean): Rule<T> {
  return { schema, accepts: (value): value is T => check(value) };
}
function record<T extends Record<string, Rule<unknown>>>(fields: T) {
  const keys = Object.keys(fields);
  return rule<{ [K in keyof T]: Infer<T[K]> }>(
    {
      type: 'object',
      additionalProperties: false,
      required: keys,
      properties: Object.fromEntries(keys.map((k) => [k, fields[k].schema])),
    },
    (v) =>
      !!v &&
      typeof v === 'object' &&
      !Array.isArray(v) &&
      Object.keys(v).length === keys.length &&
      keys.every((k) => Object.hasOwn(v, k) && fields[k].accepts((v as Record<string, unknown>)[k])),
  );
}
function options<const T extends readonly string[]>(...values: T) {
  return rule<T[number]>(
    { type: 'string', enum: values },
    (v) => typeof v === 'string' && values.includes(v),
  );
}
function text(maxLength: number) {
  return rule<string>(
    { type: 'string', minLength: 1, maxLength },
    (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= maxLength,
  );
}
const id = rule<string>(
  { type: 'string', pattern: '^[a-zA-Z0-9_-]{1,80}$' },
  (v) => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(v),
);
const integer = rule<number>(
  { type: 'integer', minimum: 0 },
  (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0,
);
const bounds = record({ x: integer, y: integer, width: integer, height: integer });
const content = record({
  kind: options('note', 'browser', 'gallery', 'gif', 'video', 'audio'),
  title: text(96),
  body: text(4096),
  source: text(128),
});
export const savedCard = record({
  id,
  contentVersion: integer,
  bounds,
  content,
  minimized: rule<boolean>({ type: 'boolean' }, (v) => typeof v === 'boolean'),
});
export type SavedCard = Infer<typeof savedCard>;
const variants = [
  record({ action: options('open'), id, content, bounds }),
  record({ action: options('replace'), id, content }),
  record({ action: options('place'), id, bounds }),
  record({ action: options('focus', 'close', 'minimize', 'restore', 'overlap', 'full'), id }),
];
export type Mutation = Infer<(typeof variants)[number]>;
export type Content = Infer<typeof content>;
export type Bounds = Infer<typeof bounds>;
const mutations = rule<Mutation[]>(
  {
    type: 'array',
    minItems: 1,
    maxItems: 32,
    items: { oneOf: variants.map((v) => v.schema) },
  },
  (v) =>
    Array.isArray(v) && v.length > 0 && v.length <= 32 && v.every((m) => variants.some((r) => r.accepts(m))),
);
const scope = { profile: id, version: rule<1>({ type: 'integer', const: 1 }, (v) => v === 1) };
export const snapshot = record(scope);
export const apply = record({ ...scope, epoch: id, revision: integer, operation: id, mutations });
export const events = record({ ...scope, epoch: id, after: integer });
export const query = record({ ...scope, epoch: id, id });
export const tools = [
  {
    name: 'stats.query',
    description:
      'Read the exact visible chart and filters pinned from Statistics. Requires separate desktop sharing. Use the chart id and epoch from workspace.snapshot.',
    inputSchema: query.schema,
  },
  {
    name: 'workspace.snapshot',
    description: 'Read measured card geometry and revision. Requires desktop approval.',
    inputSchema: snapshot.schema,
  },
  {
    name: 'workspace.apply',
    description:
      'Edit cards in one batch using the latest revision. Use viewport CSS pixels. For browsers, source is an HTTPS URL. Opening a page needs user confirmation. Media files are chosen locally, body describes the requested sample. Never include a file path. Focus expands an anchor, full uses the canvas, restore returns to the layout.',
    inputSchema: apply.schema,
  },
  {
    name: 'workspace.events',
    description: 'Read layout receipts after a sequence number. On a gap fetch a fresh snapshot.',
    inputSchema: events.schema,
  },
];

export const mediaTypes: Record<Content['kind'], string> = {
  note: '',
  browser: '',
  gallery: 'image/jpeg,image/png,image/webp',
  gif: 'image/gif',
  video: 'video/mp4,video/webm',
  audio: 'audio/mpeg,audio/wav,audio/x-wav,audio/ogg,audio/webm,audio/mp4',
};
