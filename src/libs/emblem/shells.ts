// Frontal design coordinates. Each row gives the root, two cubic rails,
// shared tip, layer and fold height. Off-axis shells come in mirrored pairs.
// prettier-ignore
const tiers = [
 [0,304,-88,177,-67,178,88,177,67,178,0,45,-118,34],
 [22,318,-35,171,67,155,158,214,105,143,87,91,-93,29],
 [52,325,42,209,71,180,179,270,137,166,148,122,-69,25],
 [66,347,94,187,154,219,192,292,184,207,200,167,-45,23],
 [60,368,84,203,163,277,193,319,197,269,231,224,-21,22],
 [44,384,134,240,159,325,153,386,195,349,244,277,2,17],
 [0,364,-70,274,-34,221,70,274,34,221,0,165,5,27],
 [15,350,18,272,46,203,84,262,82,228,69,179,31,21],
 [22,365,33,237,85,235,123,290,127,254,130,185,54,21],
 [12,383,50,232,108,301,56,308,139,356,166,229,76,20],
 [3,387,-7,244,71,301,56,307,98,348,108,233,96,15],
 [0,395,-56,305,-32,284,56,305,32,284,0,237,116,18],
 [0,398,62,274,116,369,43,357,105,463,211,345,137,15],
];

export const lens = 1450;
const rows = 33;
// Travel over the face, around the rolled lip, then back under the shell.
const face = Array.from({ length: 25 }, (_, i) => (i - 12) / 12);
const section = [...face, 1.012, 1.021, 1.016, ...[...face].reverse(), -1.016, -1.021, -1.012];
const width = section.length;

function build(tier: number[], hand: number) {
  const [x, y, a, b, c, d, e, f, g, h, tipX, tipY, layer, fold] = tier;
  const points: number[][] = [];
  for (let row = 0; row < rows; row++) {
    const t = 0.0005 + (0.999 * row) / (rows - 1);
    const s = 1 - t;
    const side = (first: number, second: number, left: number, right: number, u: number) =>
      1.5 *
      t *
      s *
      (s * (first + left + u * (left - first)) + t * (second + right + u * (right - second)));
    const arch = Math.sin(Math.PI * t) ** 0.9;
    section.forEach((u, column) => {
      const v = Math.abs(u);
      let ridge = 1 - (u * 0.91) ** 2 - 0.23 * Math.exp(-4 * v);
      if (v > 0.939) ridge += 0.092 * Math.exp(-(((v - 0.99) / 0.033) ** 2));
      if (column >= face.length)
        ridge = v > 1 ? (v === 1.021 ? 0.01 : v === 1.012 ? 0.185 : -0.17) : 0.14 - 0.4 * u * u;
      if (tipX === 211)
        ridge +=
          0.46 * u + 0.25 * Math.sin(2 * Math.PI * t) - 0.82 * u * u + 0.39 * Math.sin(3.4 * u);
      const z = layer + fold * (arch * (ridge + 0.55 * u * (2 * t - 1)) + 0.23 * (t - 0.5) ** 2);
      const k = 1 - z / lens;
      points.push([
        (s ** 3 * x + t ** 3 * tipX + side(a, c, e, g, u)) * hand * k,
        (s ** 3 * y + t ** 3 * tipY + side(b, d, f, h, u) - 222) * k,
        z,
      ]);
    });
  }
  const center = [0, 1, 2].map((axis) => {
    const values = points.map((point) => point[axis]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  });
  const vertices = new Float32Array(points.length * 7);
  points.forEach(([px, py, pz], i) => {
    const j = i % width;
    const prev = points[i < width ? i : i - width];
    const next = points[i + width < points.length ? i + width : i];
    const left = points[j === 0 ? i + width - 1 : i - 1];
    const right = points[j === width - 1 ? i - width + 1 : i + 1];
    const [tx, ty, tz] = next.map((p, k) => p - prev[k]);
    const [sx, sy, sz] = right.map((p, k) => p - left[k]);
    const nx = ty * sz - tz * sy,
      ny = tz * sx - tx * sz,
      nz = tx * sy - ty * sx;
    const length = Math.hypot(nx, ny, nz);
    const metal = Math.min(1, Math.max(0, (Math.abs(section[j]) - 0.943) * 26));
    vertices.set(
      [
        px - center[0],
        py - center[1],
        pz - center[2],
        nx / length,
        ny / length,
        nz / length,
        metal,
      ],
      i * 7,
    );
  });
  const left = Array.from({ length: rows }, (_, i) => i * width);
  const right = left.map((i) => i + face.length - 1).reverse();
  return { center, vertices, contour: [...left, ...right] };
}

export const shells = tiers.flatMap((tier) =>
  tier[10] ? [build(tier, 1), build(tier, -1)] : [build(tier, 1)],
);

export const indices = new Uint16Array(
  Array.from({ length: (rows - 1) * width }, (_, i) => {
    const right = (i + 1) % width === 0 ? i - width + 1 : i + 1;
    return [i, right, i + width, right, right + width, i + width];
  }).flat(),
);
