<script lang="ts">
  import type { Snippet } from 'svelte';
  import { ButtonAtom } from '../ui/button';
  import { ContextMeterAtom } from '../context';
  import type { Conversation } from '../runtime';
  import type { Panel } from './panels';
  import type { Appearance } from './appearance.svelte';
  import type { Voice } from '../voice';
  let {
    voice,
    panel,
    session,
    look,
    toggle,
    drawer,
    page,
    children,
    compose,
  }: {
    voice: Voice;
    panel: Panel;
    session: Conversation;
    look: Appearance;
    toggle: (panel: Panel) => void;
    drawer: boolean;
    page: boolean;
    children: Snippet;
    compose: Snippet;
  } = $props();
</script>

<div class={['stage', { drawer }]} hidden={page}>
  {#if !page}
    {@render children()}
    {#if panel === 'Appearance'}
      <span class="caption"
        >Preview · {look.preview === 'visualizer' ? 'Audio visualizer' : look.preview}</span
      >
    {:else if panel !== 'History' && (session.snapshot?.uncertain || session.issue)}
      <div class="caption">
        <ButtonAtom onclick={() => toggle('Connection')}>Review connection</ButtonAtom>
      </div>
    {/if}
  {/if}
  <div class="compose" hidden={panel === 'Appearance'}>
    {@render compose()}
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
      <small class="route"
        ><span>{session.snapshot.model}</span>
        <ContextMeterAtom
          tokens={session.snapshot.context?.tokens ?? null}
          limit={session.snapshot.context?.limit ?? null}
          open={() => toggle('Context')}
        />
      </small>
    {/if}
  </div>
</div>

<style>
  .stage {
    position: absolute;
    inset: 0;
    container-type: size;
    transition: right 0.35s ease;
  }
  .drawer {
    right: var(--side);
  }
  .compose {
    position: absolute;
    bottom: 40px;
    left: 50%;
    transform: translateX(-50%);
    width: min(520px, 88%);
    text-align: center;
  }
  .caption {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    width: min(520px, 88%);
    text-align: center;
    bottom: 112px;
    color: var(--muted);
    font-size: 13px;
  }
  .route {
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
  }
  .route span {
    overflow: hidden;
    text-overflow: ellipsis;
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
    .stage {
      transition: none;
    }
  }
</style>
