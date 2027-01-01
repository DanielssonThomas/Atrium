<script lang="ts">
  import type { Visualizer } from './visualizer.svelte';
  let { visualizer }: { visualizer: Visualizer } = $props();
</script>

<h3>Audio visualizer</h3>
<p>
  Choose one local media source. Only audio from the first playing card of that type is analyzed. Playback
  stays in its original player.
</p>
<label
  >Playback source
  <select bind:value={visualizer.media}>
    <option value="audio">Local audio card</option>
    <option value="video">Local video card</option>
  </select>
</label>
<p>
  System audio from Windows default playback is unavailable pending qualification. No microphone, recording or
  upload.
</p>
<label
  ><input type="checkbox" disabled={!visualizer.available} bind:checked={visualizer.enabled} /> Enable audio visualizer</label
>
<p role="status">
  {!visualizer.available
    ? 'Requires a supported Windows media player.'
    : visualizer.enabled
      ? 'Allowed for this profile until switched or closed. Analysis pauses outside idle, on mute and with reduced motion.'
      : 'Off. Enabling grants local analysis for this session.'}
</p>
<label><input type="checkbox" aria-label="Bass motion" bind:checked={visualizer.motion} /> Bass motion</label>
<label
  >Intensity <output>{Math.round(visualizer.intensity * 100)}%</output>
  <input type="range" min="0" max="1" step="0.05" bind:value={visualizer.intensity} />
</label>
{#if visualizer.failed}<p role="alert">Playback analysis stopped. Enable it again to retry.</p>{/if}

<style>
  label {
    display: block;
    margin: 16px 0;
  }
  select {
    display: block;
    margin-top: 8px;
    background: var(--panel);
    color: var(--text);
    font: inherit;
    padding: 8px;
    border-radius: 8px;
    color-scheme: dark;
  }
  input {
    accent-color: var(--pearl);
  }
  input[type='range'] {
    display: block;
    width: 100%;
    margin: 12px 0;
  }
  output {
    float: right;
    color: var(--muted);
  }
</style>
