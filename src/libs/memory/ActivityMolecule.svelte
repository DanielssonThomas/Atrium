<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import { activityCsv } from './activity';
  import type { MemoryReport } from './report';
  let { days: source }: { days: MemoryReport['days'] } = $props();
  let days = $derived([...source].sort((a, b) => a.date.localeCompare(b.date)));
  let start = $state('');
  let end = $state('');
  let metric = $state<'turns' | 'tokens'>('turns');
  let range = $state('all');
  function chooseRange(value: string) {
    range = value;
    const latest = days.at(-1)?.date ?? '';
    end = latest;
    start = days[0]?.date ?? '';
    if (latest && value !== 'all') {
      const first = new Date(latest);
      first.setUTCDate(first.getUTCDate() - Number(value) + 1);
      start = first.toISOString().slice(0, 10);
    }
  }
  $effect(() => chooseRange('all'));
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
    <ButtonAtom onclick={download} disabled={!selected.length}>Export selected days as CSV</ButtonAtom>
  </div>
  <p>
    This chart counts settled turns in the retained journal. Missing days and earlier history are unknown.
  </p>
  {#if days.length}
    <div class="dates">
      <label>From <input type="date" oninput={() => (range = 'custom')} bind:value={start} /></label>
      <label>To <input type="date" oninput={() => (range = 'custom')} bind:value={end} /></label>
      <label
        >Compare <select bind:value={metric}>
          <option value="turns">Settled turns</option><option value="tokens">Reported tokens</option>
        </select></label
      >
      <label
        >Through latest day
        <select aria-label="Date range" value={range} onchange={(e) => chooseRange(e.currentTarget.value)}>
          <option value="all">All retained days</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option disabled value="custom">Custom dates</option>
        </select>
      </label>
    </div>
    {#if start && end && start > end}
      <p role="status">Choose a start date on or before the end date.</p>
    {:else}
      <p>
        <strong>{turns.toLocaleString()}</strong> turns ·
        <strong>{covered ? tokens.toLocaleString() : 'unknown'}</strong> reported tokens
      </p>
      <p>
        {covered} of {selected.length} retained days have reported tokens for every turn. Totals include those days
        only.
      </p>
      <ul aria-label="Retained daily activity">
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
            <span class="values"
              >{day.turns.toLocaleString()} turns · {day.tokens === null
                ? 'tokens unknown'
                : `${day.tokens.toLocaleString()} tokens`}</span
            >
          </li>
        {:else}<li>No retained activity in this range.</li>{/each}
      </ul>
    {/if}
  {:else}<p>No retained daily activity is available.</p>{/if}
</section>

<style>
  section {
    container-type: inline-size;
    padding-block: 18px;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.5;
  }
  .section-title {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
  }
  h4 {
    margin: 0;
    color: var(--text);
    font-size: 16px;
  }
  .section-title span {
    margin-right: auto;
  }
  .dates {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(150px, 100%), 1fr));
    gap: 10px;
    margin-block: 18px;
  }
  input,
  select {
    display: block;
    margin-top: 5px;
    width: 100%;
    min-width: 0;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    height: 36px;
    padding: 0 8px;
    color: var(--text);
  }
  strong {
    color: var(--text);
    font-size: 19px;
  }
  ul {
    list-style: none;
    padding: 0;
    max-height: 25rem;
    overflow-y: auto;
  }
  li {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 6px 16px;
    padding: 11px 0;
    border-bottom: 1px solid var(--line);
  }
  progress {
    grid-column: 1 / -1;
    grid-row: 2;
    width: 100%;
    height: 10px;
    accent-color: var(--pearl);
  }
  .values {
    text-align: right;
    color: var(--text);
  }
  @container (min-width: 540px) {
    li {
      grid-template-columns: 90px 1fr minmax(200px, auto);
    }
    progress {
      grid-area: 1 / 2;
    }
    .values {
      grid-column: 3;
    }
  }
</style>
