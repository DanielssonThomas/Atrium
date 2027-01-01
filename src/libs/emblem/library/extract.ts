import { edge, encode, insist, maximum, type Manifest, type Material } from './package';

// Inspect the container before WebView2 can allocate a decode surface.
export function png(data: ArrayBuffer) {
  insist(data.byteLength >= 45 && data.byteLength <= 4 * 1024 * 1024, 'Choose a static PNG up to 4 MiB.');
  const view = new DataView(data);
  insist(
    view.getUint32(0) === 0x89504e47 &&
      view.getUint32(4) === 0x0d0a1a0a &&
      view.getUint32(8) === 13 &&
      view.getUint32(12) === 0x49484452,
    'Choose a PNG.',
  );
  const width = view.getUint32(16),
    height = view.getUint32(20);
  insist(
    [width, height].every((x) => x >= 2 && x <= 2048),
    'PNG edges must be 2–2048 pixels.',
  );
  let at = 33,
    seen = false;
  for (let n = 0; n < 4096 && at + 12 <= data.byteLength; n++) {
    const length = view.getUint32(at);
    const kind = String.fromCharCode(...new Uint8Array(data, at + 4, 4));
    at += 12 + length;
    if (kind === 'IEND' && seen && !length && at === data.byteLength) return { width, height };
    insist(
      ['PLTE', 'IDAT', 'tRNS', 'sRGB', 'gAMA', 'cHRM', 'pHYs', 'bKGD', 'sBIT'].includes(kind),
      'Use a static PNG exported without metadata.',
    );
    if (kind === 'IDAT') seen = true;
  }
  throw Error('Incomplete PNG.');
}

// Keep separate opaque islands intact. If a silhouette dominates, split its
// periphery into arcs while protecting the central mark. No hidden pixels added.
export function partition(pixels: Uint8ClampedArray, width: number, height: number) {
  const size = width * height;
  const ids = new Uint32Array(size);
  const stack = new Uint32Array(size);
  const parts: { id: number; area: number }[] = [];
  let total = 0,
    left = width,
    top = height,
    right = 0,
    bottom = 0;
  for (let start = 0; start < size; start++) {
    if (ids[start] || !pixels[4 * start + 3]) continue;
    const id = parts.length + 1;
    let read = 0,
      end = 0;
    function add(i: number) {
      if (!ids[i] && pixels[4 * i + 3]) {
        ids[i] = id;
        stack[end++] = i;
      }
    }
    add(start);
    while (read < end) {
      const i = stack[read++],
        x = i % width,
        y = Math.floor(i / width);
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
      if (x) add(i - 1);
      if (x + 1 < width) add(i + 1);
      if (y) add(i - width);
      if (y + 1 < height) add(i + width);
    }
    parts.push({ id, area: end });
    total += end;
  }
  insist(total >= 8, 'Provide visible artwork.');
  parts.sort((a, b) => b.area - a.area);
  const split = parts[0].area > total * 0.65;
  const ranks = new Map(parts.map(({ id }, index) => [id, index]));
  const labels = new Uint8Array(size);
  const used = new Map<number, number>();
  ids.forEach((id, i) => {
    if (!id) return;
    const rank = ranks.get(id) ?? 0;
    let owner = rank % maximum;
    if (split) {
      if (rank) owner = 9 + ((rank - 1) % (maximum - 9));
      else {
        const x = ((i % width) - (left + right) / 2) / (right - left + 1);
        const y = (Math.floor(i / width) - (top + bottom) / 2) / (bottom - top + 1);
        owner =
          Math.hypot(x, y) < 0.2 ? 0 : 1 + (Math.floor(((Math.atan2(y, x) + Math.PI) * 4) / Math.PI) % 8);
      }
    }
    const label = used.get(owner) ?? used.size + 1;
    used.set(owner, label);
    labels[i] = label;
  });
  return { pieces: used.size, labels: encode(labels) };
}

export async function extract(file: File, credit: string, material: Material) {
  insist(file.size <= 4 * 1024 * 1024, 'PNG exceeds 4 MiB.');
  const bytes = await file.arrayBuffer();
  const source = png(bytes);
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
  try {
    insist(image.width === source.width && image.height === source.height);
    const factor = Math.min(1, edge / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * factor);
    canvas.height = Math.round(image.height * factor);
    const { width, height } = canvas;
    insist(width >= 2 && height >= 2);
    const ctx = canvas.getContext('2d');
    insist(ctx, 'Preview unavailable.');
    ctx.drawImage(image, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    const manifest: Manifest = {
      format: 'atrium-emblem/1.0',
      renderer: 'scatter/1',
      inherit: 'all',
      name: file.name.replace(/\.png$/i, ''),
      credit: credit.trim(),
      rights: 'authorized',
      version: 1,
      width,
      height,
      pixels: encode(pixels),
      material,
      ...partition(pixels, width, height),
    };
    return JSON.stringify(manifest);
  } finally {
    image.close();
  }
}
