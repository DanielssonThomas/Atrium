<script lang="ts">
  import { onDestroy } from 'svelte';
  import { mediaTypes, type Content } from './contract';
  let { content, visible, interrupt }: { content: Content; visible: boolean; interrupt: () => void } =
    $props();
  let files = $state.raw<File[]>([]);
  let index = $state(0);
  let captions = $state('');
  let words = $state('');
  function loadTrack(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = '';
    if (!file || !/\.vtt$/i.test(file.name) || file.size > 262144) return;
    if (captions) URL.revokeObjectURL(captions);
    words = '';
    captions = URL.createObjectURL(new Blob([file], { type: 'text/vtt' }));
  }
  function show(track: HTMLTrackElement) {
    words = Array.from(track.track.activeCues ?? [], (c) => (c as VTTCue).text).join(' ');
  }
  let url = $state('');
  let status = $state<'missing' | 'loading' | 'ready' | 'failed'>('missing');
  let paused = $state(true);
  let media = $state<HTMLMediaElement>();
  let still = $state<HTMLCanvasElement>();
  const gallery = $derived(content.kind === 'gallery');
  const animated = $derived(content.kind === 'gif');
  const accept = $derived(mediaTypes[content.kind]);
  function stop() {
    media?.pause();
    paused = true;
  }
  $effect(() => {
    if (!visible) stop();
  });
  function clear() {
    stop();
    if (captions) URL.revokeObjectURL(captions);
    captions = words = '';
    if (url) URL.revokeObjectURL(url);
    url = '';
  }
  onDestroy(clear);
  function open(at: number) {
    interrupt();
    clear();
    index = at;
    const file = files[at];
    if (!file || !accept.split(',').includes(file.type) || !file.size || file.size > 64 * 1024 * 1024) {
      status = 'failed';
      return;
    }
    status = 'loading';
    url = URL.createObjectURL(file);
  }
  function choose(node: HTMLInputElement) {
    const selected = Array.from(node.files ?? []);
    node.value = '';
    if (!selected.length) return;
    files = selected.length <= (gallery ? 12 : 1) ? selected : [];
    open(0);
  }
  function loaded(img: HTMLImageElement) {
    if (img.src !== url) return;
    if (animated && still) {
      const ratio = Math.min(1, 768 / Math.max(img.naturalWidth, img.naturalHeight));
      still.width = Math.max(1, Math.floor(img.naturalWidth * ratio));
      still.height = Math.max(1, Math.floor(img.naturalHeight * ratio));
      still.getContext('2d')?.drawImage(img, 0, 0, still.width, still.height);
    }
    status = 'ready';
  }
  function failed(src: string) {
    if (src !== url) return;
    interrupt();
    status = 'failed';
  }
</script>

<section data-media={status}>
  <small>{content.kind} · {content.source}</small>
  <div>{content.body}</div>
  <label
    >Choose local {content.kind}
    <input type="file" {accept} multiple={gallery} onchange={(e) => choose(e.currentTarget)} />
  </label>
  {#if status === 'failed' || status === 'missing'}
    <p role="alert">
      Sample unavailable. Choose a supported file up to 64 MiB{gallery ? ' (up to 12 images)' : ''}.
    </p>
  {:else if status === 'loading'}<p role="status">Opening local file…</p>{/if}
  {#if gallery && files.length > 1}
    <button type="button" disabled={!index} onclick={() => open(index - 1)}>Previous</button>
    {index + 1} / {files.length}
    <button type="button" disabled={index === files.length - 1} onclick={() => open(index + 1)}>Next</button>
  {/if}
  {#if url && status !== 'failed'}
    {#key url}
      {#if gallery || animated}
        <img
          src={url}
          alt={content.body}
          hidden={animated && paused}
          onload={(e) => loaded(e.currentTarget as HTMLImageElement)}
          onerror={(e) => failed(e.currentTarget.src)}
        />
        {#if animated}
          <canvas hidden={!paused} bind:this={still} aria-label={content.body}></canvas>
          <button
            type="button"
            onclick={() => {
              interrupt();
              paused = !paused;
            }}>{paused ? 'Play GIF' : 'Show still'}</button
          >
        {/if}
      {:else if content.kind === 'video'}
        <video
          muted
          controls
          data-visualizer-source
          aria-label={content.body}
          src={url}
          bind:this={media}
          onloadeddata={() => (status = 'ready')}
          onerror={(e) => failed(e.currentTarget.src)}
          onplay={interrupt}
          onseeking={interrupt}
          ><track kind="captions" label="Local captions" src={captions || undefined} default /></video
        >
      {:else}
        <audio
          controls
          data-visualizer-source
          aria-label={content.body}
          src={url}
          bind:this={media}
          onloadeddata={() => (status = 'ready')}
          onerror={(e) => failed(e.currentTarget.src)}
          onplay={interrupt}
          onseeking={interrupt}
          ><track
            kind="captions"
            label="Local captions"
            src={captions || undefined}
            default
            oncuechange={(e) => show(e.currentTarget as HTMLTrackElement)}
          /></audio
        >
      {/if}
      {#if !gallery && !animated}
        {#if words}<p>{words}</p>{/if}
        <label
          >Local captions (.vtt, up to 256 KiB)
          <input type="file" accept=".vtt" onchange={(e) => loadTrack(e.currentTarget)} />
        </label>
      {/if}
    {/key}
  {/if}
</section>

<style>
  section {
    overflow: auto;
    overflow-wrap: anywhere;
    padding: 8px 12px 22px;
    font-size: 13px;
  }
  small,
  label {
    color: var(--muted);
  }
  label {
    display: block;
    margin: 10px 0;
  }
  input,
  img,
  canvas,
  audio,
  video {
    width: 100%;
    max-height: 260px;
    object-fit: contain;
  }
  input {
    font-size: 12px;
  }
  p {
    color: var(--muted);
  }
</style>
