import { prepare, type Art } from './art';
import { extract } from './extract';
import { insist, type Material } from './package';

type Shelf = { ids: string[]; active: string; previous: string };
const empty = (): Shelf => ({ ids: [], active: '', previous: '' });
const recover = 'Emblem library unavailable. The built-in lotus remains available.';
function read(raw: string | null): Shelf {
  if (!raw) return empty();
  const data: Shelf = JSON.parse(raw);
  insist(
    Array.isArray(data.ids) &&
      data.ids.length <= 4 &&
      new Set(data.ids).size === data.ids.length &&
      data.ids.every((id) => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id)) &&
      [data.active, data.previous].every((id) => id === '' || data.ids.includes(id)),
    recover,
  );
  return data;
}

export class Library {
  active = $state.raw<Art>();
  draft = $state.raw<Art>();
  shelf = $state.raw(empty());
  pending = $state(false);
  error = $state('');
  private key: string;
  private saved: string | null = null;
  private generation = 0;

  constructor(profile: string) {
    this.key = `atrium.emblems.v1.${profile}`;
    try {
      this.saved = localStorage.getItem(this.key);
      this.shelf = read(this.saved);
      if (this.shelf.active) void this.load(this.shelf.active, true);
    } catch {
      this.error = recover;
    }
  }

  private commit(shelf: Shelf) {
    insist(localStorage.getItem(this.key) === this.saved, 'Emblems changed. Reopen this assistant.');
    const next = JSON.stringify(shelf);
    localStorage.setItem(this.key, next);
    this.saved = next;
    this.shelf = shelf;
  }

  cancel() {
    this.generation++;
    this.pending = false;
    this.draft = undefined;
    this.error = '';
  }

  private async stage(get: () => Promise<string>, expected?: string, activate = false) {
    this.cancel();
    const turn = this.generation;
    this.pending = true;
    try {
      const art = await prepare(await get());
      insist(!expected || expected === art.id, 'Stored artwork changed.');
      if (turn !== this.generation) return;
      if (activate) this.active = art;
      else this.draft = art;
    } catch {
      if (turn === this.generation)
        this.error = 'Cannot prepare this emblem. Check format, size, rights and piece references.';
    } finally {
      if (turn === this.generation) this.pending = false;
    }
  }

  async import(file: File, credit: string, material: Material) {
    return this.stage(async () => {
      if (/\.png$/i.test(file.name)) return extract(file, credit, material);
      insist(file.size <= 1000000 && /\.json$/i.test(file.name));
      return file.text();
    });
  }

  async load(id: string, activate = false) {
    if (!this.shelf.ids.includes(id) || (activate && id !== this.shelf.active)) return;
    return this.stage(async () => localStorage.getItem(`${this.key}.${id}`) ?? '', id, activate);
  }

  approve(expected: string, acceptFallback: boolean) {
    const art = this.draft;
    try {
      insist(art && art.id === expected && !this.pending, 'Review this exact version first.');
      insist(art.material !== 'satin' || acceptFallback, 'Confirm satin fallback first.');
      if (this.shelf.active === expected && this.active?.id === expected) {
        this.cancel();
        return;
      }
      const ids = [...new Set([...this.shelf.ids, expected])];
      insist(ids.length <= 4, 'Remove an inactive emblem first.');
      const key = `${this.key}.${art.id}`;
      const existed = localStorage.getItem(key);
      insist(existed === null || existed === art.text, 'Stored artwork changed.');
      if (existed === null) localStorage.setItem(key, art.text);
      try {
        this.commit({ ids, active: expected, previous: this.shelf.active });
      } catch (e) {
        if (existed === null) localStorage.removeItem(key);
        throw e;
      }
      this.active = art;
      this.cancel();
    } catch (e) {
      this.error = e instanceof Error ? e.message : recover;
    }
  }

  async switchBack(id: string) {
    if (id !== '' && id !== this.shelf.previous) return;
    if (id) {
      await this.load(id);
      if (this.draft?.id !== id) return;
    }
    try {
      this.commit({ ...this.shelf, active: id, previous: this.shelf.active });
      this.active = id ? this.draft : undefined;
      this.cancel();
    } catch {
      this.error = 'Switch failed. The current emblem is unchanged.';
    }
  }

  remove(id: string) {
    const { ids, active, previous } = this.shelf;
    if (id === active || id === previous || !ids.includes(id)) return;
    try {
      this.commit({ ...this.shelf, ids: ids.filter((x) => x !== id) });
      localStorage.removeItem(`${this.key}.${id}`);
    } catch {
      this.error = 'Could not remove the emblem.';
    }
  }
}
