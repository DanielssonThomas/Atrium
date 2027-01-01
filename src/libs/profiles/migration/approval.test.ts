// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { approve, check, inspect } from './notebook';
import { Profiles } from '../profiles.svelte';
import { defaults } from '../identity';

it('pins the selected identity, imports private records once across interruption and separates activation', async () => {
  localStorage.clear();
  const profiles = new Profiles();
  const raw = JSON.stringify({
    identity: {
      schema: 1,
      version: 1,
      name: 'River',
      guidance: 'Give brief answers.',
      ...defaults,
      modes: [
        { id: 'one', name: 'One', guidance: 'Short answer' },
        { id: 'two', name: 'Two' },
      ],
    },
    notebook: [
      { kind: 'fact', text: ' Teal scarf ' },
      { kind: 'relationship', text: 'Milo coaches Sam' },
      { kind: 'preference', text: 'Tea with milk' },
      { kind: 'preference', text: 'sk-live-example0000000' },
      { kind: 'task', text: 'blocked-canary' },
    ],
  });
  const file = { size: raw.length, text: async () => raw } as File;
  const review = await inspect(file);
  expect(JSON.stringify(review.rows)).not.toMatch(/blocked-canary|sk-live/);
  const resume = () => approve(review, ['one'], [2, 3], false, 'atrium');
  const first = await resume();
  expect(first.records).toEqual([
    { index: 2, kind: 'relationship', text: 'Milo coaches Sam' },
    { index: 3, kind: 'preference', text: 'Tea with milk' },
  ]);
  const migrate = vi.fn().mockRejectedValueOnce(Error('interrupted'));
  await expect(check(review, first, migrate, true)).rejects.toThrow('interrupted');
  expect(profiles.all).toHaveLength(1);
  const second = await resume();
  expect(second.id).toBe(first.id);
  await check(review, second, migrate, true);
  expect(migrate).toHaveBeenLastCalledWith(first.id, first.digest, first.records, true);
  expect(profiles.current.id).toBe('atrium');
  const stale = structuredClone(second);
  stale.identity.name = 'Stale';
  await expect(check(review, stale, migrate)).rejects.toThrow(/selection changed/);
  expect(migrate).toHaveBeenCalledTimes(3);
  migrate.mockRejectedValueOnce(Error('Failed verification'));
  await expect(check(review, second, migrate)).rejects.toThrow('Failed verification');
  expect(profiles.current.id).toBe('atrium');
  await check(review, second, migrate);
  profiles.activateVerified(first.id, second.identity);
  expect(profiles.current.modes.map((m) => m.id)).toEqual(['one']);
  expect(profiles.current.guidance).toBe('');
  expect(profiles.exportPackage()).not.toMatch(/Milo|tea|scarf|blocked-canary/i);
  const restored = new Profiles();
  expect(restored.current.id).toBe(first.id);
  restored.select('atrium');
  expect(restored.all).toHaveLength(2);
  expect(await file.text()).toBe(raw);
});
