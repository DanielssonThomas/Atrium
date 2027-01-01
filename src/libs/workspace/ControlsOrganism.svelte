<script lang="ts">
  import { activityLabel } from './activity';
  import { providerLabels } from './providers';
  import type { Snippet } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import type { Conversation } from '../runtime';
  import type { Panel } from './panels';
  import type { Voice } from '../voice';
  let {
    corner,
    session,
    panel,
    toggle,
    assistant,
    voice,
  }: {
    corner?: Snippet;
    session: Conversation;
    panel: Panel;
    toggle: (target: Panel) => void;
    assistant: string;
    voice: Voice;
  } = $props();
  const tabs = [
    ['Activity', 'M2 12h5l3-9 4 18 3-9h5'],
    ['Memory', 'M3 6c0-5 18-5 18 0s-18 5-18 0v12c0 5 18 5 18 0V6M3 12c0 5 18 5 18 0'],
    ['History', 'M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5m4-1v6l3 2'],
    ['Statistics', 'M4 20V11M10 20V5M16 20V9M22 20V2'],
    [
      'Settings',
      'M10 2h4l.5 2.5 2.5 1.4 2.4-.8 2 3.5-2 1.7v3.4l2 1.7-2 3.5-2.4-.8-2.5 1.4L14 22h-4l-.5-2.5L7 18.1l-2.4.8-2-3.5 2-1.7v-3.4l-2-1.7 2-3.5 2.4.8 2.5-1.4ZM8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0',
    ],
  ] as const;
</script>

<nav aria-label="Workspace">
  <ButtonAtom
    class="status"
    onclick={() => toggle('Connection')}
    aria-pressed={panel === 'Connection'}
    title="Connection settings"
  >
    <i class={{ ok: session.phase === 'ready' && session.modelAvailable }}></i>
    <span role="status">{activityLabel(session, voice)}</span>
    {#if session.setup?.selected}
      <span class="route" title={session.setup.selected}>
        {providerLabels[session.setup.provider]}
        <span class="model"> · {session.setup.selected}</span>
      </span>
    {/if}
  </ButtonAtom>
  {#if corner}
    <div data-corner-lotus>{@render corner()}</div>
  {/if}
  {#if session.stoppable}
    <ButtonAtom disabled={session.stopping} onclick={() => session.stop()}>Stop</ButtonAtom>
  {/if}
  {#if voice.muted || voice.mic.monitoring || voice.recording || voice.pending || voice.speaking || voice.transcribing}
    <ButtonAtom aria-pressed={voice.muted} onclick={() => voice.setMuted(!voice.muted)}>
      {voice.muted ? 'Unmute' : voice.mic.monitoring ? 'Mic on · Mute' : 'Mute'}
    </ButtonAtom>
  {/if}
  <span class="assistant" title={assistant}>{assistant}</span>
  {#each tabs as [name, path]}
    <ButtonAtom
      class="tool"
      aria-label={name}
      title={name}
      aria-pressed={panel === name}
      onclick={() => toggle(name)}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24"><path d={path} /></svg>
    </ButtonAtom>
  {/each}
</nav>

<style>
  nav {
    position: absolute;
    inset: 20px 24px auto;
    height: 38px;
    display: flex;
    align-items: center;
    gap: 6px;
    z-index: 2;
  }
  [data-corner-lotus] {
    anchor-name: --lotus;
    flex: none;
    width: var(--corner);
    height: var(--corner);
    transform: translateY(max(0px, calc(var(--corner) / 2 - 35px)));
  }
  nav > :global(button) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    border-radius: 20px;
    color: var(--muted);
    background: #ffffff04;
    border-color: #ffffff12;
    cursor: pointer;
    font-size: 13px;
  }
  nav :global(.status) {
    flex: none;
    height: 38px;
    padding-inline: 14px;
  }
  .route {
    color: inherit;
    max-width: min(21vw, 320px);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  @media (max-width: 1200px) {
    .model {
      display: none;
    }
  }
  .assistant {
    margin-left: auto;
    margin-right: 8px;
    color: var(--muted);
    font-size: 13px;
    min-width: 0;
    max-width: clamp(72px, 12vw, 190px);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  nav :global(.tool) {
    width: 38px;
    height: 38px;
    padding: 0;
  }
  nav > :global(button[aria-pressed='true']) {
    color: var(--canvas);
    background: var(--pearl);
  }
  svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.55;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  i {
    background: currentColor;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }
  i.ok {
    background: #a7e5cd;
  }
  @media (max-width: 1000px) {
    nav {
      gap: 4px;
    }
    nav > :global(button) {
      padding-inline: 5px;
      white-space: nowrap;
      gap: 4px;
    }
    nav :global(.status) {
      padding-inline: 6px;
      flex-direction: column;
      line-height: 1.15;
      gap: 1px;
      font-size: 12px;
      max-width: 228px;
      white-space: normal;
    }
    nav :global(.status i),
    nav .route {
      display: none;
    }
    nav :global(.tool) {
      width: 34px;
      flex: none;
    }
    .assistant {
      max-width: 72px;
    }
  }
</style>
