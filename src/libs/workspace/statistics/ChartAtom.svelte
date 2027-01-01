<script lang="ts">
  import { type Chart, valueLabel } from './chart';
  let { data }: { data: Chart } = $props();
  const peak = $derived(Math.max(1, ...data.days.map((d) => d.value ?? 0)));
  const iso = (stamp: number) => new Date(stamp).toISOString().replace('T', ' ').slice(0, 19);
</script>

<div data-statistics>
  <div class="summary">
    <strong>{valueLabel(data.value, data.unit)}</strong> · {data.label}
    <span>{data.covered} of {data.total} {data.total === 1 ? 'turn' : 'turns'} reported</span>
  </div>
  <div>
    {data.from} – {data.through} UTC · {data.filter.provider || 'All providers'} · {data.filter.model ||
      'All models'} · {data.filter.outcome || 'All outcomes'}
  </div>
  {#if data.metric === 'allowance'}
    <div>
      Account window · separate from app usage. Select one route. Observed {data.observed
        ? iso(data.observed * 1000)
        : 'unknown'} · Reset {data.reset ? iso(data.reset * 1000) : 'unknown'} UTC
    </div>
  {:else if data.unit === 'µUSD'}
    <div>Millionths of USD · Estimates and charges are separate. No subscription token conversion.</div>
  {/if}
  {#if data.truncated}<div>Latest 366 days shown. Narrow dates to export or pin.</div>{/if}
  <ul aria-label="Daily observations">
    {#each data.days as day}
      <li>
        <time>{day.date}</time>
        {#if day.value != null}<progress aria-label={day.date} max={peak} value={day.value}
          ></progress>{:else}<span></span>{/if}
        <span>{valueLabel(day.value, data.unit)} · {day.covered}/{day.total}</span>
      </li>
    {/each}
  </ul>
  <small>{data.source} · Read {iso(data.read)} UTC · Gaps unknown</small>
</div>

<style>
  [data-statistics] {
    overflow: auto;
    min-width: 0;
    padding: 12px;
    background: #ffffff08;
    color: var(--muted);
    font-size: 12px;
    line-height: 1.55;
    border-radius: 10px;
    overflow-wrap: anywhere;
  }
  .summary {
    color: var(--pearl);
  }
  .summary span {
    display: inline-block;
    margin-left: 10px;
  }
  strong {
    font-size: 17px;
  }
  ul {
    list-style: none;
    padding: 0;
    max-height: 160px;
    overflow: auto;
  }
  li {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 8px;
  }
  progress {
    width: 100%;
    height: 6px;
    accent-color: var(--pearl);
  }
</style>
