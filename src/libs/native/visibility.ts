import { invoke, isTauri } from '@tauri-apps/api/core';

// The page can remain visible to WebView2 while other windows cover it.
// Share one probe across the main emblem and settings previews.
const viewers = new Set<(visible: boolean) => void>();
let timer: ReturnType<typeof setTimeout> | undefined;
let serial = 0;

async function check() {
  clearTimeout(timer);
  const generation = ++serial;
  if (document.hidden || !viewers.size) return;
  const exposed = await invoke<boolean>('window_exposed').catch(() => true);
  if (generation !== serial) return;
  for (const notify of viewers) notify(exposed);
  timer = setTimeout(check, 500);
}

export function watchVisibility(notify: (visible: boolean) => void) {
  if (!isTauri()) return () => {};
  viewers.add(notify);
  if (viewers.size === 1) {
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    window.addEventListener('blur', check);
  }
  void check();
  return () => {
    viewers.delete(notify);
    if (viewers.size) return;
    ++serial;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', check);
    window.removeEventListener('focus', check);
    window.removeEventListener('blur', check);
  };
}
