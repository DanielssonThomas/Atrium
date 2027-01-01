import type { Rect, View, Mode } from '../../native';

const gap = 12;
const cardSize = (width: number) => Math.min(246, Math.round(width * 0.25));
const browserSpace = (width: number) => width - cardSize(width) - gap * 2;

export function travel(width: number) {
  const available = browserSpace(width);
  return Math.max(0, Math.min(available * 0.2, available / 2 - 200));
}

export function place(
  stage: Rect,
  mode: Mode,
  expansion: number,
  slide: number,
  full: View | null,
  moving = false,
) {
  if (full) return { a: full === 'a' ? stage : null, b: full === 'b' ? stage : null, card: null };
  const { x, y, width, height } = stage;
  const cardWidth = cardSize(width);
  const cardHeight = Math.min(162, height);
  const card = {
    width: cardWidth,
    height: cardHeight,
    x: x + width - cardWidth,
    y: y + Math.round((height - cardHeight) / 2),
  };
  if (mode === 'anchored') {
    const available = browserSpace(width);
    const shift = travel(width);
    const left = Math.round(available / 2 + shift * expansion);
    // Clip the native windows during motion. Reflow content only at the endpoints.
    const clip = moving ? { viewport: Math.ceil(available / 2 + shift) } : {};
    return {
      a: { x, y, width: left, height, ...clip },
      b: { x: x + left + gap, y, width: available - left, height, ...clip },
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
