<script lang="ts">
  import type { Visualizer } from './visualizer.svelte';
  let { visualizer }: { visualizer: Visualizer } = $props();
</script>

<h3>Audio visualizer</h3>
<p>Uses the whole mix of system audio from Windows default playback. Audio is analyzed locally.</p>
<label><input type="checkbox" bind:checked={visualizer.enabled} /> Enable audio visualizer</label>
<p>Playback source: Windows default playback</p>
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
