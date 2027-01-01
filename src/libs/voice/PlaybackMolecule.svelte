<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import { controls, normalizePlayback } from './playback';
  import type { Voice } from './voice.svelte';

  let { voice }: { voice: Voice } = $props();
  const preferences = $derived(voice.preferences);
</script>

<div>
  <input
    id="read-replies"
    type="checkbox"
    bind:checked={voice.autoRead}
    disabled={!voice.speech.selectedVoice}
  />
  <label for="read-replies">Read new replies aloud this session</label>
</div>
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
  div {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  div input {
    width: 15px;
    height: 15px;
    flex: none;
  }
  div label {
    display: block;
  }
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
