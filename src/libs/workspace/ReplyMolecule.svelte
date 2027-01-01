<script lang="ts">
  import ReplyTextAtom from './ReplyTextAtom.svelte';
  import { position } from './reply-position';
  import { Reading } from './reading.svelte';
  import { destination, stateLabel } from './reply';
  import { tick } from 'svelte';
  import type { Reply } from '../runtime';
  let {
    reply,
    compact = false,
    open,
    expanded = $bindable(false),
    stopFirst = false,
  }: {
    reply?: Reply;
    compact?: boolean;
    open?: (target: 'Activity' | 'Connection' | 'History') => void;
    expanded?: boolean;
    stopFirst?: boolean;
  } = $props();
  const reader = new Reading(() => reply);
  let trigger = $state<HTMLButtonElement>();
  let region = $state<ReturnType<typeof ReplyTextAtom>>();
  const current = $derived(reader.current);
  const label = $derived(current ? stateLabel(current) : '');
  const id = $props.id();

  function handleEscape(e: KeyboardEvent) {
    if (!stopFirst && expanded && e.key === 'Escape' && !e.defaultPrevented) {
      e.preventDefault();
      toggle(false);
    }
  }
  function toggle(value: boolean) {
    reader.toggle(value);
    void tick().then(() => trigger?.focus({ preventScroll: true }));
  }
  function follow() {
    reader.follow();
    void tick().then(() => region?.jump());
  }
  $effect(() => {
    reader.sync(compact);
    expanded = reader.expanded;
  });
</script>

<svelte:window onkeydowncapture={handleEscape} />
{#if reply && current}
  <aside
    {@attach position}
    aria-label="Current reply"
    class={['bubble', { compact, expanded, closed: reader.closed }]}
  >
    {#if compact && !expanded}
      <button type="button" bind:this={trigger} onclick={() => toggle(true)}>Reply</button>
    {:else if reader.closed}
      <button type="button" bind:this={trigger} onclick={() => toggle(false)}>Reply</button>
    {:else}
      <header>
        <span role="status">{label}</span>
        {#if reader.incoming}<button type="button" onclick={follow}>New reply</button>{/if}
        {#if !reader.sticky}<button type="button" onclick={follow}>Jump to latest</button>{/if}
      </header>
      <ReplyTextAtom {expanded} {id} text={current.text} bind:this={region} bind:sticky={reader.sticky} />
      <footer>
        <button
          type="button"
          bind:this={trigger}
          aria-expanded={expanded}
          aria-controls={id}
          onclick={() => toggle(!expanded)}>{expanded ? 'Collapse' : 'Read full message'}</button
        >
        {#if open && current.state !== 'complete' && current.state !== 'sending' && current.state !== 'streaming'}<button
            type="button"
            onclick={() => open?.(destination(current.state))}>Review</button
          >{/if}
        <button
          type="button"
          onclick={() => {
            reader.dismiss();
            void tick().then(() => trigger?.focus());
          }}>Dismiss</button
        >
      </footer>
    {/if}
  </aside>
{/if}

<style>
  .bubble {
    position: absolute;
    left: 50%;
    top: var(--edge, 72px);
    translate: -50% 0;
    z-index: 2;
    width: min(42ch, 93vw);

    font-size: 15px;
  }
  .bubble:not(.compact, .closed, :global(.dock)),
  .expanded {
    padding: 15px;
    background: #232429;
    border: 1px solid #9396a080;
    border-radius: 16px;
    box-shadow: 0 6px 24px #0004;
  }
  .bubble:not(.compact, .closed, :global(.dock), .expanded)::before {
    position: absolute;
    content: '';
    bottom: -6px;
    left: 49%;
    width: 10px;
    height: 10px;
    background: inherit;
    border: solid #9396a080;
    border-width: 0 1px 1px 0;
    transform: rotate(45deg);
  }
  .expanded {
    display: flex;
    flex-direction: column;
    top: 70px;

    max-height: var(--reading-height, 50vh);
    overflow: auto;
  }
  .compact:not(.expanded),
  .closed {
    top: 65px;
    width: auto;
  }
  .compact:not(.expanded) {
    position: fixed;
    left: var(--anchor-x, calc(24px + var(--corner)));
    @supports (position-anchor: --lotus) {
      position-anchor: --lotus;
      left: anchor(right, var(--anchor-x, 24px));
    }
    translate: 8px 0;
    top: 60px;
  }
  header,
  footer {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 13px;
  }
  header {
    color: var(--muted);
  }
  footer {
    margin-top: 8px;
  }
  button {
    font-size: 13px;
    height: 32px;
  }

  .bubble:global(.dock):not(.expanded, .compact) {
    left: 22px;
    top: 68px;
    translate: none;
    width: auto;
  }

  .bubble:global(.dock):not(.expanded, .compact) :global(section),
  .bubble:global(.dock):not(.expanded, .compact) :is(header, footer button:not(:first-child)) {
    display: none;
  }
  .bubble:global(.dock):not(.expanded, .compact) footer {
    margin: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    .bubble,
    .bubble.closed button {
      animation: appear 160ms ease-out;
    }
    .bubble:not(.closed) header {
      animation: appear 160ms ease-out;
    }
    @keyframes appear {
      from {
        opacity: 0;
        transform: translateY(5px);
      }
    }
  }
</style>
