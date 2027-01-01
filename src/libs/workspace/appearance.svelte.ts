import { visible } from '../profiles';
import { Library, type EmblemState } from '../emblem';

const defaults = {
  center: 75,
  corner: 64,
  pearl: '#f5f5f7',
  silver: '#acb4c3',
  visualizer: false,
  automatic: false,
};
function read(key: string) {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      v &&
      Number.isInteger(v.center) &&
      v.center >= 40 &&
      v.center <= 100 &&
      Number.isInteger(v.corner) &&
      v.corner >= 48 &&
      v.corner <= 96 &&
      [v.pearl, v.silver].every((s) => /^#[0-9a-f]{6}$/i.test(s)) &&
      visible(v.pearl, v.silver) &&
      typeof v.visualizer === 'boolean'
    ) {
      return {
        center: Number(v.center),
        corner: Number(v.corner),
        pearl: String(v.pearl),
        silver: String(v.silver),
        visualizer: Boolean(v.visualizer),
        automatic: v.automatic === true,
      };
    }
  } catch {
    /* Corrupt preferences never block the workspace. */
  }
  return { ...defaults };
}

export class Appearance {
  readonly library: Library;
  values = $state({ ...defaults });
  preview = $state<EmblemState>('idle');
  compact = $state(false);
  level = $state(0);
  bass = $state(0);
  saved = $state(true);
  private width = $state(window.innerWidth);
  private height = $state(window.innerHeight);
  // Reserve the header and composer first. ViewSpan fits every pose inside this frame.
  frame = $derived(
    Math.floor(Math.max(0, Math.min(this.width * 0.9, this.height - 228, this.height * 0.76, 700))),
  );
  center = $derived(this.values.automatic ? defaults.center : this.values.center);
  corner = $derived(
    Math.min(
      this.values.automatic ? defaults.corner : this.values.corner,
      Math.max(48, Math.floor(Math.min(this.width / 10, this.height / 8))),
    ),
  );
  error = $state('');
  color(key: 'pearl' | 'silver', input: HTMLInputElement) {
    const next = { ...this.values, [key]: input.value };
    if (!visible(next.pearl, next.silver)) {
      this.error = 'Increase petal or rim contrast with the canvas.';
      input.value = this.values[key];
      return;
    }
    this.error = '';
    this.values = next;
  }
  resetSize() {
    this.values = { ...this.values, center: defaults.center, corner: defaults.corner, automatic: false };
  }
  private pulse?: ReturnType<typeof setTimeout>;
  constructor(profile = 'atrium') {
    this.library = new Library(profile);
    const key = profile === 'atrium' ? 'atrium.appearance.v1' : 'atrium.appearance.v1.' + profile;
    this.values = read(key);
    $effect(() => {
      const resize = () => {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
      };
      window.addEventListener('resize', resize);
      return () => {
        window.removeEventListener('resize', resize);
        clearTimeout(this.pulse);
      };
    });
    $effect(() => {
      const data = JSON.stringify(this.values);
      try {
        localStorage.setItem(key, data);
        this.saved = true;
      } catch {
        this.saved = false;
      }
    });
    $effect(() => {
      const mode = this.preview;
      if (mode !== 'visualizer' && mode !== 'talking') return;
      let tick = 0;
      const timer = setInterval(() => {
        tick += 0.18;
        this.level = 0.36 + Math.sin(tick * 2.7) ** 2 * 0.55;
      }, 65);
      return () => {
        clearInterval(timer);
        this.level = 0;
      };
    });
  }
  hit() {
    this.bass = 1;
    clearTimeout(this.pulse);
    this.pulse = setTimeout(() => {
      this.bass = 0;
    }, 100);
  }
  reset() {
    this.error = '';
    this.values = { ...defaults };
  }
  exit() {
    this.library.cancel();
    this.preview = 'idle';
    this.compact = false;
    clearTimeout(this.pulse);
    this.bass = 0;
  }
}
