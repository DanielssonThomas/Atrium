// @vitest-environment jsdom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, expect, it, vi } from 'vitest';
import WakeMolecule from './WakeMolecule.svelte';
import type { WakeControls } from './controls';
import { setup } from './testWake';

let component: ReturnType<typeof mount>;
function controls(overrides: Partial<WakeControls> = {}): WakeControls {
  return {
    name: 'Atrium',
    phrase: 'Atrium',
    longer: false,
    enabled: false,
    status: 'Off',
    available: true,
    device: 'USB microphone',
    calibrated: false,
    count: 0,
    calibrating: false,
    ready: false,
    busy: false,
    hits: 0,
    setLonger: vi.fn(),
    toggle: vi.fn(),
    calibrate: vi.fn(),
    sample: vi.fn(),
    apply: vi.fn(),
    cancel: vi.fn(),
    remove: vi.fn(),
    ...overrides,
  };
}
function show(wake: WakeControls) {
  component = mount(WakeMolecule, { target: document.body, props: { wake } });
  flushSync();
}
function button(label: string) {
  const found = [...document.querySelectorAll('button')].find((item) => item.textContent?.trim() === label);
  if (!found) throw new Error(`Missing ${label}`);
  return found;
}
afterEach(() => {
  if (component && document.body.childNodes.length) unmount(component);
  document.body.innerHTML = '';
});
it('explains experimental opt-in and delegates the controls', () => {
  const wake = controls();
  show(wake);
  expect(document.body.textContent).toMatch(/experimental/i);
  expect(document.body.textContent).toMatch(/minimized/i);
  expect(document.body.textContent).toMatch(/off.*launch/i);
  expect(document.body.textContent).toMatch(/pause.*listening/i);
  expect(document.body.textContent).toMatch(/local/i);
  button('Enable wake').click();
  expect(wake.toggle).toHaveBeenCalledOnce();
  const checkbox = document.querySelector('input[type=checkbox]') as HTMLInputElement;
  checkbox.checked = true;
  checkbox.dispatchEvent(new Event('change', { bubbles: true }));
  expect(wake.setLonger).toHaveBeenCalledWith(true);
});
it('shows calibration progress and gates actions until ready', () => {
  const wake = controls({ enabled: true, calibrating: true, count: 3 });
  show(wake);
  expect(document.body.textContent).toMatch(/3\s*\/\s*5/);
  expect(button('Apply calibration').disabled).toBe(true);
  button('Record example').click();
  button('Cancel').click();
  expect(wake.sample).toHaveBeenCalledOnce();
  expect(wake.cancel).toHaveBeenCalledOnce();
});
it('offers apply and deletion for calibration and disables busy actions', () => {
  const wake = controls({ enabled: true, calibrated: true, calibrating: true, count: 5, ready: true });
  show(wake);
  button('Apply calibration').click();
  button('Delete calibration').click();
  expect(wake.apply).toHaveBeenCalledOnce();
  expect(wake.remove).toHaveBeenCalledOnce();
});
it('prevents enabling without a device and recording while busy', () => {
  const wake = controls({ available: false, busy: true, calibrating: true });
  show(wake);
  expect(button('Enable wake').disabled).toBe(true);
  expect(button('Record example').disabled).toBe(true);
  expect(button('Apply calibration').disabled).toBe(true);
});

it('allows immediate cancellation during calibration and stops sampling when the drawer closes', async () => {
  const wake = controls({ calibrating: true, busy: true });
  show(wake);
  expect(button('Cancel').disabled).toBe(false);
  await unmount(component);
  expect(wake.cancel).toHaveBeenCalledOnce();
});

it('can disable wake while the detector is still starting', () => {
  const wake = controls({ enabled: true, busy: true });
  show(wake);
  button('Disable wake').click();
  expect(wake.toggle).toHaveBeenCalledOnce();
});

it('updates the visible count from the first detected example and enables apply after five', async () => {
  localStorage.clear();
  const { wake, receive } = setup();
  show(wake);
  button('Calibrate').click();
  flushSync();
  expect(document.body.textContent).toContain('Examples: 0 / 5');
  for (let i = 1; i <= 5; i++) {
    await wake.sample();
    receive();
    await vi.waitFor(() => expect(wake.count).toBe(i));
    flushSync();
    expect(document.body.textContent).toContain('Examples: ' + i + ' / 5');
  }
  expect(button('Apply calibration').disabled).toBe(false);
  button('Apply calibration').click();
  flushSync();
  expect(button('Delete calibration')).toBeDefined();
  button('Delete calibration').click();
  flushSync();
  expect(wake.calibrated).toBe(false);
});
