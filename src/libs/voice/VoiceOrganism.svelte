<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import type { Voice } from './voice.svelte';
  import { defaultSeconds, modes } from './resources.svelte';
  let { voice, latest }: { voice: Voice; latest: string } = $props();
  const mic = $derived(voice.mic);
  const speech = $derived(voice.speech);
  const resources = $derived(voice.resources);
  let invalid = $state(false);
  let timeoutField = $state<HTMLInputElement>();
  const status = $derived(
    voice.muted
      ? 'Muted'
      : voice.pending
        ? 'Opening microphone…'
        : voice.listening
          ? 'Listening'
          : voice.recording
            ? 'Starting…'
            : voice.transcribing
              ? 'Transcribing…'
              : voice.talking
                ? 'Talking'
                : voice.speaking
                  ? 'Queued'
                  : 'Idle',
  );
</script>

<section aria-label="Local voice">
  <header>
    <h3>Local voice</h3>
    <ButtonAtom aria-pressed={voice.muted} onclick={() => voice.setMuted(!voice.muted)}
      >{voice.muted ? 'Unmute' : 'Mute'}</ButtonAtom
    >
  </header>
  <label
    >Microphone
    <select
      value={mic.selected}
      onchange={(e) => {
        voice.stop();
        mic.selected = e.currentTarget.value;
      }}
    >
      <option value="">System default</option>
      {#if mic.selected && !mic.devices.some((d) => d.deviceId === mic.selected)}<option
          value={mic.selected}
          disabled>Disconnected</option
        >{/if}
      {#each mic.devices as device, i (device.deviceId)}
        <option value={device.deviceId}>{device.label || `Microphone ${i + 1}`}</option>
      {/each}
    </select>
  </label>
  <div>
    <ButtonAtom class="primary" disabled={voice.muted || voice.transcribing} onclick={() => voice.toggle()}
      >{voice.pending ? 'Cancel' : voice.recording ? 'Finish' : 'Record'}</ButtonAtom
    >
    {#if voice.transcribing || voice.recording}<ButtonAtom onclick={() => voice.stop()}>Discard</ButtonAtom
      >{/if}
    <meter aria-label="Input level" value={voice.level}></meter>
  </div>
  <small>Up to 30 seconds · English · Edit in the composer</small>
  <label
    >Local playback · System output
    <select
      value={speech.selected}
      onchange={(e) => {
        voice.stop();
        speech.selected = e.currentTarget.value;
      }}
    >
      {#if !speech.voices.some((v) => v.voiceURI === speech.selected)}<option value={speech.selected} disabled
          >No local voice available</option
        >{/if}
      {#each speech.voices as v (v.voiceURI)}
        <option value={v.voiceURI}>{v.name} · {v.lang}</option>
      {/each}
    </select>
  </label>
  <ButtonAtom
    disabled={!voice.speaking && (voice.muted || !latest.trim() || !speech.voices.length)}
    onclick={() => (voice.speaking ? voice.stop() : voice.read(latest))}
    >{voice.speaking ? 'Stop playback' : 'Read latest'}</ButtonAtom
  >
  <p role="status">{status} {voice.message}</p>
  <div>
    <input id="read-replies" type="checkbox" bind:checked={voice.autoRead} disabled={!speech.voices.length} />
    <label for="read-replies">Read new replies aloud this session</label>
  </div>
  <h3>Resource use</h3>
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
  {:else if resources.mode === 'Responsive'}<small
      >Keep recognition ready between turns. Memory use unavailable.</small
    >
  {:else}<small>Release recognition after each turn.</small>{/if}
  <p>
    Recognition · {voice.transcribing && resources.state === 'Ready' ? 'In use' : resources.state}<br
    />Playback · {speech.queued ? status : speech.voices.length ? 'Ready (system)' : 'Unavailable'}
  </p>
  {#if ['Release failed', 'Unavailable'].includes(resources.state)}<ButtonAtom
      onclick={() => resources.retry()}>Retry</ButtonAtom
    >{/if}
  {#if !resources.saved}<p role="alert">Resource preferences could not be saved.</p>{/if}
</section>

<style>
  section {
    display: grid;
    gap: var(--space);
    grid-template-columns: minmax(0, 1fr);
  }
  h3,
  p {
    margin: 0;
  }
  h3 {
    font-size: 1rem;
  }
  header,
  div {
    display: flex;
    align-items: center;
    gap: calc(var(--space) * 0.5);
    flex-wrap: wrap;
  }
  header {
    justify-content: space-between;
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
  select {
    width: 100%;
    min-width: 0;
    text-overflow: ellipsis;
  }
  input,
  meter {
    min-width: 0;
    flex: 1;
  }
  input {
    height: 36px;
    padding: 0 var(--space);
    border-radius: var(--radius);
    background: var(--canvas);
    border: 1px solid var(--line);
    color: inherit;
  }
</style>
