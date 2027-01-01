<script lang="ts">
  import type { Narration } from './narration.svelte';
  let { narration, total }: { narration: Narration; total: number } = $props();
  const card = $derived(narration.reference);
</script>

{#if card}
  <fieldset aria-label="Card review">
    <button type="button" disabled={!card.index} onclick={() => narration.inspect(card.index - 1)}
      >Previous</button
    >
    <output aria-label="Reference description">
      <strong>{card.index + 1} of {total} · {card.kind} · {card.title} · v{card.version}</strong>
      <span>Source: {card.source} · {card.status}</span>
      <span>{card.details}</span>
    </output>
    <button type="button" disabled={card.index + 1 >= total} onclick={() => narration.inspect(card.index + 1)}
      >Next</button
    >
    <button type="button" onclick={() => narration.stop()}>Done</button>
  </fieldset>
{:else}
  <button type="button" onclick={() => narration.inspect(0)}>Review cards</button>
{/if}

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    flex: none;
  }
  output {
    overflow: auto;
    max-height: 54px;
    width: min(410px, 34vw);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    user-select: text;
  }
  output > * {
    display: block;
  }
  button {
    flex: none;
    white-space: nowrap;
  }
</style>
