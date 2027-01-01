import type { EmblemState } from '../emblem';

const defaults = { center: 75, corner: 64, pearl: '#f5f5f7', silver: '#acb4c3', visualizer: false };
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
      typeof v.visualizer === 'boolean'
    ) {
      return {
        center: Number(v.center),
        corner: Number(v.corner),
        pearl: String(v.pearl),
        silver: String(v.silver),
        visualizer: Boolean(v.visualizer),
      };
    }
  } catch {
    /* Corrupt preferences never block the workspace. */
  }
  return { ...defaults };
}

export class Appearance {
  values = $state({ ...defaults });
  preview = $state<EmblemState>('idle');
  compact = $state(false);
  level = $state(0);
  bass = $state(0);
  saved = $state(true);
  private pulse?: ReturnType<typeof setTimeout>;
  constructor(profile = 'atrium') {
    const key = profile === 'atrium' ? 'atrium.appearance.v1' : 'atrium.appearance.v1.' + profile;
    this.values = read(key);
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
    this.values = { ...defaults };
  }
  exit() {
    this.preview = 'idle';
    this.compact = false;
    clearTimeout(this.pulse);
    this.bass = 0;
  }
}
