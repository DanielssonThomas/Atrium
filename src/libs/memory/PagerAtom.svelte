<script lang="ts">
  let {
    layer,
    total,
    offset,
    size,
    move,
  }: { layer: string; total: number; offset: number; size: number; move: (n: number) => void } = $props();
</script>

{#if total > size}
  <div class="pager">
    <button type="button" aria-label="Previous {layer}" disabled={!offset} onclick={() => move(offset - size)}
      >Previous</button
    >
    <small aria-live="polite">{offset + 1}–{Math.min(offset + size, total)} of {total}</small>
    <button
      type="button"
      aria-label="Next {layer}"
      disabled={offset + size >= total}
      onclick={() => move(offset + size)}>Next</button
    >
  </div>
{/if}

<style>
  .pager {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    justify-content: space-between;
  }
  small {
    font-size: 11px;
    color: var(--muted);
  }
</style>
