import type { Services } from '../native';
import { approach } from './framing';
import { advance, wave } from './motion';
import { renderer } from './renderer';
import type { Scene } from './scene';

export function playback(
  canvas: HTMLCanvasElement,
  ring: HTMLElement,
  art?: Scene['art'],
  watchVisibility?: Services['watchVisibility'],
) {
  let display = renderer(canvas, art);
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let scene: Scene;
  let frame = 0;
  let rest: ReturnType<typeof setTimeout> | undefined;
  let last = 0;
  let time = 0;
  let progress = 0;
  let work = 0;
  let voice = 0;
  let compact = 0;
  let finish = 0;
  let waves = wave();
  let pixels = 0;

  let exposed = true;
  function paused() {
    return document.hidden || (!exposed && scene?.state === 'idle');
  }

  function request() {
    clearTimeout(rest);
    if (frame || paused() || !display || !pixels) return;
    frame = requestAnimationFrame(draw);
  }

  function draw(now: number) {
    frame = 0;
    if (!scene || !display || paused()) return;
    const reduced = media.matches;
    const seconds = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (!reduced) time += seconds;
    const idle = scene.state === 'idle' || scene.state === 'visualizer';
    const thinking = scene.state === 'thinking';
    const target = scene.state === 'talking' && !reduced ? scene.level : 0;
    progress = advance(progress, scene.state, seconds, reduced);
    work = thinking ? Math.min(1, work + seconds * 3) : Math.max(0, work - seconds * 2);
    voice = approach(voice, target, seconds, reduced);
    compact = approach(compact, Number(scene.compact), seconds, reduced);
    const music = scene.state === 'visualizer';
    finish = approach(finish, Number(music), seconds, reduced);
    if (reduced) work = Number(thinking);
    if (canvas.width !== pixels && pixels > 0) canvas.width = canvas.height = pixels;
    if (music && !reduced) waves.update(time, scene.bass);
    display.draw(scene, progress, time, waves, work, voice, compact, finish);
    ring.classList.toggle('visible', work > 0);
    ring.style.opacity = String(work);
    ring.style.scale = String(1 + (1 - work) * 0.18);
    const moving =
      progress !== Number(!idle) ||
      work !== Number(thinking) ||
      voice !== target ||
      compact !== Number(scene.compact) ||
      finish !== Number(music);
    if (!reduced && moving) request();
    else if (!reduced && (idle || scene.state === 'talking')) rest = setTimeout(request, 1000 / 24);
    else last = 0;
  }

  function suspend() {
    clearTimeout(rest);
    cancelAnimationFrame(frame);
    last = frame = 0;
    waves = wave();
    request();
  }
  function restore() {
    display = renderer(canvas, art);
    request();
  }
  const resize = new ResizeObserver(() => {
    pixels = Math.min(1440, Math.ceil(canvas.clientWidth * window.devicePixelRatio));
    request();
  });
  const disconnect = watchVisibility?.((visible) => {
    if (visible === exposed) return;
    exposed = visible;
    if (scene?.state === 'idle') suspend();
  });
  resize.observe(canvas);
  document.addEventListener('visibilitychange', suspend);
  media.addEventListener('change', suspend);
  canvas.addEventListener('webglcontextrestored', restore);
  return {
    update(next: Scene) {
      if (scene?.state === 'visualizer' && next.state !== 'visualizer') waves = wave();
      if (!scene) {
        compact = Number(next.compact);
        finish = Number(next.state === 'visualizer');
      }
      scene = next;
      if (paused()) suspend();
      else request();
    },
    dispose() {
      document.removeEventListener('visibilitychange', suspend);
      media.removeEventListener('change', suspend);
      canvas.removeEventListener('webglcontextrestored', restore);
      disconnect?.();
      resize.disconnect();
      clearTimeout(rest);
      cancelAnimationFrame(frame);
      display?.dispose();
    },
  };
}
