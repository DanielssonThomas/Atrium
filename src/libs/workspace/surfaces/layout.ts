import type { Bounds, SavedCard, Mutation } from './contract';

import type { Chart } from '../statistics/chart';
export type Card = SavedCard & { plot?: Chart };
export type Edit = Mutation & { plot?: Chart };
export type Scene = { cards: Card[]; expanded?: string; full?: string };
export type Placed = Card & { box: Bounds; base?: Bounds };
export const alternatives = ['focus', 'restore', 'minimize'];

export function change(scene: Scene, mutations: Edit[]) {
  const cards = [...scene.cards];
  let expanded = scene.expanded;
  let full = scene.full;
  let focus: string | undefined;
  for (const m of mutations) {
    const index = cards.findIndex((c) => c.id === m.id);
    const card = cards[index];
    if ('bounds' in m && (!m.bounds.width || !m.bounds.height)) throw Error('Empty bounds');
    if (m.action === 'open') {
      if (card || cards.length >= 12) throw Error('Duplicate or too many cards');
      cards.push({
        ...(m.plot ? { plot: m.plot } : {}),
        id: m.id,
        contentVersion: 1,
        bounds: m.bounds,
        content: m.content,
        minimized: false,
      });
      continue;
    }
    if (card?.plot && m.action === 'replace' && m.plot) {
      cards[index] = { ...card, plot: m.plot, contentVersion: card.contentVersion + 1 };
      continue;
    }
    if (!card || (card.plot && m.action === 'replace')) throw Error('Unknown card');
    const anchored = card.content.kind === 'browser';
    if (anchored && (m.action === 'place' || m.action === 'overlap')) return null;
    if (m.action === 'full') {
      if (!anchored || card.minimized) throw Error('A visible browser is required');
      full = focus = m.id;
      continue;
    }
    if (m.id === full && m.action === 'restore') {
      full = undefined;
      continue;
    }
    if (m.id === full || m.action === 'focus') full = undefined;
    if (m.id === expanded && m.action !== 'focus') expanded = undefined;
    if (m.id === focus && (m.action === 'close' || m.action === 'minimize')) focus = undefined;
    if (m.action === 'close') cards.splice(index, 1);
    else if (m.action === 'replace')
      cards[index] = { ...card, content: m.content, contentVersion: card.contentVersion + 1 };
    else if (m.action === 'place') cards[index] = { ...card, bounds: m.bounds };
    else if (m.action === 'focus' || m.action === 'overlap') {
      if (m.action === 'overlap' && cards.some((c) => c.content.kind === 'browser' && !c.minimized))
        return null;
      focus = card.id;
      if (anchored) {
        cards[index] = { ...card, minimized: false };
        expanded = card.id;
      } else {
        cards.splice(index, 1);
        cards.push({ ...card, minimized: false });
      }
    } else cards[index] = { ...card, minimized: m.action === 'minimize' };
  }
  if (cards.filter((c) => c.content.kind === 'browser').length > 2) throw Error('Too many anchors');
  return { scene: { cards, expanded, full }, focus };
}

function clamp(box: Bounds, safe: Bounds): Bounds {
  const width = Math.min(safe.width, Math.max(216, box.width));
  const height = Math.min(safe.height, Math.max(110, box.height));
  return {
    width,
    height,
    x: Math.max(safe.x, Math.min(box.x, safe.x + safe.width - width)),
    y: Math.max(safe.y, Math.min(box.y, safe.y + safe.height - height)),
  };
}

export function layout(scene: Scene, safe: Bounds, subject?: string, pins?: Set<string>): Placed[] {
  const { cards } = scene;
  const expanded =
    subject && !pins?.size && cards.some((c) => c.id === subject && c.content.kind === 'browser')
      ? subject
      : scene.expanded;
  if (scene.full) return cards.map((c) => ({ ...c, minimized: c.id !== scene.full, box: safe }));
  const anchors = cards.filter((c) => c.content.kind === 'browser' && !c.minimized);
  const gap = 10;
  const width = anchors.length
    ? Math.max(0, Math.min(safe.width - 216 - gap, Math.round(safe.width * (expanded ? 0.65 : 0.36))))
    : 0;
  const shift = width ? width + gap : 0;
  const area = { ...safe, x: safe.x + shift, width: safe.width - shift };
  const height = Math.max(
    0,
    Math.floor((safe.height - gap * (anchors.length - 1)) / Math.max(1, anchors.length)),
  );
  const placed: Placed[] = cards.map((c) => {
    const i = anchors.indexOf(c);
    const box = i < 0 ? clamp(c.bounds, area) : { x: safe.x, y: safe.y + i * (height + gap), width, height };
    return { ...c, box };
  });
  const active = placed.find((c) => c.id === subject);
  if (active && active.content.kind !== 'browser' && !pins?.has(active.id)) {
    const { x, y, width, height } = active.box;
    const zoom = clamp(
      { x: x - width * 0.12, y: y - height * 0.12, width: width * 1.24, height: height * 1.24 },
      area,
    );
    if (!placed.some((c) => !c.minimized && pins?.has(c.id) && overlaps(c.box, zoom))) {
      active.base = active.box;
      active.box = zoom;
    }
  }
  return placed;
}
export function overlaps(a: Bounds, b: Bounds) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
