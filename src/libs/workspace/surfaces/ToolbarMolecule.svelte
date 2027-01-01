<script lang="ts">
  import type { Narration } from './narration.svelte';
  import type { Broker } from './broker';
  import type { Scene } from './layout';
  import type { Voice } from '../../voice';
  import CardReviewAtom from './CardReviewAtom.svelte';
  import ShareAtom from './ShareAtom.svelte';
  let {
    scene,
    broker,
    voice,
    attached,
    granted,
    notice,
    chartId,
    narration,
    allow,
    stop,
  }: {
    scene: Scene;
    broker: Broker;
    voice?: Voice;
    attached: boolean;
    granted: boolean;
    notice?: string;
    chartId?: string;
    narration: Narration;
    allow: () => void;
    stop: () => void;
  } = $props();
  let dismissed = $state(false);
</script>

<aside data-workspace-tools aria-label="Local workspace tools">
  {#if voice && !voice.preferences.silent && scene.cards.some((c) => !c.minimized)}
    <button
      type="button"
      disabled={!narration.active &&
        (voice.muted || voice.pending || voice.recording || voice.transcribing || voice.speaking)}
      onclick={() => (narration.active ? narration.stop() : narration.start())}
      >{narration.active ? 'Stop narration' : 'Narrate cards'}</button
    >
    {#if narration.cue}
      <span aria-label="Spoken caption" role="status"
        >{narration.cue.segment + 1} · {narration.cue.caption}</span
      >
    {:else if narration.message}
      <span role="alert">{narration.message}</span>
    {/if}
  {/if}
  {#if granted}
    <span>Layout access active</span>
    {#if chartId}
      {#key chartId}<ShareAtom id={chartId} share={(id) => broker.share(id)} />{/key}
    {/if}
    <button type="button" onclick={stop}>Revoke</button>
  {:else if attached && !dismissed}
    <span
      >Only allow a local client you started. It can read positions and display untrusted cards for two
      minutes.</span
    >
    <button type="button" onclick={allow}>Allow layout tools</button>
    <button type="button" onclick={() => (dismissed = true)}>Dismiss</button>
  {/if}
  {#if notice}<span role="status">{notice}</span>{/if}
  {#if scene.cards.length}<CardReviewAtom {narration} total={scene.cards.length} />{/if}
  {#each scene.cards.filter((c) => c.minimized) as item (item.id)}
    <button type="button" onclick={() => broker.manual({ action: 'restore', id: item.id })}
      >Restore {item.content.title}</button
    >
  {/each}
</aside>

<style>
  aside {
    position: absolute;
    inset: 68px 24px auto;
    display: flex;
    align-items: center;
    gap: 10px;
    overflow: auto;
    z-index: 1;
    max-height: 56px;
    font-size: 13px;
  }
  :global(main:has([aria-label='Current reply'])) aside {
    left: 190px;
  }
  span {
    max-width: 510px;
    min-width: 190px;
    overflow-wrap: anywhere;
    color: var(--pearl);
  }
  button {
    white-space: nowrap;
    max-width: 240px;
    overflow: hidden;
    text-overflow: ellipsis;
    flex: none;
  }
</style>
