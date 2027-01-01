<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import { activityCsv } from './activity';
  import type { MemoryReport } from './report';
  let { days: source }: { days: MemoryReport['days'] } = $props();
  let days = $derived([...source].sort((a, b) => a.date.localeCompare(b.date)));
  let start = $state('');
  let end = $state('');
  let metric = $state<'turns' | 'tokens'>('turns');
  $effect(() => {
    start = days[0]?.date ?? '';
    end = days.at(-1)?.date ?? '';
  });
  let selected = $derived(days.filter((day) => (!start || day.date >= start) && (!end || day.date <= end)));
  let turns = $derived(selected.reduce((sum, day) => sum + day.turns, 0));
  let tokens = $derived(selected.reduce((sum, day) => sum + (day.tokens ?? 0), 0));
  let covered = $derived(selected.filter((day) => day.tokens !== null).length);
  let maximum = $derived(
    Math.max(1, ...selected.map((day) => (metric === 'turns' ? day.turns : (day.tokens ?? 0)))),
  );
  function download() {
    const url = URL.createObjectURL(new Blob([activityCsv(selected)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'daily-activity.csv';
    link.click();
    URL.revokeObjectURL(url);
  }
</script>

<section aria-label="Retained activity">
  <div class="section-title">
    <h4>Retained activity</h4>
    <span>UTC</span>
  </div>
  <p>
    This chart counts settled turns in the retained journal. Missing days and earlier history are unknown.
  </p>
  {#if days.length}
    <div class="dates">
      <label>From <input type="date" bind:value={start} /></label>
      <label>To <input type="date" bind:value={end} /></label>
    </div>
    {#if start && end && start > end}
      <p role="status">Choose a start date on or before the end date.</p>
    {:else}
      <label
        >Compare <select bind:value={metric}>
          <option value="turns">Settled turns</option><option value="tokens">Reported tokens</option>
        </select></label
      >
      <p class="total">
        <strong>{turns.toLocaleString()}</strong> turns ·
        <strong>{covered ? tokens.toLocaleString() : 'unknown'}</strong> reported tokens
      </p>
      <p>
        {covered} of {selected.length} retained days have reported tokens for every turn. Totals include those days only.
      </p>
      <ul class="chart" aria-label="Retained daily activity">
        {#each selected as day}
          <li>
            <span>{day.date}</span>
            {#if metric === 'turns' || day.tokens !== null}
              <progress
                aria-label="{day.date}: {metric === 'turns' ? day.turns : day.tokens} {metric}"
                value={metric === 'turns' ? day.turns : (day.tokens ?? 0)}
                max={maximum}
              ></progress>
            {/if}
            <span
              >{day.turns.toLocaleString()} turns · {day.tokens === null
                ? 'tokens unknown'
                : `${day.tokens.toLocaleString()} tokens`}</span
            >
          </li>
        {:else}<li>No retained activity in this range.</li>{/each}
      </ul>
      <ButtonAtom onclick={download} disabled={!selected.length}>Export selected days as CSV</ButtonAtom>
    {/if}
  {:else}<p>No retained daily activity is available.</p>{/if}
</section>

<style>
  .dates {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  label {
    display: block;
    color: var(--muted);
    font-size: 11px;
    margin-top: 8px;
  }
  input,
  select {
    box-sizing: border-box;
    display: block;
    width: 100%;
    min-width: 0;
    margin-top: 5px;
    padding: 8px;
    color: inherit;
    background: #ffffff0a;
    border: 1px solid #ffffff36;
    border-radius: 6px;
    font: inherit;
    color-scheme: dark;
  }
  input:focus-visible,
  select:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
  .total strong {
    color: var(--text);
    font-size: 18px;
  }
  .chart li {
    font-size: 12px;
    line-height: 1.5;
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 4px 8px;
    padding: 7px 0;
    border-bottom: 1px solid #ffffff12;
  }
  .chart progress {
    grid-column: 1 / -1;
    width: 100%;
    height: 5px;
    accent-color: #a9c5cc;
  }
  section {
    padding: 18px 0;
    border-bottom: 1px solid #ffffff20;
  }
  .section-title {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  .section-title span {
    color: var(--muted);
    font-size: 10px;
    letter-spacing: 0.12em;
  }
  h4 {
    margin: 0;
    font-size: 15px;
  }
  p {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0;
  }
</style>
