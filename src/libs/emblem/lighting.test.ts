import { expect, it, vi } from 'vitest';
import { renderer } from './renderer';
import { wave } from './motion';

it('keeps quiet glass dim and limits local band glints in the fallback renderer', () => {
  const values: number[] = [];
  const ctx = {
    canvas: { width: 512 },
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    resetTransform: vi.fn(),
    beginPath: vi.fn(),
    lineTo: () => {},
    closePath: vi.fn(),
    stroke: vi.fn(),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    globalAlpha: 1,
    fill() {
      values.push(this.globalAlpha);
    },
  };
  const display = renderer({
    getContext: (kind: string) => (kind === '2d' ? ctx : null),
  } as unknown as HTMLCanvasElement);
  expect(display).toBeTruthy();
  function draw(bands: number[], time: number) {
    values.length = 0;
    display?.draw(
      {
        state: 'visualizer',
        size: 100,
        compact: false,
        pearl: '#ffffff',
        silver: '#dedede',
        level: 0,
        bass: 0,
        bands,
      },
      0,
      time,
      wave(),
      0,
      0,
      0,
      1,
    );
    return [...values];
  }
  const lit = new Set<number>();
  for (let frame = 0; frame < 32; frame++) {
    const time = frame / 20;
    const quiet = draw([0, 0, 0, 0], time);
    expect(quiet.length).toBe(23);
    const all = draw([1, 1, 1, 1], time);
    const bright = all.filter((x, i) => x - quiet[i] > 0.05);
    expect(bright.length).toBeLessThanOrEqual(5);
    for (let band = 0; band < 4; band++) {
      const only = draw(
        [0, 1, 2, 3].map((i) => Number(band === i)),
        time,
      );
      if (only.some((x, i) => x - quiet[i] > 0.05)) lit.add(band);
    }
  }
  expect(lit.size).toBe(4);
});
