// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { Profiles } from './profiles.svelte';
import { preview } from './identity';

const palette = { pearl: '#fcfcfc', silver: '#bbbbbb', finish: 'satin' };
const sample = {
  schema: 1,
  version: 1,
  name: 'Sample',
  guidance: 'Keep replies short.',
  ...palette,
  modes: [
    { id: 'plain', name: 'Plain', guidance: 'Use plain language.' },
    { id: 'detail', name: 'Detail', guidance: 'Explain fully.', silver: '#123abc' },
  ],
};

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

it('stages independently, remembers the selected mode and restores the neutral default', () => {
  const profiles = new Profiles();
  expect(profiles.current.id).toBe('atrium');
  expect(profiles.mode).toBeNull();
  const candidate = preview(JSON.stringify(sample));
  expect(localStorage.length).toBe(0);
  const id = profiles.install(candidate);
  const other = profiles.install(preview(JSON.stringify({ ...sample, name: 'Other', modes: [] })));
  expect(id).toMatch(/^[a-f0-9-]{36}$/);
  expect(other).not.toBe(id);
  expect(profiles.current.id).toBe('atrium');
  profiles.select(id);
  profiles.choose('detail');
  expect(profiles.mode).toMatchObject({ ...palette, silver: '#123abc' });
  profiles.choose('plain');
  expect(profiles.mode).toMatchObject(palette);
  expect(profiles.current.id).toBe(id);
  const resumed = new Profiles();
  expect(resumed.mode?.id).toBe('plain');
  resumed.select(other);
  expect(resumed.mode).toBeNull();
  expect(resumed.current.modes).toEqual([]);
  resumed.select(id);
  expect(resumed.mode?.id).toBe('plain');
  resumed.select('atrium');
  expect(resumed.current).toMatchObject({ pearl: '#f5f5f7', silver: '#acb4c3', modes: [] });
});

it.each([
  { schema: 2 },
  { id: crypto.randomUUID() },
  { name: '  ' },
  { guidance: 'x'.repeat(2001) },
  { guidance: 'Use @file:context.txt' },
  { modes: [{ ...sample.modes[0], guidance: '(@diff)' }] },
  { guidance: 'C:\\private\\file' },
  { credentials: {} },
  { pearl: ['#000000'] },
  { finish: 'script' },
  { modes: [sample.modes[0], sample.modes[0]] },
  { modes: [{ ...sample.modes[0], route: 'external' }] },
  { modes: [{ ...sample.modes[0], silver: 'url(file)' }] },
])('rejects invalid packages %o', (change) => {
  expect(() => preview(JSON.stringify({ ...sample, ...change }))).toThrow();
});

it('keeps the previous selection on unknown modes or failed saves', () => {
  const profiles = new Profiles();
  profiles.select(profiles.install(preview(JSON.stringify(sample))));
  profiles.choose('detail');
  expect(() => profiles.choose('missing')).toThrow();
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw Error('full');
  });
  expect(() => profiles.select('atrium')).toThrow();
  expect(profiles.mode?.id).toBe('detail');
  expect(new Profiles().mode?.id).toBe('detail');
});

it('protects corrupt state against overwrite', () => {
  const profiles = new Profiles();
  profiles.install(preview(JSON.stringify(sample)));
  const key = localStorage.key(0) ?? '';
  localStorage.setItem(key, 'invalid');
  const recovered = new Profiles();
  expect(recovered.current.id).toBe('atrium');
  expect(() => recovered.install(preview(JSON.stringify(sample)))).toThrow();
  expect(localStorage.getItem(key)).toBe('invalid');
});
it('inherits each field separately, persists local edits and resets only the active scope', () => {
  const profiles = new Profiles();
  profiles.select(profiles.install(preview(JSON.stringify(sample))));
  profiles.apply({ ...profiles.current, finish: 'matte', pearl: '#555555' });
  profiles.choose('detail');
  profiles.apply({ ...(profiles.mode ?? profiles.current), silver: '#010203' });
  const restored = new Profiles();
  expect(restored.mode).toMatchObject({ finish: 'matte', pearl: '#555555', silver: '#010203' });
  expect(JSON.parse(restored.exportPackage())).toEqual(sample);
  restored.apply(null);
  expect(restored.mode).toMatchObject({ pearl: '#555555', silver: '#123abc' });
  restored.choose('plain');
  expect(restored.mode).toMatchObject({ silver: palette.silver });
  restored.choose(null);
  restored.apply(null);
  expect(restored.current).toMatchObject(palette);
});
