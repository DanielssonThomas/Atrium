// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import type { Route } from '../native';
import ReliabilityMolecule from './ReliabilityMolecule.svelte';
import { selectRoutes, routeCsv } from './routes';

const rows: Route[] = [
  { date: '2026-03-04', model: null, outcome: 'unknown', turns: 1, covered: 0, input: null, output: null },
  { date: '2026-03-05', model: 'local:4b', outcome: 'completed', turns: 2, covered: 1, input: 90, output: 4 },
  { date: '2026-03-05', model: 'local:9b', outcome: 'cancelled', turns: 1, covered: 1, input: 0, output: 0 },
];
it('uses the same scope and partial coverage for the grouped table and CSV', () => {
  const report = selectRoutes(rows, '', '', '2026-03-05', '');
  expect(report.turns).toBe(3);
  expect(report.covered).toBe(2);
  expect(report.tokens).toBe(94);
  expect(routeCsv(report.rows)).toContain('local:9b,cancelled,1,1,0,0');
  expect(routeCsv(report.rows)).not.toContain('unknown');
  expect(selectRoutes(rows, 'local:9b', '', '', '').tokens).toBe(0);
  expect(selectRoutes(rows, '', 'unknown', '', '').tokens).toBeNull();
  expect(routeCsv([{ ...rows[0], model: '=1+1' }])).not.toContain('=1+1');
});
it('filters by observed model and result without an inference request', async () => {
  const target = document.createElement('div');
  const app = mount(ReliabilityMolecule, { target, props: { rows } });
  try {
    flushSync();
    const control = target.querySelector('select');
    if (!control) throw new Error('Missing model filter');
    control.value = 'local:4b';
    control.dispatchEvent(new Event('change'));
    flushSync();
    expect(target.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(target.querySelector('tbody')?.textContent).toContain('completed');
    expect(target.textContent).toContain('1 of 2 turns');
  } finally {
    await unmount(app);
  }
});
