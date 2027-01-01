<script lang="ts">
  import PlaybackMolecule from './PlaybackMolecule.svelte';
  import { ButtonAtom } from '../ui/button';
  import type { Voice } from './voice.svelte';
  import type { Services } from '../native';
  import { WakeMolecule } from '../wake';
  import { GuidedTrialsMolecule, TrialModeMolecule, WakeTrialsMolecule } from '../trials';
  import { TrialMolecule, LiveLimitsMolecule } from '../live';
  import ResourcesMolecule from './ResourcesMolecule.svelte';
  let {
    voice,
    latest,
    limits,
    profile,
  }: { profile?: string; voice: Voice; latest: string; limits?: Services['limits'] } = $props();
  const mic = $derived(voice.mic);
  const silent = $derived(voice.preferences.silent);
  const speech = $derived(voice.speech);
  const testDisabled = $derived(
    voice.muted || voice.pending || voice.recording || voice.transcribing || !speech.selectedVoice,
  );
  let guided = $state(true);
  const testing = $derived(!!voice.wake?.testing && !voice.wake.busy);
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
                  : mic.monitoring
                    ? 'Local name wake'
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
        voice.preferences.selectInput(e.currentTarget.value);
      }}
    >
      <option value="">System default · manual recording</option>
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
  {#if voice.wake}
    <WakeMolecule wake={voice.wake} />
    <TrialModeMolecule wake={voice.wake} bind:guided>
      {#if guided}
        {#key voice.wake.scope}<GuidedTrialsMolecule
            active={testing}
            calibrated={voice.wake.calibrated}
            hits={voice.wake.hits}
            phrase={voice.wake.phrase}
          />{/key}
      {:else}
        <WakeTrialsMolecule configuration={voice.wake.scope} hits={voice.wake.hits} active={testing} />
      {/if}
    </TrialModeMolecule>
  {/if}
  <ButtonAtom aria-pressed={silent} onclick={() => voice.setSilent(!silent)}>
    {silent ? 'Enable speech' : 'No voice'}
  </ButtonAtom>
  {#if silent}
    <p>Speech off · Type or dictate.</p>
    {#if latest}<details><summary>Latest answer</summary>{latest}</details>{/if}
  {:else}
    <label
      >Local playback · System output
      <select
        value={speech.selected}
        onchange={(e) => {
          voice.stop();
          voice.preferences.selectVoice(e.currentTarget.value);
        }}
      >
        {#if !speech.selectedVoice}<option value={speech.selected} disabled
            >{speech.selected ? 'Selected voice unavailable' : 'No local voice available'}</option
          >{/if}
        {#each speech.voices as v (v.voiceURI)}
          <option value={v.voiceURI}>{v.name} · {v.lang}</option>
        {/each}
      </select>
    </label>
    <ButtonAtom
      disabled={!voice.speaking && (voice.muted || !latest.trim() || !speech.selectedVoice)}
      onclick={() => (voice.speaking ? voice.stop() : voice.read(latest))}
      >{voice.speaking ? 'Stop playback' : 'Read latest'}</ButtonAtom
    >

    {#if !voice.speaking}
      <ButtonAtom
        disabled={testDisabled}
        onclick={() => voice.read('You are hearing the selected local voice.')}>Test voice</ButtonAtom
      >
    {/if}
    <PlaybackMolecule {voice} />
  {/if}
  <p role="status">{status} {voice.message}</p>
  {#if !voice.preferences.saved}<p role="alert">Audio choices unsaved. Changes apply here only.</p>{/if}
  <ResourcesMolecule {voice} {status} />
  {#if limits}<LiveLimitsMolecule {...limits} />{/if}
  {#if profile && limits && !silent}<TrialMolecule
      broker={limits.rehearse}
      {profile}
      muted={voice.muted}
    />{/if}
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

  select {
    width: 100%;
    min-width: 0;
    text-overflow: ellipsis;
  }
  meter {
    min-width: 0;
    flex: 1;
  }
</style>
