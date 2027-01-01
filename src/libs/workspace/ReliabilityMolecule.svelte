<script lang="ts">
  import RowsAtom from './statistics/RowsAtom.svelte';
  import ChartAtom from './statistics/ChartAtom.svelte';
  import { chart, chartCsv, choices, shareable, type Metric } from './statistics/chart';
  import { chartPin } from './statistics/pin.svelte';
  import type { Route, RouteFilter } from '../native';
  import { ButtonAtom } from '../ui/button';
  import { downloadCsv } from '../memory';
  import { selectRoutes, routeCsv } from './routes';
  import { providerLabels } from './providers';
  import ClearAtom from './statistics/ClearAtom.svelte';
  const pin = chartPin();
  let metric = $state<Metric>('tokens');
  let error = $state('');
  const read = Date.now();
  let { rows, clear }: { rows: Route[]; clear?: (filter: RouteFilter) => Promise<void> } = $props();
  let model = $state('');
  let provider = $state('');
  let outcome = $state('');
  let start = $state('');
  let end = $state('');
  const filter = $derived({ from: start, through: end, provider, model, outcome });
  const models = $derived([...new Set(rows.map((r) => r.model ?? '?'))].sort());
  const providers = $derived([...new Set(rows.map((r) => r.provider ?? '?'))].sort());
  const outcomes = $derived([...new Set(rows.map((r) => r.outcome))].sort());
  const report = $derived(selectRoutes(rows, model, outcome, start, end, provider));
  const data = $derived(chart(report.rows, filter, metric, read));
  const number = (n: number | null) => n?.toLocaleString() ?? 'Unknown';
</script>

{#if rows.length}
  <section aria-label="Model usage and outcomes">
    <header>
      <h4>Models and outcomes</h4>
      <ButtonAtom
        disabled={!report.rows.length}
        onclick={() => downloadCsv('model-usage.csv', routeCsv(report.rows))}>Export filtered CSV</ButtonAtom
      >
    </header>
    <div class="filters">
      <label
        >Model <select bind:value={model}
          ><option value="">All models</option>{#each models as name}<option value={name}
              >{name === '?' ? 'Unknown' : name}</option
            >{/each}</select
        ></label
      >
      <label
        >Configured provider <select bind:value={provider}
          ><option value="">All providers</option>{#each providers as value}<option {value}
              >{value === '?' ? 'Unknown' : providerLabels[value]}</option
            >{/each}</select
        ></label
      >
      <label
        >Outcome <select bind:value={outcome}
          ><option value="">All outcomes</option>{#each outcomes as value}<option>{value}</option
            >{/each}</select
        ></label
      >
      <label
        >Chart metric<select aria-label="Chart metric" bind:value={metric}
          >{#each choices as [key, item]}<option value={key}>{item[0]}</option>{/each}</select
        ></label
      >
      <label>From · UTC<input type="date" bind:value={start} /></label>
      <label>Through · UTC<input type="date" bind:value={end} /></label>
    </div>
    {#if start && end && start > end}
      <p role="status">Choose an end date on or after the start date.</p>
    {:else if report.rows.length}
      <ChartAtom {data} />
      <div class="actions">
        {#if pin}
          <ButtonAtom
            disabled={!shareable(data)}
            onclick={() => {
              if (!pin.display(data)) error = 'Close another card before pinning this chart.';
            }}>Pin chart</ButtonAtom
          >
        {/if}
        <ButtonAtom disabled={!shareable(data)} onclick={() => downloadCsv('metric.csv', chartCsv(data))}
          >Export metric CSV</ButtonAtom
        >
        {#if clear && Object.values(filter).some(Boolean)}
          {#key JSON.stringify(filter)}<ClearAtom {filter} {clear} turns={report.turns} />{/key}
        {/if}
      </div>
      {#if !shareable(data)}<p>
          Choose at most 366 days and a shorter route filter to pin or export this metric.
        </p>{/if}
      {#if error}<p role="alert">{error}</p>{/if}
      <p role="status">
        <strong>{number(report.tokens)}</strong> reported tokens · {number(report.covered)} of {number(
          report.turns,
        )} turns reported both counts.
      </p>
      <p role="status">
        {number(report.completed)} completed · {number(report.unsuccessful)} unsuccessful (failed, cancelled or
        interrupted) · {number(report.unknown)} unknown.
      </p>
      <RowsAtom rows={report.rows} />
      <p>
        Token counts include settled requests with complete token reports. Earlier records may lack provider,
        model or outcome details.
      </p>
    {:else}<p role="status">No settled turns match these filters.</p>{/if}
  </section>
{/if}

<style>
  section {
    border-block: 1px solid #ffffff20;
    padding: 22px 0;
    margin-top: 22px;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h4 {
    margin: 0;
    font-size: 16px;
  }
  .filters {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 14px;
    margin: 12px 0;
  }
  label,
  p {
    font-size: 13px;
    color: var(--muted);
  }
  select,
  input {
    display: block;
    width: 100%;
    margin-top: 5px;
    border-radius: 8px;
    color: var(--pearl);
    background: var(--panel);
    border: 1px solid var(--line);
    height: 36px;
    padding: 0 10px;
  }
  strong {
    color: var(--pearl);
    font-size: 18px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 12px 0;
  }
</style>
