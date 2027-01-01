<script lang="ts">
  import { count, difference, observedDays, type Observation } from './growth';
  let { observations, messages }: { observations: Observation[]; messages: number | null } = $props();
  let days = $derived(observedDays(observations));
  let from = $state('');
  let to = $state('');
  $effect(() => {
    from = days[0]?.date ?? '';
    to = days.at(-1)?.date ?? '';
  });
  let first = $derived(days.find((day) => day.date === from));
  let last = $derived(days.find((day) => day.date === to));
  let maximum = $derived(Math.max(1, ...days.flatMap((day) => [day.preferences ?? 0, day.notes ?? 0])));
</script>

<section aria-label="Memory growth">
  <div class="heading">
    <h4>Memory growth</h4>
    <span class="badge">OBSERVED</span>
  </div>
  <p>
    Visits save the latest available entry counts per UTC day for this memory store. Earlier history and gaps
    are unknown. Counts measure volume only.
  </p>
  <div class="current">
    <strong>{messages === null ? 'Messages unknown' : `${messages.toLocaleString()} messages`}</strong><span
      >Current only</span
    >
  </div>
  {#if days.length}
    <p class="coverage">First observation <strong>{days[0].date}</strong></p>
    <div class="dates">
      <label
        >From<select bind:value={from}
          >{#each days as day}<option value={day.date}>{day.date}</option>{/each}</select
        ></label
      >
      <label
        >To<select bind:value={to}
          >{#each days as day}<option value={day.date}>{day.date}</option>{/each}</select
        ></label
      >
    </div>
    {#if from > to}
      <p role="status">Choose a From date on or before the To date.</p>
    {:else}
      <div class="comparison">
        <p>Preferences <strong>{difference(first?.preferences, last?.preferences)}</strong></p>
        <p>Notes <strong>{difference(first?.notes, last?.notes)}</strong></p>
      </div>
    {/if}
    <ul class="chart" aria-label="Observed counts by date">
      {#each days as day}
        <li>
          <span class="date">{day.date}</span>
          <div class="row">
            <span>{count(day.preferences, 'preferences')}</span>{#if day.preferences !== null}<progress
                aria-label="{day.date}: {count(day.preferences, 'preferences')}"
                value={day.preferences}
                max={maximum}
              ></progress>{/if}
          </div>
          <div class="row notes">
            <span>{count(day.notes, 'notes')}</span>{#if day.notes !== null}<progress
                aria-label="{day.date}: {count(day.notes, 'notes')}"
                value={day.notes}
                max={maximum}
              ></progress>{/if}
          </div>
        </li>
      {/each}
    </ul>
    <p>Net changes do not identify additions, corrections or removals.</p>
  {:else}
    <p>No observations are available yet. Earlier counts are unknown.</p>
  {/if}
</section>

<style>
  p {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
  }
  .heading,
  .current,
  .comparison p {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 8px;
  }
  .badge {
    color: var(--muted);
    font-size: 9px;
    letter-spacing: 0.12em;
  }
  .badge {
    border: 1px solid #ffffff24;
    border-radius: 20px;
    padding: 4px 7px;
  }
  h4 {
    margin: 4px 0 0;
    font-size: 18px;
  }
  .current {
    margin: 14px 0;
    padding: 10px;
    background: #ffffff09;
    border: 1px solid #ffffff18;
    border-radius: 8px;
  }
  .current strong,
  .comparison strong,
  .coverage strong {
    color: var(--text);
  }
  .current strong {
    font-size: 13px;
  }
  .current span {
    color: var(--muted);
    font-size: 10px;
  }
  .dates {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  label {
    color: var(--muted);
    font-size: 11px;
    min-width: 0;
  }
  select {
    display: block;
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    margin-top: 5px;
    padding: 8px 4px;
    color: var(--text);
    background: #242a2d;
    border: 1px solid #ffffff36;
    border-radius: 6px;
    font: inherit;
    color-scheme: dark;
  }
  select:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
  .comparison {
    margin: 12px 0;
    padding: 3px 10px;
    border-left: 2px solid #a9c5cc;
    background: #ffffff08;
  }
  .comparison p {
    margin: 6px 0;
  }
  .chart {
    list-style: none;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 8px;
    padding: 0;
    margin: 12px 0;
  }
  .chart li {
    min-width: 0;
    padding: 12px;
    background: #ffffff08;
    border: 1px solid #ffffff12;
    border-radius: 8px;
  }
  .date {
    color: var(--text);
    font-size: 11px;
    font-weight: 600;
  }
  .row {
    color: var(--muted);
    font-size: 11px;
    margin-top: 6px;
  }
  progress {
    display: block;
    width: 100%;
    height: 5px;
    margin-top: 4px;
    accent-color: #a9c5cc;
  }
  .notes progress {
    accent-color: #c4a8d1;
  }
</style>
