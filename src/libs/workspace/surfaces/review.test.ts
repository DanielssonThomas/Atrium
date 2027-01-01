// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { chart } from '../statistics/chart';
import { Receipt } from './receipt.svelte';
import { layoutNotice } from './review';
import { Narration } from './narration.svelte';
import type { Scene } from './layout';

it('reviews only the live scene without opening missing media or private pages', () => {
  const stage = document.createElement('div');
  const kinds = ['note', 'gallery', 'gif', 'video', 'audio', 'browser', 'note'] as const;
  const cards = kinds.map((kind, i) => ({
    id: 's' + i,
    contentVersion: 3,
    minimized: false,
    content: {
      kind,
      title: 'Card ' + i,
      body: 'Description ' + i,
      source: kind === 'browser' ? 'file:///local' : 'Fixture',
    },
    bounds: { x: 1, y: 2, width: 280, height: 260 },
  }));
  const scene: Scene = { cards };
  scene.cards[6].plot = chart(
    [
      {
        date: '2026-03-01',
        model: 'a',
        provider: 'ollama',
        outcome: 'completed',
        turns: 5,
        covered: 2,
        input: 20,
        output: 22,
      },
    ],
    { model: '', provider: '', outcome: '', from: '', through: '' },
    'tokens',
    0,
  );
  const surfaces = cards.map((c) => ({
    id: c.id,
    kind: c.content.kind,
    contentVersion: 3,
    bounds: c.bounds,
    visibility: 'visible' as const,
    ready: c.content.kind === 'note',
  }));
  const measure = vi.fn(() => ({ safe: { x: 0, y: 0, width: 1100, height: 550 }, focus: null, surfaces }));
  for (const card of cards) {
    const node = document.createElement('article');
    node.dataset.surface = card.id;
    node.dataset.version = '3';
    stage.append(node);
  }
  const review = new Narration(() => ({ scene, stage, hidden: false, measure }));
  const manual = structuredClone(scene);
  for (const [i, card] of cards.entries()) {
    review.inspect(i);
    expect(review.reference?.id).toBe(card.id);
    expect(review.reference?.details).toContain(i === 6 ? '42 tokens' : card.content.body);
    if (i === 5) expect(review.reference?.status).toContain('Blocked');
    if (i > 0 && i < 5) expect(review.reference?.status).toContain('Choose');
  }
  scene.cards[5].content.source = 'https://example.com/private?token=redacted';
  const sample = document.createElement('span');
  sample.dataset.media = 'ready';
  stage.children[1].append(sample);
  review.inspect(1);
  expect(review.reference?.details).toBe(scene.cards[1].content.body);
  review.inspect(5);
  expect(review.reference?.status).toContain('approval');
  expect(review.reference?.source).toBe('https://example.com');
  scene.cards[5].content.source = 'file:///local';
  expect(layoutNotice({ status: 'unknown' })).toContain('unconfirmed');
  expect(layoutNotice({ status: 'denied' })).toContain('denied');
  expect(layoutNotice({ status: 'applied' })).toContain('readiness');
  expect(scene).toEqual(manual);
  expect(review.cue).toBeUndefined();
  expect(stage.querySelector('audio,video,img,iframe')).toBeNull();
  surfaces[0].contentVersion++;
  review.inspect(0);
  expect(review.reference?.status).toContain('Unconfirmed');
  review.changed({ cards: [] });
  expect(review.reference).toBeUndefined();
});
it('expires a layout observation without replay or a late success after disconnect', async () => {
  vi.useFakeTimers();
  try {
    const feedback = new Receipt();
    let finish!: (answer: object) => void;
    const operation = new Promise<object>((done) => {
      finish = done;
    });
    feedback.observe(operation);
    await vi.advanceTimersByTimeAsync(10000);
    expect(feedback.notice).toContain('unconfirmed');
    finish({ status: 'applied' });
    await Promise.resolve();
    expect(feedback.notice).toContain('unconfirmed');
    feedback.observe(Promise.resolve({ status: 'applied' }));
    feedback.clear();
    await Promise.resolve();
    expect(feedback.notice).toBe('');
  } finally {
    vi.useRealTimers();
  }
});
