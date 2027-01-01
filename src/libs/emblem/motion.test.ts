import { describe, expect, it } from 'vitest';
import { advance, pose, wave, type EmblemState } from './motion';
import { viewSpan } from './framing';
import { lens, shells } from './shells';

describe('lotus registration', () => {
  it('keeps projected shells inside the square through compact and center transitions', () => {
    for (const [i, { center, vertices }] of shells.entries()) {
      for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
        const {
          position: [x, y, z],
          rotation: [a, b, c, d, e, f, g, h, k],
          scale,
        } = pose(i, center, progress, i / 3, 0);
        let bound = 0;
        for (let j = 0; j < vertices.length; j += 7) {
          const u = scale * vertices[j],
            v = scale * vertices[j + 1],
            w = scale * vertices[j + 2];
          const extent = Math.max(Math.abs(x + a * u + d * v + g * w), Math.abs(y + b * u + e * v + h * w));
          bound = Math.max(bound, extent / (1 - (z + c * u + f * v + k * w) / lens));
        }
        expect(bound).toBeLessThan(viewSpan(progress, 75, 0, 0));
        expect(bound).toBeLessThan(viewSpan(progress, 75, 1, 0));
      }
    }
  });
  it('builds 23 curved pieces with normalized lighting vectors', () => {
    expect(shells).toHaveLength(23);
    for (const { vertices } of shells) {
      expect(vertices.every(Number.isFinite)).toBe(true);
      for (let j = 0; j < vertices.length; j += 7) {
        expect(Math.hypot(vertices[j + 3], vertices[j + 4], vertices[j + 5])).toBeCloseTo(1);
      }
    }
  });
  it('settles in 1.2s, reverses in place and retains registration through speech and work', () => {
    const mid = advance(0, 'listening', 0.6, false);
    expect(mid).toBe(0.5);
    expect(advance(mid, 'idle', 0.12, false)).toBeCloseTo(0.4);
    expect(advance(mid, 'thinking', 0.6, false)).toBe(1);
    for (const [i, shell] of shells.entries()) {
      const rest = pose(i, shell.center, 1, 0, 0);
      expect(rest.position).toEqual(shell.center.map((x) => x * 0.9));
      expect(rest.scale).toBeCloseTo(0.9);
      expect(pose(i, shell.center, 1, 12, 0)).toEqual(rest);
      expect(pose(i, shell.center, mid, 0, 0)).not.toEqual(rest);
    }
  });
  it('scatters at distinct depths, preserving the idle pose through silent playback', () => {
    const depths = shells.map(({ center }, i) => pose(i, center, 0, 0, 0).position[2]);
    expect(new Set(depths).size).toBe(23);
    expect(Math.min(...depths)).toBeLessThan(-800);
    expect(Math.max(...depths)).toBeGreaterThan(450);
    for (const state of ['visualizer', 'idle', 'talking', 'listening', 'thinking'] as EmblemState[]) {
      expect(advance(0.45, state, 0.01, true)).toBe(['visualizer', 'idle'].includes(state) ? 0 : 1);
    }
  });
  it('delays the wave by radius, bounds repeats and releases after sustained bass', () => {
    const ripple = wave();
    ripple.update(0, 1);
    ripple.update(0.15, 1);
    expect(ripple.at(30)).toBeGreaterThan(0);
    expect(ripple.at(300)).toBe(0);
    ripple.update(0.4, 0.1);
    const first = ripple.at(30);
    ripple.update(0.42, 1);
    expect(ripple.at(30)).toBeGreaterThan(first * 0.9);
    ripple.update(0.8, 1);
    expect(ripple.at(30)).toBeGreaterThan(first);
    expect(ripple.at(30)).toBeLessThanOrEqual(1);
    ripple.update(5, 1);
    expect(ripple.at(30)).toBe(0);
  });
});

it('contains repeated maximum bass waves at the largest center and corner placements', () => {
  const beats = wave();
  for (let frame = 0; frame < 64; frame++) {
    const time = frame / 12;
    beats.update(time, frame % 2 === 0 ? 1 : 0);
    for (const [i, { center, vertices }] of shells.entries()) {
      const {
        position: [x, y, z],
        rotation: [a, b, c, d, e, f, g, h, k],
        scale,
      } = pose(i, center, 0, time, beats);
      let bound = 0;
      for (let j = 0; j < vertices.length; j += 7) {
        const u = scale * vertices[j],
          v = scale * vertices[j + 1],
          w = scale * vertices[j + 2];
        const max = Math.max(Math.abs(x + a * u + d * v + g * w), Math.abs(y + b * u + e * v + h * w));
        bound = Math.max(bound, max / (1 - (z + c * u + f * v + k * w) / lens));
      }
      for (const compact of [0, 1]) expect(bound).toBeLessThan(viewSpan(0, 100, compact, 1));
    }
  }
});
