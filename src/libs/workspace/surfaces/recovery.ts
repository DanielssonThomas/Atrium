import { savedCard } from './contract';
import type { Scene } from './layout';

// Window/session scope only. Never restore authority, operation IDs, focus
// requests, stream state or execution. Treat stored input as untrusted.
const key = (profile: string) => `atrium.presentation.v1.${profile}`;
export function saveView(profile: string, scene: Scene) {
  try {
    sessionStorage.removeItem(key(profile));
    const cards = scene.cards.filter((card) => !card.plot);
    if (cards.length) sessionStorage.setItem(key(profile), JSON.stringify({ profile, ...scene, cards }));
  } catch {
    /* A private or full store leaves recovery in memory only. */
  }
}
export function loadView(profile: string): Scene | undefined {
  try {
    const raw = sessionStorage.getItem(key(profile));
    if (!raw || raw.length > 512000) return;
    const saved = JSON.parse(raw);
    if (saved?.profile !== profile || !Array.isArray(saved.cards) || saved.cards.length > 12) return;
    const cards = [];
    const ids = new Set<string>();
    for (const entry of saved.cards) {
      if (!savedCard.accepts(entry) || ids.has(entry.id) || !entry.bounds.width || !entry.bounds.height)
        return;
      ids.add(entry.id);
      cards.push(entry);
    }
    const anchors = cards.filter((c) => c.content.kind === 'browser');
    if (anchors.length > 2) return;
    const expanded = anchors.find((c) => !c.minimized && c.id === saved.expanded)?.id;
    return { cards, expanded };
  } catch {
    return;
  }
}
