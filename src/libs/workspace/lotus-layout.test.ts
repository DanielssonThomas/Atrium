// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
const theme = readFileSync('src/libs/ui/theme/tokens.css', 'utf8');
const template = readFileSync('src/libs/workspace/WorkspaceTemplate.svelte', 'utf8');

// Exercise the real CSS cascade. jsdom exposes the specified sizing rules but
// cannot check the final rendered shape, which is checked in WebView2.
it('keeps the lotus dictation surface square in both layouts despite shared button sizing', () => {
  const style = document.createElement('style');
  const button = document.createElement('button');
  style.textContent = theme + '\n' + template.split('<style>')[1].split('</style>')[0];
  document.head.append(style);
  document.body.append(button);
  try {
    for (const classes of ['emblem', 'emblem compact']) {
      button.className = classes;
      const css = getComputedStyle(button);
      expect(css.aspectRatio).toBe('1');
      expect(css.height).toBe('auto');
    }
  } finally {
    button.remove();
    style.remove();
  }
});
