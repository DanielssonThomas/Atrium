<script lang="ts">
  import type { Route } from '../../native';
  import { providerLabels } from '../providers';
  let { rows }: { rows: Route[] } = $props();
  const number = (n: number | null) => n?.toLocaleString() ?? 'Unknown';
</script>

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
      {#each rows as row}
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

<style>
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
