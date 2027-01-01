<script lang="ts">
  import { onDestroy, type Snippet } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import type { Wake } from '../wake';

  let { wake, guided = $bindable(), children }: { wake: Wake; guided: boolean; children: Snippet } = $props();
  function stop() {
    if (wake.testing) wake.disable();
  }
  onDestroy(stop);
</script>

<svelte:document
  onvisibilitychange={() => {
    if (document.hidden) stop();
  }}
/>
<details
  ontoggle={(event) => {
    if (!event.currentTarget.open) stop();
  }}
>
  <summary>Test name detection</summary>
  <p>
    Use a specific microphone. During a test, name detections only update counts. Atrium won’t record a
    follow-up request or send a message.
  </p>
  <p>
    Export guided results before switching tests, changing microphones or calibration, or leaving this tab.
    The app keeps no trial recordings.
  </p>
  <p>{wake.phrase} · {wake.device} · {wake.calibrated ? 'Calibrated' : 'Uncalibrated'}</p>
  <div>
    <label
      >Test
      <select bind:value={guided} disabled={wake.testing}>
        <option value={true}>Guided · 160 attempts</option>
        <option value={false}>Manual</option>
      </select>
    </label>
    {#if wake.testing}
      <ButtonAtom onclick={stop}>Stop detector test</ButtonAtom>
    {:else}
      <ButtonAtom
        disabled={!wake.available || wake.enabled || wake.busy || wake.calibrating}
        onclick={() => wake.toggle(true)}>Start detector test</ButtonAtom
      >
      {#if wake.enabled}<small>Disable regular wake first.</small>{/if}
    {/if}
  </div>
  {@render children()}
</details>

<style>
  summary {
    cursor: pointer;
  }
  details {
    padding: 14px;
    border: 1px solid var(--line);
    border-radius: 14px;
  }
  div {
    display: flex;
    align-items: end;
    gap: 12px;
    flex-wrap: wrap;
    margin-block: 12px;
  }
  label {
    display: grid;
    gap: 6px;
  }
  p,
  small {
    color: var(--muted);
    line-height: 1.55;
  }
</style>
