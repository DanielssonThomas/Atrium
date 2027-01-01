import type { Voice } from '../../voice';
import type { Scene, Card } from './layout';

type Cue = { utterance: number; segment: number; id: string; caption: string; base: Scene };
function describe(card: Card, stage: HTMLElement) {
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

// The scene object is the immutable layout revision. Never write temporary focus to it.
export class Narration {
  private generation = 0;
  active = $state(false);
  cue = $state.raw<Cue>();
  message = $state('');
  pins = $state.raw(new Set<string>());
  constructor(private read: () => { voice?: Voice; scene: Scene; stage: HTMLElement; hidden: boolean }) {}

  toggle(id: string) {
    this.stop();
    const pins = new Set(this.pins);
    if (pins.has(id)) pins.delete(id);
    else pins.add(id);
    this.pins = pins;
  }
  changed(next: Scene) {
    this.stop();
    this.pins = new Set([...this.pins].filter((id) => next.cards.some((c) => c.id === id)));
  }
  stop() {
    if (!this.active) return;
    ++this.generation;
    this.cue = undefined;
    this.active = false;
    const { voice } = this.read();
    if (voice?.speaking) voice.stop();
  }
  start() {
    const { voice, scene, stage, hidden } = this.read();
    if (
      !voice ||
      hidden ||
      !voice.canSpeak ||
      voice.recording ||
      voice.transcribing ||
      voice.pending ||
      voice.speaking ||
      document.hidden
    )
      return;
    const cards = scene.cards.filter((c) => !c.minimized && (!scene.full || scene.full === c.id));
    if (!cards.length) return;
    this.message = '';
    this.active = true;
    const utterance = ++this.generation;
    const next = (segment: number) => {
      if (utterance !== this.generation) return;
      const view = this.read();
      if (
        !voice.canSpeak ||
        view.scene !== scene ||
        view.hidden ||
        document.hidden ||
        !cards[segment] ||
        voice.speaking
      ) {
        this.active = false;
        return;
      }
      const card = cards[segment];
      const caption = describe(card, stage);
      voice.read(caption, (event) => {
        if (utterance !== this.generation) return;
        if (event === 'start') {
          this.cue = { utterance, segment, caption, id: card.id, base: scene };
          return;
        }
        this.cue = undefined;
        if (event === 'finished') queueMicrotask(() => next(segment + 1));
        else {
          this.active = false;
          if (event === 'failed')
            this.message = 'Speech unavailable. Read the cards or choose a local voice.';
        }
      });
    };
    next(0);
  }
}
