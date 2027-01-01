<script lang="ts">
  import { contextUsage } from './contextUsage';

  let { tokens, limit, open }: { tokens: number | null; limit: number | null; open: () => void } = $props();
  const usage = $derived(contextUsage(tokens, limit));
  const description = $derived(
    `Context: ${usage.used?.toLocaleString() ?? 'Unknown'} used / ${usage.capacity?.toLocaleString() ?? 'Unknown'} capacity`,
  );
</script>

<button
  type="button"
  onclick={open}
  aria-label={`${description}; ${usage.percent == null ? 'occupancy unknown' : `${usage.percent}% occupied`}`}
  title={description}
>
  <svg aria-hidden="true" viewBox="0 0 24 24">
    <circle class="track" cx="12" cy="12" r="9"></circle>
    {#if usage.fraction != null}
      <circle
        class="fill"
        cx="12"
        cy="12"
        r="9"
        pathLength="100"
        stroke-dasharray={`${usage.fraction * 100} 100`}
      ></circle>
    {/if}
  </svg>
  <span>{usage.percent == null ? 'Context unknown' : `${usage.percent}%`}</span>
</button>

<style>
  button {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 0 6px;
    cursor: pointer;
    height: 26px;
    border-radius: 14px;
    font-size: 12px;
    background: transparent;
    border-color: transparent;
    white-space: nowrap;
    color: var(--muted);
  }
  svg {
    width: 20px;
    height: 20px;
    flex: none;
    transform: rotate(-90deg);
  }
  circle {
    fill: none;
    stroke-width: 2.5;
  }
  .track {
    stroke: var(--line, #ffffff35);
  }
  .fill {
    stroke: var(--pearl);
  }
</style>
