// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { expect, it } from 'vitest';
import { Profiles } from './profiles.svelte';
import ProfilesOrganism from './ProfilesOrganism.svelte';

function render() {
  localStorage.clear();
  const profiles = new Profiles();
  const target = document.createElement('div');
  const ui = mount(ProfilesOrganism, { target, props: { profiles } });
  function click(label: string) {
    const button = [...target.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
    expect(button, label).toBeDefined();
    button?.click();
    flushSync();
  }
  function input(field: HTMLTextAreaElement | HTMLInputElement, value: string) {
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  }
  return { profiles, target, click, input, ui };
}
it('requires confirmation of preview, then a separate profile switch', () => {
  const { profiles, target, click, input, ui } = render();
  click('New profile');
  const name = target.getElementsByTagName('input')[0];
  input(name, 'Sample');
  click('Preview');
  expect(target.textContent).toContain('Sample');
  expect(localStorage.length).toBe(0);
  click('Cancel');
  expect(profiles.current.id).toBe('atrium');
  expect(localStorage.length).toBe(0);
  click('New profile');
  const next = target.getElementsByTagName('input')[0];
  input(next, 'Sample');
  click('Preview');
  click('Install');
  expect(profiles.current.id).toBe('atrium');
  const select = target.getElementsByTagName('select')[0];
  select.selectedIndex = 1;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  expect(profiles.current.id).toBe('atrium');
  click('Activate');
  expect(profiles.current.name).toBe('Sample');
  expect(target.querySelectorAll('select')).toHaveLength(1);
  unmount(ui);
});
it('previews a local file without installing or activating it', async () => {
  const { profiles, target, click, ui } = render();
  click('Import JSON');
  const input = target.querySelector('input[type=file]') as HTMLInputElement;
  const json = JSON.parse(profiles.exportPackage());
  json.name = 'Private sample';
  Object.defineProperty(input, 'files', { value: [{ size: 512, text: async () => JSON.stringify(json) }] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
  expect(target.textContent).toContain('Private sample');
  expect(profiles.all).toHaveLength(1);
  expect(profiles.current.id).toBe('atrium');
  unmount(ui);
});
it('reviews modes and applies guidance only to the selected mode', () => {
  const { profiles, target, click, input, ui } = render();
  click('New profile');
  const fields = target.getElementsByTagName('input');
  input(fields[0], 'Test');
  click('Add mode');
  input(fields[3], 'Brief');
  click('Preview');
  expect(target.textContent).toContain('Brief');
  click('Install');
  click('Activate');
  const mode = target.getElementsByTagName('select')[1];
  mode.selectedIndex = 1;
  mode.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
  expect(profiles.mode?.name).toBe('Brief');
  click('Edit style');
  input(target.getElementsByTagName('textarea')[0], 'Prefer concise replies.');
  click('Cancel');
  expect(profiles.mode?.guidance).toBe('');
  click('Edit style');
  input(target.getElementsByTagName('textarea')[0], 'Prefer concise replies.');
  click('Apply');
  expect(profiles.mode?.guidance).toBe('Prefer concise replies.');
  expect(profiles.current.guidance).toBe('');
  unmount(ui);
});
it('rejects unsupported imports before persistence', () => {
  const { profiles, target, click, input, ui } = render();
  click('Import JSON');
  input(target.getElementsByTagName('textarea')[0], JSON.stringify({ schema: 1, permissions: ['read'] }));
  click('Preview');
  expect(target.querySelector('[role=alert]')?.textContent).toMatch(/unexpected fields/i);
  expect(profiles.current.id).toBe('atrium');
  expect(localStorage.length).toBe(0);
  unmount(ui);
});
