<script lang="ts">
  import { onDestroy } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import type { WakeControls } from './controls';
  let { wake }: { wake: WakeControls } = $props();
  onDestroy(() => {
    if (wake.calibrating) wake.cancel();
  });
</script>

<section aria-labelledby="wake-title">
  <h3 id="wake-title">Experimental name wake</h3>
  <p>
    Choose a specific microphone for local listening while Atrium is open, including when minimized. Wake is
    off on launch.
  </p>
  <p>
    Say “{wake.phrase}”, then pause until listening before speaking your request. A wake never sends a request
    or starts a paid call automatically.
  </p>
  <label>
    <input
      type="checkbox"
      checked={wake.longer}
      disabled={wake.busy}
      onchange={(event) => wake.setLonger(event.currentTarget.checked)}
    />
    Use longer phrase: “Hey {wake.name}”
  </label>
  <p aria-live="polite">{wake.status} · {wake.device} · {wake.hits} detections</p>
  <ButtonAtom disabled={!wake.enabled && (wake.busy || !wake.available)} onclick={() => wake.toggle()}>
    {wake.enabled ? 'Disable wake' : 'Enable wake'}
  </ButtonAtom>
  <p>
    Optional calibration adjusts the speaking volume threshold using five separate examples. It does not
    change the model.
  </p>
  {#if wake.calibrating}
    <p aria-live="polite">Examples: {wake.count} / 5. Review and apply when ready.</p>
    <ButtonAtom disabled={wake.busy || !wake.available || wake.count >= 5} onclick={() => wake.sample()}
      >Record example</ButtonAtom
    >
    <ButtonAtom disabled={wake.busy || !wake.ready} onclick={() => wake.apply()}>Apply calibration</ButtonAtom
    >
    <ButtonAtom onclick={() => wake.cancel()}>Cancel</ButtonAtom>
  {:else}
    <ButtonAtom disabled={wake.busy || !wake.available} onclick={() => wake.calibrate()}
      >{wake.calibrated ? 'Redo calibration' : 'Calibrate'}</ButtonAtom
    >
  {/if}
  {#if wake.calibrated}
    <ButtonAtom disabled={wake.busy} onclick={() => wake.remove()}>Delete calibration</ButtonAtom>
  {/if}
  <p>Real microphone and hardware qualification is still pending.</p>
</section>

<style>
  section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space);
    border-block: 1px solid var(--line);
    padding-block: var(--space);
  }
  h3,
  p {
    margin: 0;
  }
  h3 {
    font-size: 1rem;
  }
  p {
    color: var(--muted);
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  p[aria-live] {
    color: inherit;
  }
  label {
    overflow-wrap: anywhere;
  }
</style>
