// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import Surfaces from './SurfacesOrganism.svelte';
import { Voice } from '../../voice';
import type { View } from './broker';
import type { Services } from '../../native';

it.each([6, 7])(
  'uses playback receipts to describe and restore %i surfaces without taking focus',
  async (size) => {
    const speak = vi.fn();
    const cancel = vi.fn();
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        constructor(public text: string) {}
      },
    );
    vi.stubGlobal(
      'speechSynthesis',
      Object.assign(new EventTarget(), {
        speak,
        cancel,
        getVoices: () => [{ voiceURI: 'local', default: true, localService: true, lang: 'en-US' }],
      }),
    );
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    const old = HTMLElement.prototype.checkVisibility;
    HTMLElement.prototype.checkVisibility = () => true;
    const safe = new DOMRect(24, 126, 1090, 460);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (!this.dataset.surface) return safe;
      const { left, top, width, height } = this.style;
      return new DOMRect(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height));
    });
    const target = document.createElement('main');
    document.body.append(target);
    const scope = { profile: 'atrium', version: 1 };
    let send!: (name: string, args: unknown) => object;
    localStorage.clear();
    const voice = new Voice({ prepare: vi.fn(), release: vi.fn(), transcribe: vi.fn() }, vi.fn());
    const client: Services['workspace'] = {
      connect: async (_, __, dispatch) => {
        send = dispatch;
        return () => {};
      },
    };
    const props = { ...scope, client, voice, hidden: false, context: 'active worker' };
    const app = mount(Surfaces, { target, props });
    const snapshot = () => send('workspace.snapshot', scope) as View & { epoch: string; revision: number };
    const button = (name: string) =>
      [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === name);
    const settle = async () => {
      flushSync();
      await tick();
      await tick();
      flushSync();
    };
    try {
      await settle();
      button('Allow layout tools')?.click();
      await settle();
      const { epoch, revision } = snapshot();
      const mutations = Array.from({ length: size }, (_, i) => ({
        action: 'open',
        id: 's' + i,
        content: { kind: 'note', title: 'Card ' + i, source: 'Fixture', body: 'Evidence ' + i },
        bounds: { x: 50 + (i % 4) * 245, y: 146 + Math.floor(i / 4) * 205, width: 225, height: 155 },
      }));
      send('workspace.apply', { ...scope, epoch, revision, operation: 'group', mutations });
      await settle();
      const original = snapshot().surfaces;
      expect(original).toHaveLength(size);
      const start = button('Narrate cards');
      expect(start).toBeDefined();
      start?.focus();
      start?.click();
      await settle();
      expect(target.querySelector('[data-narrated]')).toBeNull();
      for (let i = 0; i < size; i++) {
        const segment = speak.mock.calls[i][0];
        segment.onstart();
        await settle();
        expect(target.querySelector('[data-narrated]')?.getAttribute('data-surface')).toBe('s' + i);
        expect(target.querySelector('[aria-label="Spoken caption"]')?.textContent).toContain('Evidence ' + i);
        expect(document.activeElement).toBe(start);
        const box = snapshot().surfaces.find((c) => c.id === 's' + i)?.bounds;
        expect(box?.width).toBeGreaterThan(225);
        expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(safe.bottom);
        segment.onend();
        await settle();
      }
      expect(snapshot().surfaces).toEqual(original);
      const first = target.querySelector('[data-surface="s0"]');
      first?.querySelector<HTMLButtonElement>('[aria-label="Pin card"]')?.click();
      await settle();
      button('Narrate cards')?.click();
      const current = speak.mock.calls[size][0];
      current.onstart();
      await settle();
      expect(snapshot().surfaces[0].bounds).toEqual(original[0].bounds);
      current.onend();
      await settle();
      const next = speak.mock.calls[size + 1][0];
      next.onstart();
      await settle();
      next.onend();
      await settle();
      const third = speak.mock.calls[size + 2][0];
      third.onstart();
      await settle();
      target
        .querySelector('[data-surface="s2"] button')
        ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      await settle();
      expect(cancel).toHaveBeenCalledOnce();
      third.onend();
      await settle();
      expect(target.querySelector('[data-narrated]')).toBeNull();
      expect(first?.querySelector('[aria-label="Unpin card"]')).toBeTruthy();
      expect(snapshot().surfaces.find((c) => c.id === 's2')?.bounds).toEqual({
        ...original[2].bounds,
        x: (original[2].bounds?.x ?? 0) + 16,
      });
      expect(speak).toHaveBeenCalledTimes(size + 3);
      const updated = snapshot();
      const missing = {
        ...mutations[0],
        action: 'replace',
        content: { ...mutations[0].content, kind: 'video', body: 'do not speak this' },
      };
      send('workspace.apply', {
        ...scope,
        epoch,
        revision: updated.revision,
        operation: 'replace',
        mutations: [{ action: missing.action, id: missing.id, content: missing.content }],
      });
      await settle();
      expect(first?.textContent).toContain('Sample unavailable');
      button('Narrate cards')?.click();
      expect(speak.mock.calls.at(-1)?.[0].text).toContain('unavailable');
      expect(speak.mock.calls.at(-1)?.[0].text).not.toContain('do not speak');
      const queued = speak.mock.calls.at(-1)?.[0];
      queued.onstart();
      voice.setSilent(true);
      await settle();
      expect(target.querySelector('[data-narrated]')).toBeNull();
      expect(button('Narrate cards')).toBeFalsy();
      const count = speak.mock.calls.length;
      const beforeReview = snapshot();
      expect(button('Review cards')).toBeTruthy();
      button('Review cards')?.click();
      await settle();
      const review = () => target.querySelector('[aria-label="Card review"]')?.textContent;
      expect(review()).toContain('Fixture');
      expect(review()).toContain('Sample unavailable');
      expect(review()).toContain('do not speak');
      expect(target.querySelector('[data-reference]')?.getAttribute('data-surface')).toBe('s0');
      button('Next')?.click();
      await settle();
      expect(review()).toContain('Evidence 1');
      button('Previous')?.click();
      await settle();
      expect(review()).toContain('Sample unavailable');
      expect(snapshot().revision).toBe(beforeReview.revision);
      expect(target.querySelector('video[src],audio[src]')).toBeFalsy();
      expect(speak.mock.calls.length).toBe(count);
      first?.querySelector<HTMLButtonElement>('[aria-label="Unpin card"]')?.click();
      await settle();
      expect(review()).toBeUndefined();
      const replay = { ...scope, epoch, revision: beforeReview.revision, operation: 'replace', mutations };
      expect(send('workspace.apply', replay)).toMatchObject({ status: 'conflict' });
      await settle();
      expect(target.textContent).toContain('Layout conflict');
      expect(target.querySelectorAll('[data-surface]')).toHaveLength(size);
      voice.setSilent(false);
      queued.onend();
      await settle();
      expect(speak).toHaveBeenCalledTimes(count);
    } finally {
      await unmount(app);
      voice.dispose();
      target.remove();
      sessionStorage.clear();
      HTMLElement.prototype.checkVisibility = old;
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  },
);
