<script lang="ts">
  import type { Appearance } from './appearance.svelte';
  import { ButtonAtom } from '../ui/button';
  let { look, builtin }: { look: Appearance; builtin: boolean } = $props();
  const modes = [
    ['idle', 'Idle'],
    ['listening', 'Listening'],
    ['thinking', 'Thinking'],
    ['talking', 'Talking'],
    ['visualizer', 'Audio visualizer'],
  ] as const;
</script>

<h3>Lotus size</h3>
<label
  >Center <output>{look.values.center}%</output>
  <input type="range" min="40" max="100" step="1" bind:value={look.values.center} />
</label>
<label
  >Corner <output>{look.values.corner} px</output>
  <input type="range" min="48" max="96" step="1" bind:value={look.values.corner} />
</label>
{#if builtin}<div>
    <label>Petal <input type="color" bind:value={look.values.pearl} /></label>
    <label>Silver rim <input type="color" bind:value={look.values.silver} /></label>
  </div>{:else}<p>Edit colors and material under Profiles.</p>{/if}
<label><input type="checkbox" bind:checked={look.values.visualizer} /> Dark glass in idle</label>
<h3>Motion preview</h3>
<p>Sample activity only. The microphone and system audio stay off.</p>
<div>
  {#each modes as [key, title]}
    <ButtonAtom aria-pressed={look.preview === key} onclick={() => (look.preview = key)}>{title}</ButtonAtom>
  {/each}
</div>
<label><input type="checkbox" bind:checked={look.compact} /> Preview in corner</label>
{#if look.preview === 'visualizer'}<ButtonAtom onclick={() => look.hit()}>Bass hit</ButtonAtom>{/if}
<ButtonAtom onclick={() => look.reset()}>Reset appearance</ButtonAtom>
{#if !look.saved}<p role="alert">Preferences could not be saved to this device.</p>{/if}

<style>
  label {
    display: block;
    margin: 16px 0;
  }
  input {
    accent-color: var(--pearl);
    vertical-align: middle;
  }
  input[type='range'] {
    display: block;
    width: 100%;
    margin: 12px 0;
  }
  input[type='color'] {
    border: 0;
    background: none;
    width: 38px;
    cursor: pointer;
  }
  output {
    float: right;
    color: var(--muted);
  }
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
  }
</style>
