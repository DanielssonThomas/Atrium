export const controls = [
  { key: 'rate', label: 'Speed', min: 0.5, max: 2 },
  { key: 'pitch', label: 'Pitch', min: 0.5, max: 2 },
  { key: 'volume', label: 'Volume', min: 0.1, max: 1 },
] as const;

export type Playback = Record<(typeof controls)[number]['key'], number>;

export function normalizePlayback(value?: unknown): Playback {
  const result = { rate: 1, pitch: 1, volume: 1 };
  if (value && typeof value === 'object') {
    for (const { key, min, max } of controls) {
      const field = (value as Record<string, unknown>)[key];
      if (typeof field === 'number' && field >= min && field <= max) result[key] = field;
    }
  }
  return result;
}
