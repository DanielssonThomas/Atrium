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

test('moving windows clip stable page widths and settle back to responsive content', () => {
  const scene = (progress: number, moving = false) => place(stage, 'anchored', progress, 0, null, moving);
  const widest = scene(1).a?.width;
  expect(scene(0, true).a).toMatchObject({ viewport: widest });
  for (const progress of [-0.9, -0.5, 0.1, 0.8]) {
    const { a, b } = scene(progress, true);
    expect(a).toMatchObject({ viewport: widest });
    expect(b).toMatchObject({ viewport: widest });
    expect(a?.width).not.toEqual(b?.width);
  }
  for (const progress of [-1, 0, 1]) {
    expect(scene(progress).a).not.toHaveProperty('viewport');
    expect(scene(progress).b).not.toHaveProperty('viewport');
  }
});
