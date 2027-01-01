import { flushSync } from 'svelte';
import type { BrowserLayout, BrowserReceipt, BrowserSlot } from '../../native';
import type { View } from './broker';
import type { Placed } from './layout';
import { rect } from './measure';

type Page = {
  instance: string;
  source: string;
  version: number;
  content: Placed['content'];
  receipt?: BrowserReceipt;
};

// Approval belongs to this live card only, not to an origin, URL or restored scene.
export class Pages {
  layout?: BrowserLayout;
  private entries = $state.raw(new Map<string, Page>());
  private queue = Promise.resolve(true);
  private generation = 0;
  constructor(private read: () => { stage: HTMLElement; cards: Placed[]; hidden: boolean }) {}

  get(id: string) {
    return this.entries.get(id);
  }
  open(card: Placed) {
    const instance = crypto.randomUUID();
    flushSync(() => {
      this.entries = new Map(this.entries).set(card.id, {
        content: card.content,
        instance,
        source: card.content.source,
        version: card.contentVersion,
      });
    });
    void this.sync(card.id);
  }
  clear() {
    this.layout = undefined;
    this.entries = new Map();
    this.generation++;
  }
  sync(focus?: string): Promise<boolean> | undefined {
    const layout = this.layout;
    if (!layout || !this.entries.size) return;
    const { stage, cards, hidden } = this.read();
    const next = new Map(this.entries);
    const slots: BrowserSlot[] = [];
    for (const [id, p] of this.entries) {
      const card = cards.find((c) => c.id === id);
      if (
        !card ||
        card.contentVersion !== p.version ||
        card.content !== p.content ||
        card.content.kind !== 'browser' ||
        card.content.source !== p.source
      ) {
        next.delete(id);
        continue;
      }
      if (p.receipt?.status === 'failed') continue;
      const node = stage.querySelector<HTMLElement>(`[data-surface="${id}"] [data-page]`);
      const bounds = hidden || card.minimized || !node || document.hidden ? null : rect(node);
      slots.push({ instance: p.instance, source: p.source, bounds, focus: id === focus });
    }
    if (next.size !== this.entries.size) this.entries = next;
    const generation = this.generation;
    this.queue = this.queue
      .then(async () => {
        if (generation !== this.generation) return false;
        let updated = await layout(slots);
        // GotFocus and LostFocus arrive asynchronously. Observe without stealing focus again.
        const requested = slots.find((s) => s.focus && s.bounds);
        if (requested) {
          const read = slots.map((s) => ({ ...s, focus: false }));
          for (let attempt = 0; attempt < 8; attempt++) {
            const current = updated.find((s) => s.instance === requested.instance);
            if (
              !current ||
              current.status === 'failed' ||
              (current.focused && updated.filter((r) => r.focused).length === 1)
            )
              break;
            await new Promise((resolve) => setTimeout(resolve, 16));
            if (generation !== this.generation) return false;
            updated = await layout(read);
          }
        }
        if (generation !== this.generation) return false;
        const result = new Map(this.entries);
        for (const [id, p] of result) {
          const receipt = updated.find((r) => r.instance === p.instance);
          if (receipt) result.set(id, { ...p, receipt });
        }
        this.entries = result;
        return updated.length === slots.length;
      })
      .catch(() => {
        if (generation === this.generation) this.entries = new Map();
        return false;
      });
    return this.queue;
  }

  measure(view: View | null): View | null {
    if (!view || !this.entries.size) return view;
    const { stage } = this.read();
    for (const item of view.surfaces) {
      const p = this.entries.get(item.id);
      if (!p || !item.bounds) continue;
      const r = p.receipt;
      if (!r) return null;
      if (r.status !== 'failed') {
        const node = stage.querySelector<HTMLElement>(`[data-surface="${item.id}"] [data-page]`);
        if (!node || !r.bounds) return null;
        const actual = rect(node);
        for (const k of ['x', 'y', 'width', 'height'] as const)
          if (Math.abs(actual[k] - r.bounds[k]) > 1) return null;
      }
      item.page = { focused: r.focused, status: r.status, denied: r.denied, bounds: r.bounds };
      item.ready = !r.denied && r.status === 'ready';
      if (r.focused) view.focus = item.id;
      else if (
        view.focus === item.id &&
        document.activeElement === stage.querySelector(`[data-surface="${item.id}"]`) &&
        item.ready
      )
        view.focus = null;
    }
    return view;
  }
}
