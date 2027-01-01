// Workspace results enter only as broker-approved cards or a pinned statistics plot.
// Turn prose stays in ReplyMolecule and History. Activity owns decisions, receipts
// and expiring calendar overlaps. Reviewing never dispatches, shares or opens content.
import type { Card } from './layout';
import type { View } from './broker';
import { destination } from './browser';

export function describe(card: Card, stage: HTMLElement) {
  const { title, body, kind } = card.content;
  const node = stage.querySelector<HTMLElement>(`[data-surface="${card.id}"]`);
  if (!node || node.hidden) return 'Reference unavailable.';
  if (card.plot) {
    const { value, unit, label, covered, total } = card.plot;
    const totalLabel = value === null ? 'Unknown' : `${value} ${unit}`;
    return `${label}. ${totalLabel}. ${covered} of ${total} turns reported.`;
  }
  if (kind === 'browser') return `Browser reference. ${title}`;
  if (kind !== 'note' && !node.querySelector('[data-media="ready"]')) return `Sample unavailable. ${title}`;
  return `${title}. ${body.slice(0, 200)}`;
}

function readiness(card: Card, node: HTMLElement | null, surface?: View['surfaces'][number]) {
  const { kind, source } = card.content;
  if (card.minimized) return 'Minimized · Restore to view';
  if (
    !surface ||
    surface.contentVersion !== card.contentVersion ||
    Number(node?.dataset.version) !== card.contentVersion
  )
    return 'Unconfirmed · Check the workspace';
  if (surface.visibility === 'obscured') return 'Obscured · Review overlapping cards';
  if (surface.visibility !== 'visible' || !surface.bounds) return 'Hidden · Review the layout';
  if (kind === 'browser') {
    if (!destination(source) || surface.page?.denied) return 'Blocked · Review the source';
    if (!surface.page) return 'Waiting for approval · Review the address on the card';
    if (surface.page.status === 'failed') return 'Page unavailable · Review before retrying';
  }
  if (surface.ready) return 'Visible · Ready';
  if (card.plot || kind === 'browser' || kind === 'note' || node?.querySelector('[data-media="loading"]'))
    return 'Not ready · Check again';
  return 'Sample unavailable · Choose a local file on the card';
}

export function reference(card: Card, stage: HTMLElement, view: View | null) {
  const { title, body, kind, source } = card.content;
  const node = stage.querySelector<HTMLElement>(`[data-surface="${card.id}"]`);
  const measured = view?.surfaces.find((v) => v.id === card.id);
  const status = readiness(card, node, measured);
  const origin = kind === 'browser' ? destination(source) : '';

  return {
    id: card.id,
    title,
    version: card.contentVersion,
    kind: card.plot ? 'chart' : kind,
    source:
      kind === 'browser'
        ? origin.startsWith('https:')
          ? new URL(origin).origin
          : origin || 'Unapproved address'
        : source,
    details: card.plot ? describe(card, stage) : body,
    status,
  };
}
export function layoutNotice(receipt: object) {
  switch ('status' in receipt && receipt.status) {
    case 'applied':
      return 'Layout applied · Review cards for current readiness';
    case 'conflict':
      return 'Layout conflict · Check the latest layout before making changes';
    case 'denied':
      return 'Layout denied · Check access and input';
    case 'anchored':
      return 'Page anchored · Review placement';
    case 'invalid':
      return 'Unsupported layout · Check the request';
    default:
      return 'Layout unconfirmed · Check the workspace before retrying';
  }
}
