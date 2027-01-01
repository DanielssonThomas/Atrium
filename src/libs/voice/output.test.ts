// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { Voice } from './voice.svelte';

import { audio, pcm, engine, draft, voice, speak, cancel, voices, click, settle } from './voice.fixture';
it('keeps No voice independent of recording and fences a pending read across re-enable', async () => {
  voices.push({ localService: true, name: 'Local', voiceURI: 'local', lang: 'en-US' });
  try {
    speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    await settle();
    const observer = vi.fn();
    voice.read('First', observer);
    const queued = speak.mock.calls[0][0];
    click('No voice');
    queued.onstart();
    queued.onend();
    expect(observer.mock.calls).toEqual([['interrupted']]);
    expect(voice.talking).toBe(false);
    expect(cancel).toHaveBeenCalledOnce();
    expect(document.body.textContent).not.toContain('Test voice');
    voice.read('Blocked', observer);
    expect(observer).toHaveBeenCalledTimes(2);
    click('Record');
    await settle();
    audio();
    click('Enable speech');
    click('No voice');
    expect(voice.recording).toBe(true);
    click('Finish');
    await settle();
    click('Enable speech');
    voice.autoRead = true;
    const pending = voice.reader();
    click('No voice');
    expect(voice.autoRead).toBe(false);
    expect(draft).toHaveBeenCalledExactlyOnceWith('draft');
    expect(pcm).toHaveLength(4);
    voice.setMuted(true);
    voice.setMuted(false);
    const discover = vi.spyOn(speechSynthesis, 'getVoices');
    const restored = new Voice(engine, draft);
    restored.read('Cold');
    restored.dispose();
    speechSynthesis.dispatchEvent(new Event('voiceschanged'));
    expect(discover).not.toHaveBeenCalled();
    click('Enable speech');
    voice.autoRead = true;
    pending('Late');
    expect(speak).toHaveBeenCalledOnce();
  } finally {
    voices.pop();
  }
});
