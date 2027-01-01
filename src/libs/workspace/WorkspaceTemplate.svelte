<script lang="ts">
  import { ComposerOrganism } from '../composer';
  import { EmblemOrganism } from '../emblem';
  import { untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  const reduced = new MediaQuery('(prefers-reduced-motion: reduce)');
  let visible = $state(!document.hidden);
  import { VoiceOrganism, type AudioGate } from '../voice';
  import { VisualizerMolecule } from '../visualizer';
  import { ProfilesOrganism, type Profiles } from '../profiles';
  import { MemoryOrganism } from '../memory';
  import type { Services } from '../native';
  import { workspace } from './workspace.svelte';
  import SurfacesOrganism from './surfaces/SurfacesOrganism.svelte';
  import FullPageMolecule from './FullPageMolecule.svelte';
  import DrawerMolecule from './DrawerMolecule.svelte';
  import AppearanceOrganism from './AppearanceOrganism.svelte';
  import ControlsOrganism from './ControlsOrganism.svelte';
  import SetupOrganism from './SetupOrganism.svelte';
  import HistoryOrganism from './HistoryOrganism.svelte';
  import ActivityOrganism from './activity/ActivityOrganism.svelte';
  import ConnectorsOrganism from './connectors/ConnectorsOrganism.svelte';
  import StatisticsOrganism from './StatisticsOrganism.svelte';
  import { Appearance } from './appearance.svelte';
  import WorkspaceCanvasMolecule from './WorkspaceCanvasMolecule.svelte';
  import SettingsDataMolecule from './SettingsDataMolecule.svelte';
  import SettingsTabsMolecule from './SettingsTabsMolecule.svelte';
  import SettingsPreviewMolecule from './SettingsPreviewMolecule.svelte';
  import type { Section } from './settings';
  import { commands, fullPage, navigate, type Panel } from './panels';
  import { ContextOrganism } from '../context';

  let {
    profiles,
    drafts,
    services,
    gate,
  }: { profiles: Profiles; drafts: Map<string, string>; services: Services; gate: AudioGate } = $props();
  const desk = untrack(() => workspace(profiles, drafts, services, gate));
  const { id, session, voice, visualizer } = desk;
  const style = $derived(profiles.mode ?? profiles.current);
  const assistant = $derived(profiles.current.name + (profiles.mode ? ' · ' + profiles.mode.name : ''));
  let panel = $state<Panel>(null);
  let tab = $state<Section>('Connection');
  function selectTab(section: Section) {
    if (tab === 'Appearance' && section !== tab) look.exit();
    tab = section;
  }
  const look = new Appearance(id);
  const preview = $derived(panel === 'Appearance');
  const compact = $derived(panel === 'History' || (preview && look.compact));
  const page = $derived(fullPage(panel));
  const drawer = $derived(!page && !!panel && panel !== 'History');
  const mode = $derived(
    desk.activity ??
      (preview ? look.preview : visualizer.active || look.values.visualizer ? 'visualizer' : 'idle'),
  );
  const bands = $derived(visualizer.active ? visualizer.bands : undefined);
  $effect(() => desk.updatePlayback(!page && !preview && visible && !reduced.current));
  function toggle(target: Panel) {
    if (preview || panel === 'Settings') look.exit();
    if (target === 'Settings') tab = 'Connection';
    panel = panel === target ? null : target;
  }
  function submit(text: string, png?: string) {
    if (!session.canSend) return;
    toggle(null);
    panel = 'History';
    void session.send(text, png).then(voice.reader());
  }
</script>

<svelte:document
  onvisibilitychange={() => {
    visible = !document.hidden;
    if (visible) session.wake();
    else if (voice.recording || voice.pending) voice.stop();
  }}
/>
<svelte:window
  ononline={() => session.wake()}
  onfocus={() => session.wake()}
  onkeydown={(e) => {
    if (e.defaultPrevented) return;
    if (e.key === 'Escape') {
      if (voice.recording || voice.pending || voice.speaking || voice.transcribing) voice.stop();
      else toggle(null);
    }
    if (!e.repeat && e.altKey && e.code === 'KeyV' && !preview && !page) {
      e.preventDefault();
      voice.toggle();
    }
  }}
/>
{#snippet lotus(compact: boolean, sample = false)}
  <EmblemOrganism
    state={sample ? look.preview : mode}
    {compact}
    size={look.center}
    pearl={id === 'atrium' ? look.values.pearl : style.pearl}
    silver={id === 'atrium' ? look.values.silver : style.silver}
    finish={style.finish}
    bands={sample ? undefined : bands}
    level={sample ? look.level : voice.talking ? 0.65 : 0}
    bass={sample ? look.bass : (bands?.[0] ?? 0)}
  />
{/snippet}

{#snippet appearance()}
  <AppearanceOrganism {look} builtin={id === 'atrium'} />
  <VisualizerMolecule {visualizer} />
{/snippet}

{#snippet preferences(section: Section | Panel)}
  {#if section === 'Connection'}
    <SetupOrganism {session} importer={desk.importer} server={services.server} />
  {:else if section === 'Connectors' && tab === section}
    <ConnectorsOrganism profile={id} name={profiles.current.name} request={services.connector} />
  {:else if section === 'Appearance'}
    {#if page === 'Settings'}
      <SettingsPreviewMolecule {look}>
        {#snippet sample()}
          {#if tab === 'Appearance'}{@render lotus(look.compact, true)}{/if}
        {/snippet}
        {@render appearance()}
      </SettingsPreviewMolecule>
    {:else}
      {@render appearance()}
    {/if}
  {:else if section === 'Profiles'}
    <ProfilesOrganism
      {profiles}
      migrate={services.migrate}
      model={session.snapshot?.model}
      appearance={() => (page ? selectTab('Appearance') : toggle('Appearance'))}
    />
  {:else if section === 'Context'}
    <ContextOrganism
      observed={session.snapshot?.context?.observed ?? null}
      lastInput={session.snapshot?.context?.last_input ?? null}
      lastOutput={session.snapshot?.context?.last_output ?? null}
      profile={profiles.current.name}
      session={session.snapshot?.session ?? ''}
      busy={!session.canSend}
      tokens={session.snapshot?.context.tokens ?? null}
      limit={session.snapshot?.context.limit ?? null}
      source={session.snapshot?.context.source ?? null}
      hasDraft={!!session.draft}
      handoff={session.snapshot?.context?.handoff}
      renew={(expected, note) => session.restart(expected, undefined, undefined, note)}
      compression={(expected, percent, previous) => services.compression(id, expected, percent, previous)}
      refresh={() => session.connect()}
      restart={(id) => session.restart(id)}
    />
  {:else if section === 'Data'}
    <SettingsDataMolecule {toggle} />
  {:else if section === 'Voice'}
    <VoiceOrganism {voice} latest={desk.latest} limits={services.limits} />
  {/if}
{/snippet}

<main style:--corner={`${look.corner}px`} style:--frame={`${look.frame}px`}>
  {#snippet dictate(inHeader: boolean)}
    <button
      type="button"
      class={['emblem', { compact, inHeader }]}
      disabled={preview || voice.muted || voice.transcribing}
      onclick={() => voice.toggle()}
      aria-label={voice.recording ? 'Finish dictation' : 'Dictate a message'}
      title="Dictate · Alt+V"
    >
    </button>
  {/snippet}
  {#snippet corner()}
    {#if page}{@render lotus(true)}{:else}{@render dictate(true)}{/if}
  {/snippet}
  <ControlsOrganism
    corner={page || panel === 'History' ? corner : undefined}
    {assistant}
    {voice}
    {session}
    {panel}
    {toggle}
  />
  <WorkspaceCanvasMolecule {voice} {session} {drawer} page={!!page} {panel} {look} {toggle}>
    <div class={['emblem', 'art', { compact, anchored: panel === 'History' }]}>
      {@render lotus(compact, preview && !desk.activity)}
    </div>
    {#if panel === 'History'}
      <HistoryOrganism {session} assistant={profiles.current.name} />
    {:else}
      {@render dictate(false)}
    {/if}
    {#snippet compose()}
      <ComposerOrganism
        skillScope={session.canSend ? session.snapshot?.session : undefined}
        readSkills={(expected) => services.readSkills(id, expected)}
        {commands}
        accepted={session.accepted}
        onCommand={(name, args) =>
          navigate(name, args, (target) => {
            if (panel !== target) toggle(target);
          })}
        assistant={profiles.current.name}
        bind:draft={session.draft}
        disabled={!session.canSend}
        onSubmit={submit}
      />
    {/snippet}
  </WorkspaceCanvasMolecule>
  <SurfacesOrganism profile={id} client={services.workspace} hidden={!!panel} context={desk.surfaceScope} />
  {#if drawer}
    <DrawerMolecule title={panel ?? 'Settings'} close={() => toggle(null)}>
      {@render preferences(panel)}
    </DrawerMolecule>
  {:else if page}
    {#key page}
      <FullPageMolecule title={page} close={() => toggle(null)}>
        {#if page === 'Memory'}
          <MemoryOrganism
            sessionKey={JSON.stringify([id, session.snapshot?.session])}
            back={() => toggle(null)}
            provider={session.setup?.provider}
            profile={profiles.current.name}
            history={session.snapshot?.history}
            waiting={session.phase === 'checking' || session.phase === 'connecting' || !!session.operation}
            read={() => services.readMemory(id)}
            saveSharing={(enabled) =>
              services.setPreferenceSharing(id, session.snapshot?.session ?? '', enabled)}
            forget={() => services.forgetCounts(id)}
          />
        {:else if page === 'Activity'}
          <ActivityOrganism profile={id} name={profiles.current.name} request={services.kanban} />
        {:else if page === 'Settings'}
          <SettingsTabsMolecule bind:active={() => tab, selectTab}>
            {#snippet children(section)}{@render preferences(section)}{/snippet}
          </SettingsTabsMolecule>
        {:else if page === 'Connection'}
          {@render preferences(page)}
        {:else}
          <StatisticsOrganism {session} profile={profiles.current.name} />
        {/if}
      </FullPageMolecule>
    {/key}
  {/if}
</main>

<style>
  main {
    --side: min(350px, 41vw);
    height: 100dvh;
    overflow: hidden;
    background: radial-gradient(ellipse at 50% 45%, #282a30 0%, #17181d 56%, #0e0f12 100%);
  }
  .emblem {
    display: block;
    height: auto;
    opacity: 1;
    padding: 0;
    border: none;
    background: none;
    border-radius: 50%;
    cursor: pointer;
    position: absolute;
    top: 46%;
    left: 50%;
    width: min(90cqw, var(--frame));
    aspect-ratio: 1;
    transform: translate(-50%, -50%);
    transition:
      width 0.6s ease,
      top 0.6s ease,
      left 0.6s ease;
  }
  .emblem:disabled {
    cursor: default;
  }
  .compact {
    top: calc(68px + var(--corner) / 2);
    left: calc(24px + var(--corner) / 2);
    width: var(--corner);
  }
  .emblem.inHeader {
    position: static;
    transform: none;
    width: 100%;
    height: 100%;
  }
  .art {
    pointer-events: none;
  }
  .anchored {
    position: fixed;
    position-anchor: --lotus;
    top: anchor(center, 39px);
    left: anchor(center, 50%);
  }
  @media (prefers-reduced-motion: reduce) {
    .emblem {
      transition: none;
    }
  }
</style>
