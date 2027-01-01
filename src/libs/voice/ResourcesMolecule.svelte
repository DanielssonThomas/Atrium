<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import { defaultSeconds, modes } from './resources.svelte';
  import type { Voice } from './voice.svelte';
  let { voice, status }: { voice: Voice; status: string } = $props();
  const speech = $derived(voice.speech);
  const resources = $derived(voice.resources);
  let invalid = $state(false);
  let timeoutField = $state<HTMLInputElement>();
</script>

<h3>Resource use</h3>
<label>
  Local dictation model
  <select
    value={resources.recognizer}
    disabled={!resources.canChange}
    onchange={(event) => resources.changeRecognizer(event.currentTarget.value === 'Base' ? 'Base' : 'Tiny')}
  >
    <option value="Tiny">Whisper Tiny · English</option>
    <option value="Base">Whisper Base · English</option>
  </select>
</label>
<small>CPU only · Independent of wake detection and Hermes</small>
<div>
  {#each modes as mode}
    <ButtonAtom
      aria-pressed={resources.mode === mode}
      onclick={() => {
        invalid = false;
        resources.select(mode);
      }}>{mode}</ButtonAtom
    >
  {/each}
</div>
{#if resources.mode === 'Balanced'}
  <label
    >Idle timeout (seconds)
    <div>
      <input
        bind:this={timeoutField}
        type="number"
        min="1"
        max="2147483"
        value={resources.seconds}
        aria-invalid={invalid}
        onchange={(e) => (invalid = !resources.timeout(e.currentTarget.valueAsNumber))}
      />
      <ButtonAtom
        onclick={() => {
          resources.timeout(defaultSeconds);
          if (timeoutField) timeoutField.value = String(defaultSeconds);
          invalid = false;
        }}>Reset</ButtonAtom
      >
    </div></label
  >
  {#if invalid}<small role="alert"
      >Enter a positive whole number. Still using {resources.seconds} seconds.</small
    >{/if}
{:else if resources.mode === 'Responsive'}<small>Keep recognition ready between turns.</small>
{:else}<small>Release recognition after each turn.</small>{/if}
<p>
  Recognition · {voice.transcribing && resources.state === 'Ready' ? 'In use' : resources.state}
  {#if resources.lastRelease}
    · Last release {resources.lastRelease.toLowerCase()}{/if}
  {#if resources.loadBytes !== null}
    <br />Desktop private memory change on load · {resources.loadBytes > 0 ? '+' : ''}{(
      resources.loadBytes / 1048576
    ).toFixed(1)} MiB
  {:else if resources.state === 'Ready'}
    <br />Load measurement unavailable.
  {/if}
  <br />Playback · {voice.preferences.silent
    ? 'Off'
    : speech.queued
      ? status
      : speech.selectedVoice
        ? 'Ready (system)'
        : 'Unavailable'}
  {#if speech.lastPlayback}
    · Last playback {speech.lastPlayback.toLowerCase()}{/if}
  <br />Windows manages playback resources. Memory release is unknown.
</p>
{#if ['Release failed', 'Unavailable'].includes(resources.state)}<ButtonAtom onclick={() => resources.retry()}
    >Retry</ButtonAtom
  >{/if}
{#if !resources.saved}<p role="alert">Resource preferences could not be saved.</p>{/if}

<style>
  h3,
  p {
    margin: 0;
  }
  h3 {
    font-size: 1rem;
  }
  div {
    display: flex;
    align-items: center;
    gap: calc(var(--space) * 0.5);
    flex-wrap: wrap;
  }
  label {
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  small,
  p {
    color: var(--muted);
    line-height: 1.45;
  }
  [role='alert'] {
    color: var(--warning);
  }
  input {
    min-width: 0;
    flex: 1;
    height: 36px;
    padding: 0 var(--space);
    border-radius: var(--radius);
    background: var(--canvas);
    border: 1px solid var(--line);
    color: inherit;
  }
</style>
