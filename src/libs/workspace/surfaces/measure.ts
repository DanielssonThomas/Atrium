import type { View } from './broker';
import type { Bounds } from './contract';
import { layout, overlaps, type Scene } from './layout';

export function rect(element: HTMLElement): Bounds {
  const { x, y, width, height } = element.getBoundingClientRect();
  return { x, y, width, height };
}
export function measure(stage: HTMLElement, scene: Scene): View | null {
  if (
    document.hidden ||
    !stage.isConnected ||
    !stage.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  )
    return null;
  const safe = rect(stage);
  if (safe.width < 470 || safe.height < 230) return null;
  const elements = [...stage.querySelectorAll<HTMLElement>('[data-surface]')];
  const cards = layout(scene, safe);
  if (elements.length !== cards.length) return null;
  const view: View = { safe, focus: null, surfaces: [] };
  for (const [index, element] of elements.entries()) {
    const card = cards[index];
    if (
      String(card.contentVersion) !== element.dataset.version ||
      card.id !== element.dataset.surface ||
      card.minimized !== element.hidden
    )
      return null;
    const bounds = card.minimized ? null : rect(element);
    if (bounds) {
      if (
        !element.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ||
        Object.entries(bounds).some(([k, v]) => Math.abs(v - card.box[k as keyof Bounds]) > 1)
      )
        return null;
      if (element.contains(document.activeElement)) view.focus = card.id;
      for (const earlier of view.surfaces)
        if (earlier.bounds && overlaps(bounds, earlier.bounds)) earlier.visibility = 'obscured';
    }
    view.surfaces.push({
      id: card.id,
      kind: card.plot ? 'chart' : card.content.kind,
      contentVersion: card.contentVersion,
      bounds,
      visibility: bounds ? 'visible' : 'minimized',
      ready: !!bounds && card.content.kind === 'note',
    });
  }
  return view;
}
