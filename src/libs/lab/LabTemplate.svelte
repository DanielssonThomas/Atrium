<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import type { Desktop, Mode, Rect, View } from '../native';
  import ToolbarOrganism from './ToolbarOrganism.svelte';
  import TrustOrganism from './TrustOrganism.svelte';
  import ProbeMolecule from './ProbeMolecule.svelte';
  import { place, travel } from './layout/place';
  import { motion, summarize } from './layout/motion';
  import { synchronize } from './layout/sync';

  let { desktop }: { desktop: Desktop } = $props();
  let stage: HTMLElement;
  let bounds = $state<Rect | null>(null);
  let mode = $state<Mode>('anchored');
  let front = $state<View>('a');
  let full = $state<View | null>(null);
  let expanded = $state<View | null>(null);
  let zoom = $state(1);
  let slide = $state(0.5);
  let expansion = $state(0);
  let loaded = $state(false);
  let visible = $state(false);
  let error = $state('');
  let stats = $state(summarize([]));
  let destination = $derived(expanded === 'a' ? 1 : expanded === 'b' ? -1 : 0);
  let scene = $derived(bounds && place(bounds, mode, expansion, slide, full, expansion !== destination));
  let ready = $derived(visible && !!scene);
  const animator = motion(
    (value) => (expansion = value),
    (result) => (stats = result),
  );
  const sync = synchronize(
    untrack(() => desktop),
    (message) => (error = message),
  );
  onDestroy(() => {
    animator.cancel();
    sync.dispose();
  });

  $effect(() => {
    const resize = new ResizeObserver(() => {
      const { x, y, width, height } = stage.getBoundingClientRect();
      bounds =
        width >= 680 && height >= 120 && y >= 64
          ? { x: Math.ceil(x), y: Math.ceil(y), width: Math.floor(width), height: Math.floor(height) }
          : null;
    });
    resize.observe(stage);
    return () => resize.disconnect();
  });

  function submit() {
    if (loaded)
      void sync.submit({
        mode,
        front,
        zoom,
        a: ready ? (scene?.a ?? null) : null,
        b: ready ? (scene?.b ?? null) : null,
      });
  }
  $effect(submit);

  function expand(target: View | null) {
    expanded = target;
    animator.move(destination, ready && bounds ? travel(bounds.width) : 0);
  }
  function restore() {
    full = null;
    expand(null);
  }
  function toggle() {
    visible = !visible;
    if (!visible) animator.move(destination, 0);
    loaded = true;
  }
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === 'Escape') restore();
  }}
/>
<main>
  <TrustOrganism {desktop} interrupt={restore} />
  <ToolbarOrganism
    bind:mode
    bind:front
    bind:zoom
    bind:full
    {expand}
    {restore}
    {ready}
    {loaded}
    {visible}
    {expanded}
    {toggle}
  />
  <section bind:this={stage} aria-label="Browser stage">
    {#if !ready}
      <h1>{!bounds ? 'Enlarge the window' : loaded ? 'Views hidden' : 'Empty shell'}</h1>
      <p>
        {!bounds
          ? 'Both panels need more space.'
          : loaded
            ? 'Restore views to resume.'
            : 'Show views to load two local test pages.'}
      </p>
    {/if}
  </section>
  <ProbeMolecule card={ready ? (scene?.card ?? null) : null} overlap={mode === 'overlap'} bind:slide />
  <footer>
    {#if error}
      <span role="alert" title={error}>{error}</span>
      <button type="button" onclick={submit}>Retry</button>
    {:else}
      <span>{bounds?.width ?? 0} × {bounds?.height ?? 0} stage</span>
      {#if mode === 'overlap'}
        <label
          >Move card <input
            type="range"
            min="0"
            max="1"
            step=".01"
            disabled={!ready || !!full}
            bind:value={slide}
          /></label
        >
      {:else}
        <span
          >Last rAF · first {stats.first.toFixed(1)} ms · {stats.count} intervals · p95 {stats.p95.toFixed(1)} ms · max {stats.max.toFixed(1)} ms</span
        >
      {/if}
    {/if}
  </footer>
</main>

<style>
  main {
    height: 100vh;
    display: grid;
    grid-template-rows: 64px 64px 1fr 56px;
    padding: 0 16px;
  }
  footer,
  label {
    display: flex;
    align-items: center;
    gap: var(--space);
  }

  section {
    display: grid;
    align-content: center;
    justify-items: center;
    min-height: 0;
    background: radial-gradient(ellipse at 50% 30%, var(--panel), transparent), var(--canvas);
    box-shadow: inset 0 0 0 1px var(--line);
    border-radius: var(--radius);
  }
  h1,
  p {
    margin: 4px;
  }
  h1 {
    font-size: 26px;
    font-weight: 500;
    letter-spacing: -0.03em;
  }
  p,
  footer {
    color: var(--muted);
  }
  footer {
    justify-content: space-between;
    font-variant-numeric: tabular-nums;
  }
  input {
    width: 24vw;
    accent-color: var(--pearl);
  }
  [role='alert'] {
    color: var(--warning);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
