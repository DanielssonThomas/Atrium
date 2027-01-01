// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { expect, it, vi } from 'vitest';
import { Profiles } from '../profiles.svelte';
import ProfilesOrganism from '../ProfilesOrganism.svelte';
import { preview, defaults } from '../identity';

const identity = {
  schema: 1,
  version: 1,
  name: 'Daybreak',
  ...defaults,
  guidance: 'Write briefly.',
  modes: [{ id: 'calm', name: 'Calm', guidance: 'Use simple language.' }],
};

it('rejects invisible petals, malformed overrides and credentials before replacing the current style', () => {
  localStorage.clear();
  const profiles = new Profiles();
  profiles.select(profiles.install(preview(JSON.stringify(identity))));
  profiles.choose('calm');
  const previous = profiles.mode;
  if (!previous) throw Error('Expected selected mode');
  expect(() => profiles.apply({ ...previous, pearl: '#17181d', silver: '#17181d' })).toThrow(/contrast/i);
  expect(() =>
    preview(JSON.stringify({ ...identity, guidance: 'sk-live-example000000000000000' })),
  ).toThrow();
  expect(profiles.mode).toEqual(previous);
  expect(new Profiles().mode).toEqual(previous);
});

it('inspects one local notebook without writes, hides protected data and refuses stale approval', async () => {
  localStorage.clear();
  const profiles = new Profiles();
  const target = document.createElement('div');
  const migrate = vi.fn();
  const props = { profiles, migrate };
  const page = mount(ProfilesOrganism, { target, props });
  const click = (label: string) => {
    const control = [...target.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    expect(control, label).toBeDefined();
    control?.click();
    flushSync();
  };
  try {
    click('Migrate notebook');
    const input = target.querySelector('input[type=file]') as HTMLInputElement;
    const notebook = [
      { kind: 'preference', text: ' Tea with milk ' },
      { kind: 'credential', text: 'hidden-canary' },
      { kind: 'unknown', text: 'Unreviewed' },
      { kind: 'fact', text: 'Favorite fruit is pear' },
    ];
    const file = { size: 500, text: async () => JSON.stringify({ identity, notebook }) };
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await vi.waitFor(() => expect(target.textContent).toContain('Tea with milk'));
    expect(target.textContent).not.toContain('hidden-canary');
    for (const status of ['Rewritten', 'Retained', 'Excluded', 'Unresolved'])
      expect(target.textContent).toContain(status);
    expect(localStorage.length).toBe(0);
    expect(migrate).not.toHaveBeenCalled();
    const choose = target.querySelector(
      'input[type=checkbox]:not(:checked):not(:disabled)',
    ) as HTMLInputElement;
    choose.click();
    flushSync();
    notebook[0].text = 'Changed record';
    click('Approve import');
    await vi.waitFor(() => expect(target.textContent).toMatch(/changed/i));
    expect(profiles.all).toHaveLength(1);
    expect(localStorage.length).toBe(0);
    expect(migrate).not.toHaveBeenCalled();
    click('Cancel');
    expect(profiles.current.id).toBe('atrium');
  } finally {
    await unmount(page);
  }
});
it('requires a new file handle even if WebView2 retains the old snapshot', async () => {
  localStorage.clear();
  const profiles = new Profiles();
  const target = document.createElement('div');
  const migrate = vi.fn();
  const app = mount(ProfilesOrganism, { target, props: { profiles, migrate } });
  const click = (label: string) => {
    const button = [...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
    expect(button).toBeDefined();
    button?.click();
    flushSync();
  };
  const upload = (text: string) => {
    const input = target.querySelector('input[type=file]') as HTMLInputElement;
    const file = {
      size: 300,
      text: async () => JSON.stringify({ identity, notebook: [{ kind: 'fact', text }] }),
    };
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  try {
    click('Migrate notebook');
    upload('Before');
    await vi.waitFor(() => expect(target.textContent).toContain('Before'));
    click('Approve import');
    await vi.waitFor(() => expect(target.textContent).toContain('Reselect'));
    expect(migrate).not.toHaveBeenCalled();
    upload('After');
    await vi.waitFor(() => expect(target.textContent).toMatch(/source changed/i));
    expect(migrate).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  } finally {
    await unmount(app);
  }
});
