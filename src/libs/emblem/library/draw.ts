import { viewSpan } from '../framing';
import { lens } from '../shells';
import { pose, type wave } from '../motion';
import type { Scene } from '../scene';
import type { Art } from './art';

export function drawArt(
  ctx: CanvasRenderingContext2D,
  art: Art,
  scene: Scene,
  progress: number,
  time: number,
  waves: ReturnType<typeof wave>,
  work: number,
  voice: number,
  compact: number,
  glass: number,
) {
  const { width, height, pieces, full } = art;
  art.apply(scene.pearl, scene.silver, scene.finish ?? 'satin');
  const half = ctx.canvas.width / 2;
  const fit = viewSpan(progress, scene.size, compact, glass);
  const span = fit * (1 + 0.18 * work - 0.055 * voice * (0.72 + 0.28 * Math.sin(time * 8)));
  const unit = 430 / Math.max(width, height);
  ctx.resetTransform();
  ctx.clearRect(0, 0, 2 * half, 2 * half);
  ctx.globalAlpha = 1 - 0.21 * work;
  if (progress === 1) {
    const pixel = (half / span) * unit * 0.9;
    ctx.drawImage(
      full,
      half - (width * pixel) / 2,
      half - (height * pixel) / 2,
      width * pixel,
      height * pixel,
    );
    return;
  }
  const visible = pieces.map((p) => ({
    p,
    ...pose(p.i, [p.x * unit, p.y * unit, 0], progress, time, scene.state === 'visualizer' ? waves : 0),
  }));
  visible.sort((a, b) => a.position[2] - b.position[2]);
  for (const {
    p,
    position: [x, y, z],
    rotation: [a, b, , d, e],
    scale,
    push,
  } of visible) {
    const plane = p.ctx.canvas;
    const projection = half / span / (1 - z / lens);
    const flight = Math.min(1, 118 / Math.hypot(unit * plane.width, unit * plane.height));
    const s = projection * unit * scale * (flight + (1 - flight) * progress ** 2);
    ctx.setTransform(a * s, b * s, d * s, e * s, half + x * projection, half + y * projection);
    const glint =
      (scene.bands?.[p.i % 4] ?? scene.level) * Math.max(0, Math.cos(time * 4 + p.i * 2.39)) ** 12;
    ctx.globalAlpha = Math.min(1, (1 - 0.21 * work) * (1 + glass * (0.4 * push + 0.6 * glint - 0.48)));
    ctx.drawImage(plane, -plane.width / 2, -plane.height / 2);
  }
}
