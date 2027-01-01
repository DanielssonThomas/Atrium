// One raw RGBA plane and one ownership map. v1 deliberately has no file resolver.
export const edge = 384;
export const maximum = 23;
export type Material = 'fixed' | 'profile' | 'satin';
export type Finish = 'matte' | 'polished' | 'satin';
export interface Manifest {
  format: 'atrium-emblem/1.0';
  renderer: 'scatter/1';
  version: number;
  name: string;
  credit: string;
  rights: 'authorized';
  material: Material;
  width: number;
  height: number;
  pixels: string;
  labels: string;
  pieces: number;
  inherit: 'all';
}

export function insist(ok: unknown, reason = 'Invalid emblem package.'): asserts ok {
  if (!ok) throw Error(reason);
}

export function resolveFinish(slot: Material, requested: Finish) {
  return slot === 'fixed' ? null : slot === 'satin' ? 'satin' : requested;
}

export function encode(bytes: Uint8Array | Uint8ClampedArray) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

function decode(value: string, length: number) {
  insist(typeof value === 'string' && value.length === 4 * Math.ceil(length / 3));
  const raw = atob(value);
  insist(raw.length === length && btoa(raw) === value);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const label = (v: unknown) =>
  typeof v === 'string' && v === v.trim() && v.length >= 1 && v.length <= 80 && !/[<>\p{Cc}\p{Cf}]/u.test(v);

export function unpack(text: string) {
  insist(text.length <= 1000000, 'Emblem exceeds 1 MB.');
  const m: Manifest = JSON.parse(text);
  insist(
    m &&
      m.format === 'atrium-emblem/1.0' &&
      m.renderer === 'scatter/1' &&
      m.inherit === 'all' &&
      m.rights === 'authorized' &&
      label(m.name) &&
      label(m.credit) &&
      Number.isSafeInteger(m.version) &&
      m.version > 0 &&
      ['fixed', 'profile', 'satin'].includes(m.material),
  );
  const { width, height, pieces } = m;
  insist(
    [width, height].every((x) => Number.isInteger(x) && x >= 2 && x <= edge),
    'Decoded artwork exceeds the 384 px tier.',
  );
  insist(Number.isInteger(pieces) && pieces >= 2 && pieces <= maximum, 'Invalid piece count.');
  // Reject extensions, including transitions, URLs and executable payloads.
  insist(Object.keys(m).length === 13);
  const pixels = decode(m.pixels, width * height * 4);
  const labels = decode(m.labels, width * height);
  const bounds = Array.from({ length: pieces }, () => ({ left: width, top: height, right: 0, bottom: 0 }));
  labels.forEach((value, i) => {
    const alpha = pixels[4 * i + 3];
    insist(alpha ? value > 0 && value <= pieces : !value, 'Invalid piece reference.');
    if (!value) return;
    const rect = bounds[value - 1];
    const x = i % width,
      y = Math.floor(i / width);
    rect.left = Math.min(rect.left, x);
    rect.top = Math.min(rect.top, y);
    rect.right = Math.max(rect.right, x + 1);
    rect.bottom = Math.max(rect.bottom, y + 1);
  });
  insist(
    bounds.every((b) => b.left < b.right),
    'Missing piece.',
  );
  return { manifest: m, pixels, labels, bounds };
}

export async function digest(text: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}
