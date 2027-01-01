<script lang="ts">
  import { ButtonAtom } from '../ui/button';

  let { query = $bindable(), count }: { query: string; count: number } = $props();
  let field: HTMLInputElement;

  function clear() {
    query = '';
    field.focus();
  }
</script>

<div>
  <input
    type="search"
    aria-label="Search this conversation"
    placeholder="Search this conversation"
    bind:this={field}
    bind:value={query}
  />
  {#if query.trim()}
    <output>{count} {count === 1 ? 'match' : 'matches'}</output>
    <ButtonAtom aria-label="Clear search" onclick={clear}>Clear</ButtonAtom>
  {/if}
</div>

<style>
  div {
    display: flex;
    align-items: center;
    gap: var(--space);
    width: min(100%, 680px);
    margin: 0 auto;
    padding: 5px;
    color: var(--muted);
  }
  input {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0 var(--space);
    background: var(--canvas);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
</style>
