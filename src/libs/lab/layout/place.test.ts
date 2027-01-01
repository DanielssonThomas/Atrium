import { expect, test } from 'vitest';
import { place } from './place';

const stage = { x: 16, y: 128, width: 728, height: 380 };

test('both overlap windows cross the center and the card traverses it', () => {
  const { a, b, card } = place(stage, 'overlap', 0, 0, null);
  const end = place(stage, 'overlap', 0, 1, null);
  if (!a || !b || !card || !end.card) throw new Error('Missing overlap surface');
  expect(a.x + a.width).toBeGreaterThan(b.x);
  expect(a.y + a.height).toBeGreaterThan(b.y);
  expect(card.x + card.width).toBeLessThan(380);
  expect(end.card.y + 32).toBeLessThan(b.y);
  expect(end.card.x).toBeGreaterThan(380);
});

test.each([728, 1188, 1889])('anchored panels stay disjoint through expansion at %d', (width) => {
  for (let step = -20; step <= 20; step++) {
    const { a, b, card } = place({ ...stage, width }, 'anchored', step / 20, 1, null);
    if (!a || !b || !card) throw new Error('Missing anchored surface');
    expect(a.x + a.width).toBeLessThan(b.x);
    expect(b.x + b.width).toBeLessThan(card.x);
    expect(card.x + card.width).toBeLessThanOrEqual(stage.x + width);
    for (const box of [a, b]) {
      expect(box.width).toBeGreaterThanOrEqual(200);
      expect(box.y).toBeGreaterThanOrEqual(64);
      expect(box.y + box.height).toBeLessThanOrEqual(stage.y + stage.height);
      expect(Object.values(box).every(Number.isInteger)).toBe(true);
    }
  }
  expect(place({ ...stage, width }, 'anchored', 1, 0, null).a?.width ?? 0).toBeGreaterThan(
    place({ ...stage, width }, 'anchored', 0, 0, null).a?.width ?? 0,
  );
});

test('full canvas temporarily hides siblings and the local card', () => {
  expect(place(stage, 'anchored', 0, 0, 'b')).toEqual({ a: null, b: stage, card: null });
});
