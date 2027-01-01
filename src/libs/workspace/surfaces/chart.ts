import { query } from './contract';
import { shareable, type Chart } from '../statistics/chart';
import type { Scene, Edit } from './layout';

export function plotEdits(scene: Scene, data: Chart | null) {
  const previous = scene.cards.find((c) => c.plot);
  if (data && (!shareable(data) || (!previous && scene.cards.length >= 12))) return null;
  const edits: Edit[] = previous ? [{ action: 'close', id: previous.id }] : [];
  const id = crypto.randomUUID();
  if (data)
    edits.push(
      {
        action: 'open',
        id,
        plot: data,
        bounds: { x: 40, y: 140, width: 460, height: 285 },
        content: { kind: 'note', title: 'Statistics', source: 'Local', body: 'Snapshot' },
      },
      { action: 'focus', id },
    );
  return edits;
}

export function requestedPlot(args: unknown, profile: string, epoch: string, shared: string, scene: Scene) {
  if (!query.accepts(args) || args.profile !== profile || args.epoch !== epoch || args.id !== shared) return;
  return scene.cards.find((c) => c.id === shared)?.plot;
}
