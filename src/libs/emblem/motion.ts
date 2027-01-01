import { lens } from './shells';

export type EmblemState = 'idle' | 'listening' | 'thinking' | 'talking' | 'visualizer';

const { sin, cos, PI } = Math;
const rad = PI / 180;
// Projected idle centers, camera-space depth and roll, yaw and pitch (degrees).
// prettier-ignore
const scatter=[
 [-59,-39,-935,32,36,12],
 [232,-80,345,57,-19,25],[-229,-56,-69,-53,41,-27],
 [322,-9,-480,-72,31,-43],[-337,12,205,57,51,-8],
 [104,86,453,180,21,5],[-156,103,-414,-26,-55,19],
 [300,74,-195,-35,42,-16],[-70,132,-680,110,0,45],
 [42,-161,-590,131,-44,23],[-119,-123,330,112,-28,0],
 [16,23,-195,75,63,-7],
 [142,-159,-404,57,11,54],[-270,108,360,-23,-10,17],
 [338,-130,-708,0,45,-50],[-323,-130,-610,158,17,40],
 [178,32,-740,-32,37,-12],[-136,22,510,-153,-9,21],
 [335,127,-510,130,-17,-45],[-30,86,-380,50,-70,0],
 [102,-55,190,20,28,21],
 [235,136,-95,122,21,39],[-209,29,-885,-73,-6,26]
];

export function advance(progress: number, state: EmblemState, seconds: number, reduced: boolean) {
  const open = state === 'idle' || state === 'visualizer';
  const step = reduced ? 1 : seconds / 1.2;
  return open ? Math.max(0, progress - step) : Math.min(1, progress + step);
}

function ease(t: number) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t ** 3 * (10 + t * (6 * t - 15));
}

function pitch(a: number) {
  return [1, 0, 0, 0, cos(a), -sin(a), 0, sin(a), cos(a)];
}
function yaw(a: number) {
  return [cos(a), 0, sin(a), 0, 1, 0, -sin(a), 0, cos(a)];
}
function roll(a: number) {
  return [cos(a), -sin(a), 0, sin(a), cos(a), 0, 0, 0, 1];
}

// Column-major transforms for the GPU.
function apply(matrix: number[], v: number[]) {
  return [0, 1, 2].map((j) => v[0] * matrix[j] + v[1] * matrix[j + 3] + v[2] * matrix[j + 6]);
}
function compose(...matrices: number[][]) {
  return matrices.reduce((a, b) => [0, 3, 6].flatMap((j) => apply(a, b.slice(j, j + 3))));
}
const inverseView = compose(yaw(-41 * rad), pitch(-33 * rad));

export function pose(
  i: number,
  center: number[],
  progress: number,
  seconds: number,
  reach: number | ReturnType<typeof wave>,
) {
  const [x, y, z, rz, ry, rx] = scatter[i];
  const spin = seconds * 0.48;
  const phase = spin + i * 2.39;
  const delay = (0.18 * i) / 22 + 0.02 * (1 + cos(i * 13));
  const f = ease((progress - delay) / 0.78);
  const turn = 1 - ease(progress);
  const camera = compose(
    pitch((33 + 3 * cos(spin)) * rad * turn),
    yaw((41 + 4 * sin(spin)) * rad * turn),
  );
  const depth = z + 42 * cos(phase);
  const k = 1 - depth / lens;
  const radius = Math.hypot(x, y);
  const push = typeof reach === 'number' ? reach : reach.at(radius);
  const start = apply(inverseView, [
    (x + 10 * sin(phase) + (x / radius) * 128 * push) * k,
    (y + 9 * cos(phase * 2) + (y / radius) * 76 * push) * k,
    depth,
  ]);
  const end = center.map((x) => x * 0.9);
  const position = apply(
    camera,
    start.map((p, j) => p * (1 - f) + end[j] * f),
  );
  const arc = f === 1 ? 0 : sin(PI * f);
  position[0] += 38 * sin(phase + i * 3) * arc + depth * 0.6 * (1 - turn) * (1 - f);
  position[1] += 49 * cos(i * 2.26) * arc - depth * 0.52 * (1 - turn) * (1 - f);
  // Preserve the projection as distant pieces transfer into their frontal layers.
  const before = 1 - position[2] / lens;
  const settle = ease((progress - 0.2) / 0.38);
  position[2] =
    (position[2] + 45 * cos(i * 0.68) * arc) * (1 - settle) +
    end[2] * (1 + 1.85 * (1 - f)) * settle;

  const zoom = (1 - position[2] / lens) / before;
  position[0] *= zoom;
  position[1] *= zoom;
  const loose = 1 - ease((progress - delay * 0.42) / 0.76);
  const rotation = compose(
    camera,
    yaw(-41 * rad * loose),
    pitch(-33 * rad * loose),
    roll((rz + 6 * sin(phase) + push * 10 * cos(i)) * rad * loose),
    yaw((ry + 14 * cos(phase) + push * 10 * sin(i * 3)) * rad * loose),
    pitch((rx + 10 * sin(phase)) * rad * loose),
  );
  return { position, rotation, scale: (1 - f) * (i === 0 ? 0.52 : 0.63) + 0.9 * f, push };
}

// Edge-triggered, with hysteresis so a held note can't retrigger.
export function wave() {
  let hits: { time: number; power: number }[] = [];
  let ready = true;
  let now = 0;
  return {
    update(time: number, bass: number) {
      now = time;
      hits = hits.filter((hit) => now - hit.time < 4.2);
      if (bass < 0.28) ready = true;
      if (ready && bass > 0.55) {
        if (time - (hits.at(-1)?.time ?? -1) > 0.135) hits.push({ time, power: bass });
        ready = false;
      }
    },
    at(radius: number) {
      let force = 0;
      for (const hit of hits) {
        const age = now - hit.time - radius * 0.00097;
        if (age <= 0) continue;
        const t = Math.min(1, age / 0.38);
        force += hit.power * t * t * (3 - 2 * t) * Math.exp(-1.48 * Math.max(0, age - 0.38));
      }
      return Math.tanh(0.9 * force);
    },
  };
}
