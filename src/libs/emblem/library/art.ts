import { resolveFinish, unpack, insist, digest, type Finish } from './package';

function plane(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  insist(context, 'Artwork preparation unavailable.');
  return context;
}

// The same registered crops are reused on changes to material, mode and placement.
export async function prepare(text: string) {
  const { manifest, pixels, labels, bounds } = unpack(text);
  const id = await digest(text);
  const { width, height, name, material, version, credit } = manifest;
  const full = plane(width, height);
  const map = plane(width, height);
  const seams = map.createImageData(width, height);
  const pixelsOut = full.createImageData(width, height);
  const pieces = bounds.map(({ left, top, right, bottom }, i) => {
    const ctx = plane(right - left, bottom - top);
    return {
      ctx,
      image: ctx.createImageData(right - left, bottom - top),
      i,
      left,
      top,
      x: (left + right - width) / 2,
      y: (top + bottom - height) / 2,
    };
  });
  const borders = new Uint8Array(labels.length);
  const palette = ['#78c9c5', '#eda285', '#9fa9ef', '#e4c075', '#ce92b9'];
  labels.forEach((v, i) => {
    if (!v) return;
    const x = i % width,
      y = Math.floor(i / width);
    if (
      !x ||
      !y ||
      x + 1 === width ||
      y + 1 === height ||
      [i - 1, i + 1, i - width, i + width].some((k) => !labels[k])
    )
      borders[i] = 1;
    const color = palette[(v - 1) % palette.length];
    for (let k = 0; k < 3; k++) seams.data[i * 4 + k] = parseInt(color.slice(1 + 2 * k, 3 + 2 * k), 16);
    seams.data[i * 4 + 3] = pixels[i * 4 + 3];
  });
  map.putImageData(seams, 0, 0);
  let current = '';
  function apply(pearl: string, silver: string, requested: Finish) {
    const finish = resolveFinish(material, requested);
    const key = finish ? pearl + silver + finish : 'fixed';
    if (key === current) return;
    const colors = [pearl, silver].map((hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)));
    const shine = finish === 'matte' ? 0.04 : finish === 'polished' ? 0.3 : 0.14;
    labels.forEach((v, i) => {
      if (!v) return;
      const p = pieces[v - 1];
      const x = i % width,
        y = Math.floor(i / width);
      const offset = 4 * ((y - p.top) * p.image.width + x - p.left);
      const j = 4 * i;
      const light = (pixels[j] + pixels[j + 1] + pixels[j + 2]) / 765;
      const u = (0.6 * y) / height + (0.4 * x) / width;
      const spec = shine * Math.exp(-((u - 0.31) ** 2) * 220);
      for (let k = 0; k < 4; k++) {
        const value =
          !finish || k === 3
            ? pixels[j + k]
            : colors[borders[i]][k] * (0.54 + 0.43 * light - 0.09 * u) + 255 * spec;
        p.image.data[offset + k] = pixelsOut.data[j + k] = value;
      }
    });
    full.putImageData(pixelsOut, 0, 0);
    for (const piece of pieces) piece.ctx.putImageData(piece.image, 0, 0);
    current = key;
  }
  apply('#f5f5f7', '#acb4c3', 'satin');
  return {
    id,
    text,
    name,
    version,
    credit,
    material,
    width,
    height,
    pieces,
    full: full.canvas,
    map: map.canvas,
    apply,
  };
}
export type Art = Awaited<ReturnType<typeof prepare>>;
