import type { Voice } from '../../voice';
import type { Scene } from './layout';

import { describe, reference } from './review';
import type { View } from './broker';
type Cue = { utterance: number; segment: number; id: string; caption: string; base: Scene };

// The scene object is the immutable layout revision. Never write temporary focus to it.
export class Narration {
  private generation = 0;
  active = $state(false);
  cue = $state.raw<Cue>();
  message = $state('');
  pins = $state.raw(new Set<string>());
  reference = $state.raw<ReturnType<typeof reference> & { index: number }>();
  constructor(
    private read: () => {
      voice?: Voice;
      scene: Scene;
      stage: HTMLElement;
      hidden: boolean;
      measure: () => View | null;
    },
  ) {}
  inspect(index: number) {
    this.stop();
    const { scene, stage, hidden, measure } = this.read();
    const card = scene.cards[index];
    if (!card || hidden || document.hidden) return;
    this.reference = { ...reference(card, stage, measure()), index };
  }
  refresh() {
    if (this.reference) this.inspect(this.reference.index);
  }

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
    this.reference = undefined;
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
    this.reference = undefined;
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
