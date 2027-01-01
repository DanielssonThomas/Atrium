/** Normalize reported context values without inventing a measurement. */
export function contextUsage(tokens: number | null, limit: number | null) {
  const used = tokens != null && Number.isFinite(tokens) && tokens >= 0 ? tokens : null;
  const capacity = limit != null && Number.isFinite(limit) && limit > 0 ? limit : null;
  const ratio = used != null && capacity != null ? used / capacity : null;
  return {
    used,
    capacity,
    remaining: used != null && capacity != null ? Math.max(0, capacity - used) : null,
    percent: ratio != null && Number.isFinite(ratio * 100) ? Math.round(ratio * 100) : null,
    fraction: ratio != null ? Math.min(1, ratio) : null,
  };
}
