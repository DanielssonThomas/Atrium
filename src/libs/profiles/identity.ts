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
  route?: { model: string };
}

export interface Identity extends Style {
  schema: 1;
  version: number;
  name: string;
  modes: (Pick<Mode, 'id' | 'name' | 'route'> & Partial<Style>)[];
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
      !protectedText(value) &&
      /^[\p{L}\p{M}\p{N} ._'’()-]+$/u.test(value),
    'Use a short name with letters, numbers and simple punctuation.',
  );
}

export function protectedText(value: string) {
  return /(?:^|\s)\/|:\/\/|\b(?:token|secret|password|bearer|credential|api.key|private.key|authorization|cookie|oauth|ssh|sudo|system.prompt|powershell|cmd.exe|hooks?|executable|ignore.previous|override.instructions)\b|(?:sk-|gh[pousr]_|AKIA|eyJ)[\w.-]{8,}|[A-Za-z0-9_=-]{32,}/i.test(
    value,
  );
}

export function visible(pearl: string, silver: string) {
  // At least one of the two decorative layers must contrast against the canvas.
  return [pearl, silver].some((color) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = Number.parseInt(color.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b >= 0.08;
  });
}

const styleKeys = ['pearl', 'silver', 'finish', 'guidance'];
export function validateStyle(value: Record<string, unknown>) {
  for (const key of ['pearl', 'silver']) {
    const color = value[key];
    requireValid(typeof color === 'string' && /^#[a-f0-9]{6}$/i.test(color), 'Use six-digit hex colors.');
  }
  requireValid(
    visible(String(value.pearl), String(value.silver)),
    'Increase petal or rim contrast with the canvas.',
  );
  const { finish, guidance } = value;
  requireValid(finish === 'satin' || finish === 'matte' || finish === 'polished', 'Unknown finish.');
  requireValid(
    typeof guidance === 'string' &&
      guidance.length <= 2000 &&
      !containsReference(guidance) &&
      !/[<>\\\p{Cc}]/u.test(guidance.replace(/[\n\r\t]/g, '')) &&
      !protectedText(guidance),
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
    fields(mode, ['id', 'name', 'route', ...styleKeys]);
    if (mode.route !== undefined) {
      fields(mode.route, ['model']);
      requireValid(
        typeof mode.route.model === 'string' &&
          /^[\w][\w.:-]{0,95}$/.test(mode.route.model) &&
          !protectedText(mode.route.model),
        'Use a model name without credentials, paths or instructions.',
      );
    }
    label(mode.name);
    const name = mode.name.trim().toLowerCase();
    requireValid(
      typeof mode.id === 'string' &&
        /^[a-z][a-z0-9-]{0,47}$/.test(mode.id) &&
        mode.id !== 'constructor' &&
        (/^mode-[a-f0-9-]{36}$/.test(mode.id) || !protectedText(mode.id)) &&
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
