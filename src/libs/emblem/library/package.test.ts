import { it, expect } from 'vitest';
import { partition, png } from './extract';
import { encode, digest, resolveFinish, unpack, type Manifest } from './package';

const translucent = Uint8ClampedArray.from({ length: 8 * 8 * 4 }, (_, i) => (i % 4 === 3 ? 128 : i % 255));
const example: Manifest = {
  format: 'atrium-emblem/1.0',
  renderer: 'scatter/1',
  version: 1,
  name: 'Iris',
  credit: 'QA',
  rights: 'authorized',
  material: 'fixed',
  width: 8,
  height: 8,
  inherit: 'all',
  pixels: encode(translucent),
  ...partition(translucent, 8, 8),
};
const read = (extra: object = {}) => unpack(JSON.stringify({ ...example, ...extra }));

it('assigns every visible pixel once and keeps the central mark in one piece', () => {
  const { pixels, labels, bounds } = read();
  expect(Array.from(pixels)).toEqual(Array.from(translucent));
  expect(bounds.length).toBe(9);
  expect(labels[27]).toBe(labels[36]);
  expect(labels.every((v) => v > 0)).toBe(true);
});

it('preserves disconnected silhouettes and empty space', () => {
  const pixels = translucent.slice();
  for (let i = 0; i < 8; i++) pixels[i * 32 + 15] = 0;
  const { labels, bounds } = read({ pixels: encode(pixels), ...partition(pixels, 8, 8) });
  expect(bounds).toHaveLength(2);
  expect(labels[3]).toBe(0);
  expect(labels[0]).toBe(labels[58]);
  expect(labels[0]).not.toBe(labels[4]);
});

it('rejects broken references, extensions, missing owners and decoded overflow', () => {
  const labels = read().labels;
  labels[6] = 11;
  for (const invalid of [
    { labels: encode(labels) },
    { pieces: 25 },
    { pieces: 10 },
    { material: 'other' },
    { url: '../data' },
    { script: 'test' },
    { width: 385 },
    { height: 1e10 },
    { renderer: 'custom' },
    { format: 'atrium-emblem/2.0' },
    { inherit: 'none' },
    { pixels: '=' },
    { credit: '<svg>' },
  ]) {
    expect(() => read(invalid)).toThrow();
  }
});

it('bounds PNG size before decode and rejects animations', () => {
  const data = new ArrayBuffer(45),
    view = new DataView(data);
  for (const [i, n] of [0x89504e47, 0x0d0a1a0a, 13, 0x49484452, 3000, 128].entries())
    view.setUint32(i * 4, n);
  expect(() => png(data)).toThrow(/edges/);
  view.setUint32(16, 128);
  view.setUint32(37, 0x6163544c);
  expect(() => png(data)).toThrow(/static PNG/);
});

it('inherits every state and resolves finishes without changing the source', async () => {
  const text = JSON.stringify(example);
  const id = await digest(text);
  expect(id).toHaveLength(64);
  for (const finish of ['satin', 'polished', 'matte'] as const) {
    expect(resolveFinish('profile', finish)).toBe(finish);
    expect(resolveFinish('fixed', finish)).toBeNull();
    expect(resolveFinish('satin', finish)).toBe('satin');
  }
  expect(await digest(JSON.stringify(read().manifest))).toBe(id);
  expect(await digest(JSON.stringify({ ...example, version: 2 }))).not.toBe(id);
});
