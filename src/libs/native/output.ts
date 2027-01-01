// Playback belongs entirely to one approved local media card. This read-only
// branch ends at the analyser. Nothing connects to the audio destination.
type Kind = 'audio' | 'video';
type Player = HTMLMediaElement & { captureStream(): MediaStream };
type Source = {
  supported?: () => boolean;
  start: (
    levels: (bands: number[]) => void,
    fail: () => void,
    live: (running: boolean) => void,
    kind: Kind,
  ) => Promise<() => Promise<void>>;
};

function supported() {
  return (
    /Windows NT/.test(navigator.userAgent) &&
    typeof AudioContext === 'function' &&
    'captureStream' in HTMLMediaElement.prototype
  );
}

function audible(node: HTMLMediaElement) {
  return (
    node.isConnected &&
    !document.hidden &&
    !node.paused &&
    !node.ended &&
    !node.error &&
    !node.muted &&
    node.volume > 0 &&
    node.currentSrc.startsWith('blob:') &&
    !node.srcObject &&
    !node.closest('[hidden]')
  );
}

function levels(data: Float32Array, step: number) {
  const sums = [0, 0, 0, 0];
  for (let i = 1; i < data.length; i++) {
    const hz = i * step;
    if (hz < 30 || hz >= 16000 || !Number.isFinite(data[i])) continue;
    sums[hz < 200 ? 0 : hz < 800 ? 1 : hz < 4000 ? 2 : 3] += 10 ** (data[i] / 10);
  }
  return sums.map((sum) => Math.min(1, Math.sqrt(sum)));
}

export const playbackSource: Source = {
  supported,
  async start(emit, fail, live, kind) {
    if (!supported()) throw Error('Unsupported media analysis.');
    const selector = `${kind}[data-visualizer-source]`;
    let player: Player | undefined;
    let url = '';
    let context: AudioContext | undefined;
    let input: MediaStreamAudioSourceNode | undefined;
    let stream: MediaStream | undefined;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    let interval: ReturnType<typeof setInterval> | undefined;
    const owner = new AbortController();
    let trackEvents: AbortController | undefined;
    live(false);
    function release() {
      clearInterval(interval);
      clearTimeout(waiting);
      trackEvents?.abort();
      input?.disconnect();
      for (const track of stream?.getTracks() ?? []) track.stop();
      url = '';
      stream = undefined;
      input = undefined;
      player = undefined;
      live(false);
    }
    function sync() {
      if (owner.signal.aborted) return;
      if (player && audible(player) && player.currentSrc === url && player.matches(selector)) return;
      release();
      const next = Array.from(document.querySelectorAll<Player>(selector)).find(audible);
      if (!next) return;
      try {
        player = next;
        url = next.currentSrc;
        const tap = next.captureStream();
        stream = tap;
        trackEvents = new AbortController();
        const signal = trackEvents.signal;
        // WebView2 can populate the stream after captureStream returns.
        tap.onaddtrack = ({ track }) => {
          if (signal.aborted || track.kind === 'video') track.stop();
        };
        for (const track of tap.getVideoTracks()) track.stop();
        const deadline = performance.now() + 1500;
        const waitForAudio = () => {
          if (signal.aborted) return;
          if (!audible(next) || next.currentSrc !== url || !next.matches(selector)) {
            sync();
            return;
          }
          const [audio] = tap.getAudioTracks();
          if (!audio) {
            if (performance.now() >= deadline) fail();
            else waiting = setTimeout(waitForAudio, 25);
            return;
          }
          try {
            audio.addEventListener(
              'ended',
              () => {
                if (!audible(next)) sync();
                else fail();
              },
              { signal },
            );
            context ??= new AudioContext();
            const engine = context;
            const analyser = engine.createAnalyser();
            analyser.fftSize = 2048;
            analyser.smoothingTimeConstant = 0;
            input = engine.createMediaStreamSource(tap);
            input.connect(analyser);
            const bins = new Float32Array(analyser.frequencyBinCount);
            void engine.resume().catch(() => {
              if (!signal.aborted) fail();
            });
            interval = setInterval(() => {
              if (!audible(next) || !next.matches(selector) || next.currentSrc !== url) {
                sync();
                return;
              }
              if (engine.state !== 'running' || audio.readyState !== 'live') {
                fail();
                return;
              }
              if (audio.muted) {
                live(false);
                return;
              }
              try {
                analyser.getFloatFrequencyData(bins);
                live(true);
                emit(levels(bins, engine.sampleRate / analyser.fftSize));
              } catch {
                fail();
              } finally {
                bins.fill(0);
              }
            }, 50);
          } catch {
            release();
            fail();
          }
        };
        waitForAudio();
      } catch {
        release();
        fail();
      }
    }
    for (const name of ['playing', 'pause', 'ended', 'volumechange', 'emptied', 'error']) {
      document.addEventListener(
        name,
        (event) => {
          if (event.target instanceof HTMLMediaElement && event.target.matches(selector)) sync();
        },
        { capture: true, signal: owner.signal },
      );
    }
    sync();
    return async () => {
      owner.abort();
      release();
      await context?.close();
    };
  },
};
