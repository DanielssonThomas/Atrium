<script lang="ts">
  import type { Appearance } from './appearance.svelte';
  import { ButtonAtom } from '../ui/button';
  import { LibraryMolecule, type Finish } from '../emblem';
  let { look, builtin, finish = 'satin' }: { look: Appearance; builtin: boolean; finish?: Finish } = $props();
  const modes = [
    ['idle', 'Idle'],
    ['listening', 'Listening'],
    ['thinking', 'Thinking'],
    ['talking', 'Talking'],
    ['visualizer', 'Audio visualizer'],
  ] as const;
</script>

<h3>Emblem size</h3>
<label><input type="checkbox" bind:checked={look.values.automatic} /> Automatic fit</label>
<label
  >Center <output>{look.values.center}%</output>
  <input
    type="range"
    min="40"
    max="100"
    step="1"
    disabled={look.values.automatic}
    bind:value={look.values.center}
  />
</label>
<label
  >Corner <output>{look.values.corner} px</output>
  <input
    type="range"
    min="48"
    max="96"
    step="1"
    disabled={look.values.automatic}
    bind:value={look.values.corner}
  />
</label>
<p data-effective>Fitted canvas · {look.center}% of {look.frame} px · corner {look.corner} px</p>
<ButtonAtom onclick={() => look.resetSize()}>Reset size</ButtonAtom>
{#if look.error}<p role="alert">{look.error}</p>{/if}
{#if (look.library.draft ?? look.library.active)?.material === 'fixed'}<p>
    Fixed artwork keeps its original colors and finish.
  </p>{:else if builtin}<div>
    <label
      >Petal <input
        type="color"
        value={look.values.pearl}
        oninput={(e) => look.color('pearl', e.currentTarget)}
      /></label
    >
    <label
      >Silver rim <input
        type="color"
        value={look.values.silver}
        oninput={(e) => look.color('silver', e.currentTarget)}
      /></label
    >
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

<LibraryMolecule library={look.library} {finish} preview={(state) => (look.preview = state)} />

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
