import { describe, expect, it } from 'vitest';
import { plan, reportCsv } from './plan';

describe('wake trial plan', () => {
  it('covers each intended stratum twice before balanced negative categories', () => {
    expect(plan).toHaveLength(160);
    const intended = plan.slice(0, 60);
    const negatives = plan.slice(60);
    expect(intended.every((step) => step.kind === 'intended')).toBe(true);
    expect(negatives.every((step) => step.kind === 'negative' && step.distance === 'Any')).toBe(true);
    const conditions = [...new Set(intended.map((step) => step.condition))];
    const distances = [...new Set(intended.map((step) => step.distance))];
    const deliveries = [...new Set(intended.map((step) => step.delivery))];
    expect(conditions).toHaveLength(3);
    expect(distances).toEqual(['0.4 m', '2 m']);
    expect(deliveries).toHaveLength(5);
    for (const condition of conditions)
      for (const distance of distances)
        for (const delivery of deliveries) {
          expect(
            intended.filter(
              (step) =>
                step.condition === condition && step.distance === distance && step.delivery === delivery,
            ),
          ).toHaveLength(2);
        }
    const categories = [...new Set(negatives.map((step) => step.delivery))];
    expect(categories).toHaveLength(5);
    expect(categories.join(' ').toLowerCase()).toContain('inactive names');
    for (const category of categories) {
      const entries = negatives.filter((step) => step.delivery === category);
      expect(entries).toHaveLength(20);
      expect(new Set(entries.map((step) => step.condition))).toEqual(new Set(conditions));
    }
  });

  it('exports only completed attempts and derives missed and duplicate hits', () => {
    expect(reportCsv([], false).split('\n')).toHaveLength(1);
    const rows = reportCsv([0, 1, 3], true).split('\n');
    expect(rows).toHaveLength(4);
    expect(rows[0]).toBe(
      'ordinal,kind,condition,distance,delivery,calibration,detector hits,misses,false activations,extra hits',
    );
    expect(rows[1]).toMatch(/,true,0,1,0,0$/);
    expect(rows[2]).toMatch(/,true,1,0,0,0$/);
    expect(rows[3]).toMatch(/,true,3,0,0,2$/);
    const negative = reportCsv([...Array(60).fill(1), 2], false).split('\n')[61];
    expect(negative).toMatch(/,false,2,0,2,0$/);
    expect(rows.join(' ').toLowerCase()).not.toMatch(/microphone|profile|audio/);
  });

  it('rejects invalid counts and counts beyond the plan', () => {
    for (const count of [-1, 0.5, NaN, Infinity]) expect(() => reportCsv([count], false)).toThrow();
    expect(() => reportCsv(Array(161).fill(0), false)).toThrow();
    expect(() => reportCsv(Array(1), false)).toThrow();
  });
});
