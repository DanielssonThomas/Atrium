<script lang="ts">
  import type { Mode, View } from '../native';
  let {
    mode = $bindable(),
    front = $bindable(),
    zoom = $bindable(),
    full = $bindable(),
    expand,
    restore,
    ready,
    loaded,
    visible,
    expanded,
    toggle,
  }: {
    mode: Mode;
    front: View;
    zoom: number;
    full: View | null;
    expand: (target: View) => void;
    restore: () => void;
    ready: boolean;
    loaded: boolean;
    visible: boolean;
    expanded: View | null;
    toggle: () => void;
  } = $props();
</script>

<nav aria-label="View arrangement">
  <select aria-label="Layout" bind:value={mode} onchange={restore}>
    <option value="overlap">Overlap</option>
    <option value="anchored">Anchored</option>
  </select>
  <button type="button" class="primary" onclick={toggle}
    >{!loaded ? 'Show views' : visible ? 'Hide views' : 'Restore views'}</button
  >
  {#if mode === 'overlap'}
    <button type="button" disabled={!ready || !!full} onclick={() => (front = front === 'a' ? 'b' : 'a')}
      >Front {front.toUpperCase()} ⇄</button
    >
  {:else}
    {#each ['a', 'b'] as const as id}
      <button
        type="button"
        disabled={!ready || !!full}
        aria-pressed={expanded === id}
        onclick={() => expand(id)}>Grow {id.toUpperCase()}</button
      >
    {/each}
    <button type="button" disabled={!expanded} onclick={restore}>Reset</button>
  {/if}
  {#if full}
    <button type="button" onclick={restore}>Return · Esc</button>
  {:else}
    <button type="button" disabled={!ready} onclick={() => (full = 'a')}>Full A</button>
    <button type="button" disabled={!ready} onclick={() => (full = 'b')}>Full B</button>
  {/if}
  <select aria-label="Browser zoom" bind:value={zoom}>
    {#each [0.5, 0.75, 1, 1.25, 1.5, 2] as level}
      <option value={level}>{level * 100}%</option>
    {/each}
  </select>
</nav>

<style>
  nav {
    display: flex;
    align-items: center;
    gap: var(--space);
    overflow-x: auto;
    white-space: nowrap;
  }
  nav :last-child {
    margin-left: auto;
  }
</style>
