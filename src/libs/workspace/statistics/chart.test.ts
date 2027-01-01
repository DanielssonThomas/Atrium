// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import Toolbar from '../surfaces/ToolbarMolecule.svelte';
import { Narration } from '../surfaces/narration.svelte';
import { chart, chartCsv, shareable } from './chart';
import type { Route } from '../../native';
import { Broker } from '../surfaces/broker';
import type { Scene } from '../surfaces/layout';
import { saveView, loadView } from '../surfaces/recovery';

const filter = { model: '', provider: '', outcome: '', from: '', through: '' };
const route: Route = {
  date: '2026-03-01',
  model: 'a',
  provider: 'ollama',
  outcome: 'completed',
  turns: 2,
  covered: 1,
  input: 14,
  output: 4,
};
const data = chart([route], filter, 'tokens', 0);
it('keeps bounded chart totals and export rows in the selected UTC interval', () => {
  expect(data).toMatchObject({
    value: 18,
    total: 2,
    covered: 1,
    unit: 'tokens',
    from: route.date,
    through: route.date,
  });
  expect(chartCsv(data)).toContain('2026-03-01,tokens,tokens,18,1,2');
  expect(shareable(chart([route], { ...filter, from: '2020-01-01' }, 'tokens', 0))).toBe(false);
  expect(chart([{ ...route, covered: 0 }], filter, 'tokens', 0).value).toBeNull();
});
it('grants the exact visible pin only and revokes across replacement, layout lease and profile', () => {
  let scene: Scene = { cards: [] };
  const bounds = { x: 32, y: 128, width: 512, height: 288 };
  const b = new Broker('atrium', {
    present(next) {
      scene = next;
    },
    measure: () => ({
      safe: bounds,
      focus: scene.cards[0]?.id ?? null,
      surfaces: scene.cards.map((c) => ({
        id: c.id,
        kind: 'chart',
        visibility: c.minimized ? 'minimized' : 'visible',
        contentVersion: c.contentVersion,
        bounds,
        ready: true,
      })),
    }),
  });
  const scope = { version: 1, profile: 'atrium' };
  b.authorize();
  b.plot(data);
  const id = scene.cards[0].id;
  const { epoch } = b.call('workspace.snapshot', scope) as { epoch: string };
  const query = (args = {}) => b.call('stats.query', { ...scope, id, epoch, ...args });
  expect(query()).toEqual({ status: 'denied' });
  b.share(id);
  expect(query()).toEqual({ status: 'ok', chart: data });
  expect(query({ profile: 'second' })).toEqual({ status: 'denied' });
  expect(query({ include: 'details' })).toEqual({ status: 'denied' });
  b.manual({ action: 'place', id, bounds });
  b.manual({ action: 'minimize', id });
  expect(query()).toEqual({ status: 'denied' });
  const before = structuredClone(scene);
  b.plot(data);
  expect(scene).toEqual(before);
  expect(query()).toEqual({ status: 'denied' });
  b.plot({ ...data, read: data.read + 1 });
  expect(scene.cards).toHaveLength(1);
  expect(scene.cards[0]).toMatchObject({ id, contentVersion: 2, minimized: true, bounds });
  b.revoke();
  expect(query()).toEqual({ status: 'denied' });
});
it('strips chart details before recovery', () => {
  const card = {
    id: 'chart',
    content: { kind: 'note' as const, title: 'Local', body: 'Snapshot', source: 'Local' },
    contentVersion: 1,
    minimized: false,
    bounds: { x: 0, y: 0, width: 440, height: 225 },
  };
  saveView('p', {
    cards: [
      { ...card, plot: data },
      { ...card, id: 'keep' },
    ],
  });
  expect(loadView('p')?.cards.map((c) => c.id)).toEqual(['keep']);
});

// Exercise the actual control while the card keeps its identity.
it('resets the sharing button when a pinned chart loses its grant', async () => {
  const target = document.createElement('main');
  let scene: Scene = { cards: [] };
  const broker = new Broker('atrium', {
    present(next) {
      scene = next;
    },
    measure: () => null,
  });
  broker.authorize();
  broker.plot(data);
  const narration = new Narration(() => ({ stage: target, hidden: false, scene, measure: () => null }));
  const app = mount(Toolbar, {
    target,
    props: {
      scene,
      broker,
      narration,
      granted: true,
      attached: true,
      chartId: scene.cards[0].id,
      allow: () => {},
      stop: () => {},
    },
  });
  try {
    const button = () => target.querySelector<HTMLButtonElement>('[aria-pressed]')!;
    button().click();
    flushSync();
    expect(button().textContent).toBe('Stop sharing chart');
    broker.plot({ ...data, read: data.read + 1 });
    flushSync();
    expect(button().textContent).toBe('Share chart with client');
    button().click();
    flushSync();
    expect(button().getAttribute('aria-pressed')).toBe('true');
  } finally {
    await unmount(app);
  }
});
