<script lang="ts">
  import { count, type Observation } from './growth';
  let { days }: { days: Observation[] } = $props();
  const maximum = $derived(days.reduce((max, d) => Math.max(max, d.preferences ?? 0, d.notes ?? 0), 1));
</script>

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

<style>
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
