import type { Rect, View, Mode } from '../../native';

export function place(stage: Rect, mode: Mode, expansion: number, slide: number, full: View | null) {
  if (full) return { a: full === 'a' ? stage : null, b: full === 'b' ? stage : null, card: null };
  const { x, y, width, height } = stage;
  const gap = 12;
  const cardWidth = Math.min(246, Math.round(width * 0.25));
  const cardHeight = Math.min(162, height);
  const card = {
    width: cardWidth,
    height: cardHeight,
    x: x + width - cardWidth,
    y: y + Math.round((height - cardHeight) / 2),
  };
  if (mode === 'anchored') {
    const available = width - cardWidth - gap * 2;
    const shift = Math.max(0, Math.min(available * 0.2, available / 2 - 200));
    const left = Math.round(available / 2 + shift * expansion);
    return {
      a: { x, y, width: left, height },
      b: { x: x + left + gap, y, width: available - left, height },
      card,
    };
  }
  const w = Math.round(width * 0.61);
  const h = Math.round(height * 0.78);
  return {
    a: { x, y, width: w, height: h },
    b: { x: x + width - w, y: y + height - h, width: w, height: h },
    card: {
      ...card,
      y: y + Math.min(height - cardHeight, Math.round(height * 0.06)),
      x: x + Math.round((width - cardWidth) * slide),
    },
  };
}
