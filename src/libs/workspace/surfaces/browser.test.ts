import { expect, it } from 'vitest';
import { change, layout, overlaps, type Scene } from './layout';
import { apply, type Mutation } from './contract';

const box = { x: 30, y: 145, width: 330, height: 130 };
const card = (id: string, kind: 'note' | 'browser') => ({
  id,
  content: { kind, title: id, body: 'Demo', source: 'https://example.org' },
  bounds: box,
  minimized: false,
  contentVersion: 1,
});

function changed(scene: Scene, mutations: Mutation[]) {
  const result = change(scene, mutations);
  if (!result) throw Error('Rejected layout');
  return result.scene;
}

it.each([720, 1240])('returns from full canvas without discarding changes at %i px', (width) => {
  const safe = { x: 24, y: 126, width, height: 390 };
  const scene: Scene = {
    cards: [card('a', 'browser'), card('b', 'browser'), card('c', 'note'), card('d', 'note')],
  };
  const before = layout(scene, safe);
  expect(overlaps(before[2].box, before[3].box)).toBe(true);
  for (const browser of before.slice(0, 2)) {
    for (const note of before.slice(2)) expect(overlaps(browser.box, note.box)).toBe(false);
  }
  const mutations = [{ action: 'full', id: 'b' }];
  expect(
    apply.accepts({ profile: 'atrium', version: 1, epoch: 'x', revision: 1, operation: 'x', mutations }),
  ).toBe(true);
  const full = changed(scene, mutations as Mutation[]);
  expect(layout(full, safe)[1].box).toEqual(safe);
  expect(
    layout(full, safe)
      .filter((c) => !c.minimized)
      .map((c) => c.id),
  ).toEqual(['b']);
  const returned = changed(full, [{ action: 'restore', id: 'b' }]);
  expect(layout(returned, safe)).toEqual(before);
  const expanded = changed(scene, [{ action: 'focus', id: 'a' }]);
  const back = changed(expanded, [
    { action: 'full', id: 'a' },
    { action: 'restore', id: 'a' },
  ]);
  expect(layout(back, safe)).toEqual(layout(expanded, safe));
  const edited = changed(expanded, [{ action: 'place', id: 'c', bounds: { ...box, y: 189 } }]);
  const interrupted = changed(edited, [{ action: 'restore', id: 'a' }]);
  const restored = layout(interrupted, safe);
  expect(restored.find((c) => c.id === 'c')?.box.y).toBe(189);
  expect(restored.find((c) => c.id === 'a')?.box).toEqual(before[0].box);
});
