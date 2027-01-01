import { lens, shells } from './shells';
import type { pose } from './motion';

// Project the same contours when the host disables WebGL. Each shell
// uses one brushed gradient, so overlapping rims have coarser occlusion.
export function silhouette(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  return {
    paint(
      span: number,
      pearl: string,
      silver: string,
      dim: number,
      glass: number,
      pieces: ReturnType<typeof pose>[],
      glints: number[],
    ) {
      const half = canvas.width / 2;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(half / span, 0, 0, half / span, half, half);
      const order = pieces.map((_, i) => i).sort((a, b) => pieces[a].position[2] - pieces[b].position[2]);
      for (const i of order) {
        const { vertices, contour } = shells[i];
        const {
          position: [x, y, z],
          rotation: [a, b, c, d, e, f, g, h, k],
          scale,
          push,
        } = pieces[i];
        ctx.beginPath();
        for (const index of contour) {
          const j = index * 7;
          const u = scale * vertices[j],
            v = scale * vertices[j + 1],
            w = scale * vertices[j + 2];
          const distance = 1 - (z + c * u + f * v + k * w) / lens;
          ctx.lineTo((x + a * u + d * v + g * w) / distance, (y + b * u + e * v + h * w) / distance);
        }
        ctx.closePath();
        const left = x / (1 - z / lens);
        const brush = ctx.createLinearGradient(left - 48, 0, left + 48, 0);
        brush.addColorStop(0, silver);
        brush.addColorStop(0.33, pearl);
        brush.addColorStop(0.54, silver);
        brush.addColorStop(0.69, pearl);
        brush.addColorStop(1, silver);
        ctx.globalAlpha = Math.min(
          1,
          dim *
            (1 - 0.5 * glass + 0.4 * Math.max(push, glints[i])) *
            (0.6 + 0.4 * Math.min(1, (z + 950) / 810)),
        );
        ctx.fillStyle = brush;
        ctx.fill();
        ctx.strokeStyle = silver;
        ctx.lineWidth = Math.max(1, span / half);
        ctx.stroke();
      }
      ctx.resetTransform();
    },
  };
}
