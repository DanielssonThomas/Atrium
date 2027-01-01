import {
  atrium,
  fields,
  requireValid,
  style,
  validateIdentity,
  validateStyle,
  type Identity,
  type Profile,
  type Style,
} from './identity';

interface Installed {
  id: string;
  source: Identity;
  selected: string | null;
  edits: Record<string, Partial<Style>>;
}
interface Library {
  schema: 1;
  active: string;
  installed: Installed[];
}

const key = 'atrium.profiles.v1';
const empty: Library = { schema: 1, active: atrium.id, installed: [] };

function validate(data: Library) {
  fields(data, ['schema', 'active', 'installed']);
  requireValid(data.schema === 1 && Array.isArray(data.installed), 'Invalid library.');
  const ids = new Set([atrium.id]);
  for (const entry of data.installed) {
    fields(entry, ['id', 'source', 'selected', 'edits']);
    const { id, source, selected, edits } = entry;
    requireValid(
      typeof id === 'string' &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id) &&
        !ids.has(id),
      'Invalid profile ID.',
    );
    ids.add(id);
    validateIdentity(source);
    const scopes = source.modes.map((mode) => mode.id);
    requireValid(selected === null || scopes.includes(selected), 'Unknown mode.');
    fields(edits, ['', ...scopes]);
    for (const edit of Object.values(edits)) {
      fields(edit, ['guidance', 'finish', 'pearl', 'silver']);
    }
    const resolved = resolve(entry);
    for (const style of [resolved, ...resolved.modes]) validateStyle({ ...style });
  }
  requireValid(ids.has(data.active), 'Unknown profile.');
}

function resolve({ id, source, edits }: Installed): Profile {
  const base = { ...source, ...edits[''] };
  const modes = source.modes.map((mode) => ({ ...style(base), ...mode, ...edits[mode.id] }));
  return { ...base, id, modes };
}

export class Profiles {
  private library = $state.raw<Library>(empty);
  private snapshot: string | null = null;
  problem = $state('');
  all = $derived([atrium, ...this.library.installed.map(resolve)]);
  current = $derived(this.all.find((profile) => profile.id === this.library.active) ?? atrium);
  private entry = $derived(this.library.installed.find((item) => item.id === this.library.active));
  mode = $derived(this.current.modes.find((mode) => mode.id === this.entry?.selected) ?? null);

  constructor() {
    try {
      this.snapshot = localStorage.getItem(key);
      if (this.snapshot !== null) {
        const data = JSON.parse(this.snapshot);
        validate(data);
        this.library = data;
      }
    } catch {
      this.problem = 'Saved profiles are unavailable. Check device storage before switching.';
    }
  }

  private save(data: Library) {
    requireValid(!this.problem, this.problem);
    validate(data);
    try {
      requireValid(localStorage.getItem(key) === this.snapshot, 'Reload profiles.');
      const text = JSON.stringify(data);
      localStorage.setItem(key, text);
      this.snapshot = text;
    } catch {
      throw Error('Could not save profiles. Check storage and reload to see the latest selection.');
    }
    this.library = data;
  }

  install(source: Identity) {
    validateIdentity(source);
    const id = crypto.randomUUID();
    const item = { id, source: structuredClone(source), selected: null, edits: {} };
    this.save({ ...this.library, installed: [...this.library.installed, item] });
    return id;
  }

  activateVerified(id: string, source: Identity) {
    validateIdentity(source);
    // One storage write publishes the approved package and switches the binding.
    const item = { id, source: structuredClone(source), selected: null, edits: {} };
    this.save({ ...this.library, active: id, installed: [...this.library.installed, item] });
  }

  select(id: string) {
    this.save({ ...this.library, active: id });
  }

  private update(patch: Partial<Installed>) {
    requireValid(this.entry, 'The built-in profile is read-only.');
    this.save({
      ...this.library,
      installed: this.library.installed.map((item) => (item === this.entry ? { ...item, ...patch } : item)),
    });
  }

  choose(id: string | null, model?: string) {
    const route = this.current.modes.find((mode) => mode.id === id)?.route;
    if (route)
      requireValid(
        route.model === model,
        'Choose this model in Connection first. Your mode has not changed.',
      );
    this.update({ selected: id });
  }

  exportPackage() {
    return JSON.stringify(
      this.entry?.source ?? { ...style(atrium), schema: 1, version: 1, name: atrium.name, modes: [] },
      null,
      2,
    );
  }

  apply(values: Style | null) {
    const scope = this.mode?.id ?? '';
    const entry = this.entry;
    requireValid(entry, 'The built-in profile is read-only.');
    const edits = { ...entry.edits };
    if (values) {
      const inherited = { ...style(entry.source), ...entry.edits[''] };
      const mode = entry.source.modes.find((m) => m.id === scope);
      const base = mode ? { ...inherited, ...mode } : entry.source;
      edits[scope] = Object.fromEntries(
        Object.entries(style(values)).filter(([field, value]) => base[field as keyof Style] !== value),
      );
    } else {
      delete edits[scope];
    }
    this.update({ edits });
  }
}
