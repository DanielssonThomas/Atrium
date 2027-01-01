import { get, readonly, writable } from 'svelte/store';
import { apply, events, snapshot, type Mutation, type Bounds } from './contract';
import type { Chart } from '../statistics/chart';
import { plotEdits, requestedPlot } from './chart';
import { change, alternatives, type Edit, type Scene } from './layout';

export type View = {
  safe: Bounds;
  focus: string | null;
  surfaces: {
    id: string;
    kind: string;
    contentVersion: number;
    bounds: Bounds | null;
    visibility: 'visible' | 'minimized' | 'obscured';
    ready: boolean;
    page?: { focused: boolean; status: string; denied: boolean; bounds: Bounds | null };
  }[];
};
export interface Renderer {
  present:
    | ((scene: Scene, focus?: string) => void)
    | ((scene: Scene, focus?: string) => Promise<boolean> | undefined);
  measure(): View | null;
}
type Entry = { sequence: number; revision: number; time: number; source: string; operation?: string };
const unknown = { status: 'unknown' };
const denied = { status: 'denied' };

export class Broker {
  private epoch = '';
  private expires = 0;
  private desired = 0;
  private applied = 0;
  private sequence = 0;
  private detached = false;
  private last = '';
  private journal: Entry[] = [];
  private scene: Scene = { cards: [] };
  private grant = writable('');
  readonly shared = readonly(this.grant);
  readonly share = this.grant.set;
  plot(data: Chart | null) {
    const edits = plotEdits(this.scene, data);
    if (!edits) return false;
    this.share('');
    if (edits.length) this.commit(edits);
    return true;
  }
  private used = new Set<string>();
  constructor(
    private profile: string,
    private renderer: Renderer,
  ) {}

  authorize() {
    this.share('');
    this.epoch = crypto.randomUUID();
    this.expires = Date.now() + 120000;
    this.journal = [];
    this.used.clear();
  }
  revoke() {
    this.share('');
    this.epoch = '';
    this.expires = 0;
  }
  private record(source: string, operation?: string) {
    this.journal.push({
      source,
      operation,
      revision: this.desired,
      time: Date.now(),
      sequence: ++this.sequence,
    });
    if (this.journal.length > 64) this.journal.shift();
  }
  private observe(operation?: string, source = 'manual', focus?: string) {
    if (this.detached) return null;
    const view = this.renderer.measure();
    if (!view || (focus && focus !== view.focus)) return null;
    const state = JSON.stringify(view);
    if (this.applied !== this.desired) {
      this.applied = this.desired;
      this.record(source, operation);
    } else if (this.last && this.last !== state) {
      this.applied = ++this.desired;
      this.record('manual');
    }
    this.last = state;
    return {
      ...view,
      epoch: this.epoch,
      revision: this.applied,
      desired: this.desired,
      sequence: this.sequence,
      time: Date.now(),
      browserMode: 'anchored',
      browserContent: view.surfaces.some((s) => s.page?.status === 'ready' && !s.page.denied) ? 'live' : 'unavailable',
      allowed: ['open', 'place', 'replace', 'focus', 'close', 'minimize', 'restore', 'full'],
    };
  }
  // Recover the presentation only. The renderer never receives an execution handle.
  restore(saved?: Scene) {
    if (saved && !this.epoch && this.desired === 0) this.scene = saved;
    try {
      this.renderer.present(this.scene);
      this.detached = false;
      this.observe(undefined, 'restored');
    } catch {
      this.detached = true;
    }
  }
  manual(mutation: Mutation) {
    this.commit([mutation]);
  }
  private commit(mutations: Edit[], operation?: string, before?: View) {
    let result: ReturnType<typeof change>;
    try {
      result = change(this.scene, mutations);
    } catch {
      return { status: 'invalid' };
    }
    if (!result) return { status: 'anchored', alternatives };
    if (operation) this.used.add(operation);
    this.desired++;
    this.scene = result.scene;
    try {
      const revision = this.desired;
      const epoch = this.epoch;
      const done = this.renderer.present(this.scene, result.focus);
      const confirm = (ok: boolean) => {
        if (!ok || revision !== this.desired || epoch !== this.epoch) return { ...unknown, operation };
        this.detached = false;
        const measured = this.observe(operation, operation ? 'applied' : 'manual', result.focus);
        if (measured) {
          const displaced = measured.surfaces
            .filter(({ id, bounds }) => {
              const old = before?.surfaces.find((c) => c.id === id);
              return (
                old?.bounds &&
                bounds &&
                !mutations.some((m) => m.id === id) &&
                JSON.stringify(old.bounds) !== JSON.stringify(bounds)
              );
            })
            .map(({ id, bounds }) => ({ id, bounds }));
          return { status: 'applied', operation, displaced, ...measured };
        }
        this.record('unknown', operation);
        return { ...unknown, operation };
      };
      return done ? done.then(confirm) : confirm(true);
    } catch {
      this.detached = true;
    }
    this.record('unknown', operation);
    return { ...unknown, operation };
  }
  call(name: string, args: unknown): object {
    if (!this.epoch || Date.now() >= this.expires) return denied;
    if (name === 'stats.query') {
      const chart = requestedPlot(args, this.profile, this.epoch, get(this.shared), this.scene, (id) =>
        this.observe()?.surfaces.some((s) => s.id === id && s.ready && s.visibility === 'visible'),
      );
      return chart ? { status: 'ok', chart } : denied;
    }
    if (name === 'workspace.snapshot' && snapshot.accepts(args) && args.profile === this.profile) {
      const view = this.observe();
      return view ? { ...view, status: 'observed' } : unknown;
    }
    if (
      name === 'workspace.events' &&
      events.accepts(args) &&
      args.profile === this.profile &&
      args.epoch === this.epoch
    ) {
      if (args.after < this.sequence - this.journal.length || args.after > this.sequence)
        return { status: 'gap' };
      return { status: 'ok', events: this.journal.filter((e) => e.sequence > args.after) };
    }
    if (
      name !== 'workspace.apply' ||
      !apply.accepts(args) ||
      args.profile !== this.profile ||
      args.epoch !== this.epoch
    )
      return denied;
    const view = this.observe();
    if (!view) return unknown;
    if (args.revision !== this.applied || this.used.has(args.operation))
      return { status: 'conflict', ...view };
    if (this.used.size >= 256) return denied;
    return this.commit(args.mutations, args.operation, view);
  }
}
