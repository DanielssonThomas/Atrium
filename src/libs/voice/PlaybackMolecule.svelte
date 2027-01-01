<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import { controls, normalizePlayback } from './playback';
  import type { audioPreferences } from './preferences.svelte';

  let { preferences }: { preferences: ReturnType<typeof audioPreferences> } = $props();
</script>

<fieldset>
  <legend>Next playback</legend>
  {#each controls as { key, label, min, max } (key)}
    <label>
      {label}
      <input
        type="range"
        {min}
        {max}
        step="0.05"
        value={preferences.playback[key]}
        oninput={(event) =>
          preferences.setPlayback({ ...preferences.playback, [key]: event.currentTarget.valueAsNumber })}
      />
      <span
        >{key === 'volume'
          ? `${Math.round(preferences.playback[key] * 100)}%`
          : `${preferences.playback[key].toFixed(2)}x`}</span
      >
    </label>
  {/each}
  <ButtonAtom onclick={() => preferences.setPlayback(normalizePlayback())}>Reset playback</ButtonAtom>
</fieldset>

<style>
  fieldset {
    min-width: 0;
    margin: 0;
    border: 0;
    padding: 0;
  }
  label {
    display: grid;
    grid-template-columns: 4em minmax(0, 1fr) 4em;
    align-items: center;
    gap: 6px;
    margin-block: 8px;
  }
  input {
    width: 100%;
    min-width: 0;
  }
  span {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
</style>
