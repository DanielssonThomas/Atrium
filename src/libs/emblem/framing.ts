// Half-width at the focal plane in design units. The widest sweep of
// the oblique camera occurs halfway through the flight.
export function viewSpan(progress: number, size: number, compact: number, glass: number) {
  const start = 440 + 115 * glass;
  const end = 355 - 120 * compact;
  const sweep = 285 * Math.sin(progress * Math.PI) ** 2;
  const fit = start * (1 - progress) + end * progress + sweep;
  const preferred = fit * (1 + (75 / size - 1) * (1 - compact));
  // Leave the smallest safe margin at full size.
  const envelope = (422 + 120 * glass) * (1 - progress) + 234 * progress + sweep;
  return Math.max(preferred, envelope);
}

export function approach(value: number, target: number, seconds: number, reduced: boolean) {
  if (reduced || Math.abs(value - target) < 0.001) return target;
  return value + (target - value) * (1 - Math.exp(-seconds / 0.075));
}
