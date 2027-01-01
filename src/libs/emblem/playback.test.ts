// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { playback } from './playback';
import type { Scene } from './scene';

const fixture = vi.hoisted(() => ({
  draw: vi.fn(),
  disconnect: vi.fn(),
  visible: (_value: boolean) => {},
}));
vi.mock('./renderer', () => ({
  renderer: () => ({ draw: fixture.draw, dispose() {} }),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('stops idle draws under complete cover, resumes without catching up and cancels pending frames', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => new EventTarget());
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private callback: () => void) {}
      observe() {
        this.callback();
      }
      disconnect() {}
    },
  );
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) =>
    setTimeout(() => fn(performance.now()), 16),
  );
  vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  const canvas = document.createElement('canvas');
  Object.defineProperty(canvas, 'clientWidth', { value: 320 });
  const scene: Scene = {
    state: 'idle',
    compact: false,
    size: 100,
    level: 0,
    bass: 0,
    pearl: '#ffffff',
    silver: '#dddddd',
  };
  const view = playback(canvas, document.createElement('span'), undefined, (callback) => {
    fixture.visible = callback;
    return fixture.disconnect;
  });
  view.update(scene);
  vi.advanceTimersByTime(250);
  const before = fixture.draw.mock.calls.length;
  expect(before).toBeGreaterThanOrEqual(4);
  const time = fixture.draw.mock.calls.at(-1)?.[2];
  view.update(scene);
  fixture.visible(false);
  view.update({ ...scene, size: 90 });
  vi.advanceTimersByTime(5000);
  expect(fixture.draw).toHaveBeenCalledTimes(before);
  fixture.visible(true);
  vi.advanceTimersByTime(17);
  expect(fixture.draw).toHaveBeenCalledTimes(before + 1);
  expect(fixture.draw.mock.calls.at(-1)?.[2]).toBe(time);
  view.dispose();
  expect(fixture.disconnect).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(250);
  expect(fixture.draw).toHaveBeenCalledTimes(before + 1);
});
