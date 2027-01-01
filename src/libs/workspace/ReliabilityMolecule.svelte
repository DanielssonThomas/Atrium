<script lang="ts">
  import type { Route } from '../native';
  import { ButtonAtom } from '../ui/button';
  import { downloadCsv } from '../memory';
  import { selectRoutes, routeCsv } from './routes';
  let { rows }: { rows: Route[] } = $props();
  let model = $state('');
  let provider = $state('');
  const providerLabels = { hermes: 'Hermes Local', ollama: 'Ollama', chatgpt: 'ChatGPT' };
  let outcome = $state('');
  let start = $state('');
  let end = $state('');
  const models = $derived([...new Set(rows.map((r) => r.model ?? '?'))].sort());
  const providers = $derived([...new Set(rows.map((r) => r.provider ?? '?'))].sort());
  const outcomes = $derived([...new Set(rows.map((r) => r.outcome))].sort());
  const report = $derived(selectRoutes(rows, model, outcome, start, end, provider));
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
      <label>From · UTC<input type="date" bind:value={start} /></label>
      <label>Through · UTC<input type="date" bind:value={end} /></label>
    </div>
    {#if start && end && start > end}
      <p role="status">Choose an end date on or after the start date.</p>
    {:else if report.rows.length}
      <p role="status">
        <strong>{number(report.tokens)}</strong> reported tokens · {number(report.covered)} of {number(
          report.turns,
        )} turns reported both counts.
      </p>
      <p role="status">
        {number(report.completed)} completed · {number(report.unsuccessful)} unsuccessful (failed, cancelled or
        interrupted) · {number(report.unknown)} unknown.
      </p>
      <div class="scroll">
        <table aria-label="Usage by UTC day, configured provider, model and outcome">
          <thead
            ><tr
              ><th>UTC day</th><th>Configured provider</th><th>Model</th><th>Outcome</th><th>Turns</th><th
                >Reported</th
              ><th>Input</th><th>Output</th></tr
            ></thead
          >
          <tbody>
            {#each report.rows as row}
              <tr
                ><td>{row.date}</td><td>{row.provider ? providerLabels[row.provider] : 'Unknown'}</td><td
                  >{row.model ?? 'Unknown'}</td
                ><td>{row.outcome}</td><td>{number(row.turns)}</td><td>{number(row.covered)}</td><td
                  >{number(row.input)}</td
                ><td>{number(row.output)}</td></tr
              >
            {/each}
          </tbody>
        </table>
      </div>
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
  .scroll {
    overflow: auto;
    max-height: 300px;
    scrollbar-width: thin;
  }
  table {
    width: 100%;
    border-spacing: 0;
    font-size: 13px;
  }
  td,
  th {
    text-align: right;
    padding: 9px 10px;
    border-bottom: 1px solid #ffffff16;
  }
  th {
    position: sticky;
    top: 0;
    background: var(--panel);
    font-weight: 550;
  }
  td:nth-child(-n + 4),
  th:nth-child(-n + 4) {
    text-align: left;
  }
  td:first-child {
    white-space: nowrap;
  }
</style>
