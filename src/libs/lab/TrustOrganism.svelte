<script lang="ts">
  import { onMount } from 'svelte';
  import type { Desktop, Probe } from '../native';

  let { desktop, interrupt }: { desktop: Desktop; interrupt: () => void } = $props();
  const counts = $state({ stop: 0, approve: 0 });
  let failure = $state('');
  function record(key: Probe) {
    if (key === 'stop') interrupt();
    counts[key]++;
  }
  function shortcut(event: KeyboardEvent) {
    if (event.key !== 'F6' && event.key !== 'F7') return;
    event.preventDefault();
    if (!event.repeat) record(event.key === 'F6' ? 'stop' : 'approve');
  }
  onMount(() => {
    let active = true;
    const remove = desktop
      .onKey((key) => {
        if (active) record(key);
      })
      .catch((error) => {
        if (active) failure = String(error);
      });
    return () => {
      active = false;
      void remove.then((stop) => stop?.());
    };
  });
</script>

<svelte:window onkeydown={shortcut} />
<header>
  <strong>Atrium <span>Layout lab</span></strong>
  {#if failure}<small role="alert" title={failure}>{failure}</small>{/if}
  <button type="button" onclick={() => record('stop')} aria-keyshortcuts="F6">
    Stop <kbd>F6</kbd><output>{counts.stop}</output>
  </button>
  <button type="button" onclick={() => record('approve')} aria-keyshortcuts="F7">
    Approve <kbd>F7</kbd><output>{counts.approve}</output>
  </button>
</header>

<style>
  header,
  button {
    display: flex;
    align-items: center;
    gap: var(--space);
  }
  header {
    height: 64px;
    border-bottom: 1px solid var(--line);
  }
  strong {
    font-size: 18px;
    letter-spacing: -0.03em;
    margin-right: auto;
  }
  span {
    color: var(--muted);
    font-weight: 400;
    margin-left: var(--space);
  }
  small {
    max-width: 28vw;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--warning);
  }
  kbd {
    font-size: 11px;
    color: var(--muted);
  }
  output {
    border-left: 1px solid var(--line);
    padding-left: var(--space);
    min-width: 3ch;
  }
  button:first-of-type {
    color: var(--warning);
  }
</style>
