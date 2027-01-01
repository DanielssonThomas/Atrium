<script lang="ts">
  import { ComposerOrganism } from '../composer';
  import { EmblemOrganism } from '../emblem';
  import type { Conversation } from '../runtime';
  import { ButtonAtom } from '../ui/button';
  import AppearanceOrganism from './AppearanceOrganism.svelte';
  import ControlsOrganism from './ControlsOrganism.svelte';
  import SetupOrganism from './SetupOrganism.svelte';
  import HistoryOrganism from './HistoryOrganism.svelte';
  import StatisticsOrganism from './StatisticsOrganism.svelte';
  import { Appearance } from './appearance.svelte';
  import type { Panel } from './panels';

  let { session }: { session: Conversation } = $props();
  let panel = $state<Panel>(null);
  const look = new Appearance();
  const preview = $derived(panel === 'Appearance');
  const compact = $derived(panel === 'History' || (preview && look.compact));
  const drawer = $derived(!!panel && panel !== 'History');
  const mode = $derived(
    preview ? look.preview : session.active ? 'thinking' : look.values.visualizer ? 'visualizer' : 'idle',
  );
  function toggle(target: Panel) {
    if (preview) look.exit();
    panel = panel === target ? null : target;
  }
  function submit(text: string) {
    if (!session.canSend) return;
    toggle(null);
    panel = 'History';
    void session.send(text);
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape') toggle(null);
  }}
/>
<main style:--corner={`${look.values.corner}px`}>
  <ControlsOrganism {session} {panel} {toggle} />
  <div class={['stage', { drawer }]}>
    <div class={['emblem', { compact }]}>
      <EmblemOrganism
        state={mode}
        {compact}
        size={look.values.center}
        pearl={look.values.pearl}
        silver={look.values.silver}
        level={look.level}
        bass={look.bass}
      />
    </div>
    {#if panel === 'History'}
      <HistoryOrganism {session} />
    {:else if preview}
      <span class="caption"
        >Preview · {look.preview === 'visualizer' ? 'Audio visualizer' : look.preview}</span
      >
    {:else if session.snapshot?.uncertain || session.issue}
      <div class="caption">
        <ButtonAtom onclick={() => toggle('Connection')}>Review connection</ButtonAtom>
      </div>
    {/if}
    {#if !preview}
      <div class="compose">
        <ComposerOrganism bind:draft={session.draft} disabled={!session.canSend} onSubmit={submit} />
        {#if session.draft && !session.canSend && !session.operation}
          <ButtonAtom class="hint" onclick={() => toggle('Connection')}>Review setup to send</ButtonAtom>
        {:else if session.snapshot}
          <small>{session.snapshot.model}</small>
        {/if}
      </div>
    {/if}
  </div>
  {#if drawer}
    <aside aria-label={panel ?? 'Settings'}>
      <header>
        <h2>{panel}</h2>
        <ButtonAtom aria-label="Close panel" onclick={() => toggle(null)}>×</ButtonAtom>
      </header>
      {#if preview}
        <AppearanceOrganism {look} />
      {:else if panel === 'Connection'}
        <SetupOrganism {session} />
      {:else}
        <StatisticsOrganism {session} />
      {/if}
    </aside>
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
  aside {
    position: absolute;
    inset: 78px 16px 16px auto;
    width: calc(var(--side) - 16px);
    background: #232429ed;
    border: 1px solid #ffffff19;
    border-radius: 24px;
    padding: 22px;
    overflow: auto;
    scrollbar-width: thin;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 500;
    letter-spacing: -0.03em;
  }
  aside :global(h3) {
    font-size: 15px;
    margin-top: 24px;
    font-weight: 600;
  }
  aside :global(p) {
    line-height: 1.55;
    color: var(--muted);
    font-size: 14px;
  }
  aside :global(button) {
    border-radius: 18px;
    font-size: 13px;
    cursor: pointer;
  }
  header :global(button) {
    font-size: 20px;
    width: 36px;
  }
  @media (prefers-reduced-motion: reduce) {
    .stage,
    .emblem {
      transition: none;
    }
  }
</style>
