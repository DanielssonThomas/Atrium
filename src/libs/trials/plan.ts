export type Step = {
  kind: 'intended' | 'negative';
  condition: string;
  distance: string;
  delivery: string;
};

const conditions = ['Quiet', 'Room noise with conversation', 'Music through speakers'];
const distances = ['0.4 m', '2 m'];
const deliveries = [
  'Speak ordinarily',
  'Speak softly',
  'Speak quickly',
  'Change the stress',
  'Embed in a request',
];
const categories = [
  'Similar words',
  'Initials or numbers',
  'Incidental mentions',
  'Speaker playback',
  'Unrelated requests including inactive names',
];

export const plan: readonly Step[] = [
  ...conditions.flatMap((condition) =>
    distances.flatMap((distance) =>
      deliveries.flatMap((delivery) =>
        Array.from({ length: 2 }, (): Step => ({ kind: 'intended', condition, distance, delivery })),
      ),
    ),
  ),
  // Keep the room setup stable across categories and rotate the shorter group.
  ...conditions.flatMap((condition, room) =>
    categories.flatMap((delivery, group) =>
      Array.from({ length: (room + group) % 3 === 0 ? 6 : 7 }, (): Step => ({
        kind: 'negative',
        condition,
        distance: 'Any',
        delivery,
      })),
    ),
  ),
];

function csvCell(value: string | number | boolean): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function reportCsv(counts: readonly number[], calibrated: boolean): string {
  if (
    counts.length > plan.length ||
    Array.from(counts).some((count) => !Number.isSafeInteger(count) || count < 0)
  ) {
    throw new RangeError('Trial counts must be nonnegative safe integers within the plan');
  }
  const rows: (string | number | boolean)[][] = [
    [
      'ordinal',
      'kind',
      'condition',
      'distance',
      'delivery',
      'calibration',
      'detector hits',
      'misses',
      'false activations',
      'extra hits',
    ],
  ];
  counts.forEach((hits, index) => {
    const step = plan[index];
    const intended = step.kind === 'intended';
    rows.push([
      index + 1,
      step.kind,
      step.condition,
      step.distance,
      step.delivery,
      calibrated,
      hits,
      intended && hits === 0 ? 1 : 0,
      intended ? 0 : hits,
      intended ? Math.max(0, hits - 1) : 0,
    ]);
  });
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
