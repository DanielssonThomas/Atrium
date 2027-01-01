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
  import FullPageMolecule from './FullPageMolecule.svelte';
  import DrawerMolecule from './DrawerMolecule.svelte';
  import { ButtonAtom } from '../ui/button';
  import AppearanceOrganism from './AppearanceOrganism.svelte';
  import ControlsOrganism from './ControlsOrganism.svelte';
  import SetupOrganism from './SetupOrganism.svelte';
  import HistoryOrganism from './HistoryOrganism.svelte';
  import StatisticsOrganism from './StatisticsOrganism.svelte';
  import { Appearance } from './appearance.svelte';
  import { commands, navigate, type Panel } from './panels';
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
  const latest = $derived(
    session.snapshot?.history
      .slice()
      .reverse()
      .find((line) => line.role === 'assistant')?.text ?? '',
  );
  let panel = $state<Panel>(null);
  const look = new Appearance(id);
  const preview = $derived(panel === 'Appearance');
  const compact = $derived(panel === 'History' || (preview && look.compact));
  const page = $derived(
    panel === 'Memory' || panel === 'Statistics' || panel === 'Connection' ? panel : null,
  );
  const drawer = $derived(!page && !!panel && panel !== 'History');
  const mode = $derived(
    desk.activity ??
      (preview ? look.preview : visualizer.active || look.values.visualizer ? 'visualizer' : 'idle'),
  );
  const bands = $derived(visualizer.active ? visualizer.bands : undefined);
  $effect(() => desk.updatePlayback(!page && !preview && visible && !reduced.current));
  function toggle(target: Panel) {
    if (preview) look.exit();
    panel = panel === target ? null : target;
  }
  function submit(text: string) {
    if (!session.canSend) return;
    toggle(null);
    panel = 'History';
    void session.send(text).then(voice.reader());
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
<main style:--corner={`${look.values.corner}px`}>
  <ControlsOrganism {assistant} {voice} {session} {panel} {toggle} />
  <div class={['stage', { drawer }]} hidden={!!page}>
    {#if !page}
      <button
        type="button"
        class={['emblem', { compact }]}
        disabled={preview || voice.muted || voice.transcribing}
        onclick={() => voice.toggle()}
        aria-label={voice.recording ? 'Finish dictation' : 'Dictate a message'}
        title="Dictate · Alt+V"
      >
        <EmblemOrganism
          state={mode}
          {compact}
          size={look.values.center}
          pearl={id === 'atrium' ? look.values.pearl : style.pearl}
          silver={id === 'atrium' ? look.values.silver : style.silver}
          finish={style.finish}
          {bands}
          level={voice.talking ? 0.65 : preview ? look.level : 0}
          bass={bands?.[0] ?? (preview ? look.bass : 0)}
        />
      </button>
      {#if panel === 'History'}
        <HistoryOrganism {session} assistant={profiles.current.name} />
      {:else if preview}
        <span class="caption"
          >Preview · {look.preview === 'visualizer' ? 'Audio visualizer' : look.preview}</span
        >
      {:else if session.snapshot?.uncertain || session.issue}
        <div class="caption">
          <ButtonAtom onclick={() => toggle('Connection')}>Review connection</ButtonAtom>
        </div>
      {/if}
    {/if}
    <div class="compose" hidden={preview}>
      <ComposerOrganism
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
      {#if voice.pending || voice.recording || voice.transcribing || voice.speaking || (voice.message && !session.draft)}
        <small role="status"
          >{voice.recording
            ? 'Recording · Alt+V to finish · Esc to discard'
            : voice.transcribing
              ? 'Transcribing locally…'
              : voice.pending
                ? 'Waiting for microphone…'
                : voice.speaking
                  ? 'Speaking · Esc to stop'
                  : voice.message}</small
        >
      {:else if session.draft && !session.canSend && !session.operation}
        <ButtonAtom class="hint" onclick={() => toggle('Connection')}>Review setup to send</ButtonAtom>
      {:else if session.snapshot}
        <small>{session.snapshot.model}</small>
      {/if}
    </div>
  </div>
  {#if drawer}
    <DrawerMolecule title={panel ?? 'Settings'} close={() => toggle(null)}>
      {#if preview}
        <AppearanceOrganism {look} builtin={id === 'atrium'} />
        <VisualizerMolecule {visualizer} />
      {:else if panel === 'Profiles'}
        <ProfilesOrganism {profiles} />
      {:else if panel === 'Context'}
        <ContextOrganism
          profile={profiles.current.name}
          session={session.snapshot?.session ?? ''}
          busy={!session.canSend}
          tokens={session.snapshot?.context.tokens ?? null}
          limit={session.snapshot?.context.limit ?? null}
          source={session.snapshot?.context.source ?? null}
          hasDraft={!!session.draft}
          restart={(id) => session.restart(id)}
        />
      {:else if panel === 'Voice'}
        <VoiceOrganism {voice} {latest} limits={services.limits} />
      {/if}
    </DrawerMolecule>
  {:else if page}
    {#key page}
      <FullPageMolecule title={page} close={() => toggle(null)}>
        {#if page === 'Memory'}
          <MemoryOrganism
            profile={profiles.current.name}
            history={session.snapshot?.history}
            read={() => services.readMemory(id)}
            forget={() => services.forgetCounts(id)}
          />
        {:else if page === 'Connection'}
          <SetupOrganism {session} importer={desk.importer} server={services.server} />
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
  .stage {
    position: absolute;
    inset: 0;
    container-type: size;
    transition: right 0.35s ease;
  }
  .drawer {
    right: var(--side);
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
    width: min(90cqw, 76cqh, 700px);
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
  .compose,
  .caption {
    position: absolute;
    bottom: 40px;
    left: 50%;
    transform: translateX(-50%);
    width: min(520px, 88%);
    text-align: center;
  }
  .caption {
    bottom: 112px;
    color: var(--muted);
    font-size: 13px;
  }
  small,
  .compose :global(.hint) {
    position: absolute;
    top: calc(100% + 6px);
    left: 50%;
    transform: translateX(-50%);
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
  }
  .compose :global(.hint) {
    height: 26px;
    background: none;
    border: 0;
    text-decoration: underline;
    cursor: pointer;
  }
  @media (prefers-reduced-motion: reduce) {
    .stage,
    .emblem {
      transition: none;
    }
  }
</style>
