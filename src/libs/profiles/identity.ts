import { containsReference } from '../runtime';
export const defaults = { pearl: '#f5f5f7', silver: '#acb4c3', finish: 'satin' } as const;

export interface Style {
  guidance: string;
  pearl: string;
  silver: string;
  finish: 'satin' | 'matte' | 'polished';
}

export interface Mode extends Style {
  id: string;
  name: string;
}

export interface Identity extends Style {
  schema: 1;
  version: number;
  name: string;
  modes: (Pick<Mode, 'id' | 'name'> & Partial<Style>)[];
}

export interface Profile extends Identity {
  id: string;
  modes: Mode[];
}

export const atrium: Profile = {
  schema: 1,
  version: 1,
  id: 'atrium',
  name: 'Atrium',
  guidance: '',
  modes: [],
  ...defaults,
};

export function requireValid(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(reason);
}

export function fields(value: unknown, allowed: string[]): asserts value is Record<string, unknown> {
  requireValid(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).every((key) => allowed.includes(key)),
    'Unexpected fields. Use a presentation package only.',
  );
}

function label(value: unknown): asserts value is string {
  requireValid(
    typeof value === 'string' &&
      value.trim() &&
      value.length <= 48 &&
      /^[\p{L}\p{M}\p{N} ._'’()-]+$/u.test(value),
    'Use a short name with letters, numbers and simple punctuation.',
  );
}

const styleKeys = ['pearl', 'silver', 'finish', 'guidance'];
export function validateStyle(value: Record<string, unknown>) {
  for (const key of ['pearl', 'silver']) {
    const color = value[key];
    requireValid(typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color), 'Use six-digit hex colors.');
  }
  const { finish, guidance } = value;
  requireValid(finish === 'satin' || finish === 'matte' || finish === 'polished', 'Unknown finish.');
  requireValid(
    typeof guidance === 'string' &&
      guidance.length <= 2000 &&
      !containsReference(guidance) &&
      !/[<>\\\p{Cc}]/u.test(guidance.replace(/[\n\r\t]/g, '')) &&
      !/(?:^|\s)\/|:\/\/|\b(?:token|secret|password|bearer|api.key)\s*[:= ]/i.test(guidance),
    'Use plain style guidance up to 2,000 characters. Omit Hermes references, links, paths, credentials and markup.',
  );
}

export function style(value: Style): Style {
  const { pearl, silver, finish, guidance } = value;
  return { pearl, silver, finish, guidance };
}

export function validateIdentity(value: unknown): asserts value is Identity {
  fields(value, ['schema', 'version', 'name', 'modes', ...styleKeys]);
  requireValid(
    value.schema === 1 &&
      typeof value.version === 'number' &&
      Number.isSafeInteger(value.version) &&
      value.version > 0,
    'Expected schema 1 and a positive package version.',
  );
  label(value.name);
  validateStyle(value);
  requireValid(Array.isArray(value.modes) && value.modes.length <= 12, 'Use up to 12 modes.');
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const mode of value.modes) {
    fields(mode, ['id', 'name', ...styleKeys]);
    label(mode.name);
    const name = mode.name.trim().toLowerCase();
    requireValid(
      typeof mode.id === 'string' &&
        /^[a-z][a-z0-9-]{0,47}$/.test(mode.id) &&
        mode.id !== 'constructor' &&
        !ids.has(mode.id) &&
        !names.has(name),
      'Use unique mode names and lowercase mode IDs.',
    );
    validateStyle({ ...value, ...mode });
    ids.add(mode.id);
    names.add(name);
  }
}

export function preview(source: string): Identity {
  requireValid(source.length <= 65536, 'Package exceeds 64 KiB of text.');
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    throw Error('Check the JSON syntax and try again.');
  }
  validateIdentity(value);
  return value;
}
