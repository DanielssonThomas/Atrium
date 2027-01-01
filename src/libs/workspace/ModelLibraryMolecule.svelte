<script lang="ts">
  import type { Setup, LocalModel } from '../native';
  import { ButtonAtom } from '../ui/button';
  import { status, footprint } from './model-import.svelte';
  let {
    setup,
    selected,
    choose,
  }: { setup: Setup; selected?: LocalModel; choose: (item: LocalModel) => void } = $props();
  let query = $state('');
  let source = $state('all');
  const match = $derived(query.trim().toLowerCase());
  const files = $derived(setup.catalog.filter((m) => m.file).length);
  const rows = $derived(
    setup.catalog.filter(
      (m) =>
        (source === 'all' || (source === 'files') === !!m.file) &&
        [m.name, m.architecture, m.alias].some((value) => value?.toLowerCase().includes(match)),
    ),
  );
</script>

<section aria-label="Local model library">
  <header>
    <h2>Local models <span>{setup.catalog.length}</span></h2>
    <select aria-label="Model source" bind:value={source}>
      <option value="all">All sources</option><option value="files">Hermes ({files})</option>
      <option value="tags">Ollama ({setup.catalog.length - files})</option>
    </select>
  </header>
  <input
    type="search"
    aria-label="Search local models"
    placeholder="Search name or architecture"
    bind:value={query}
  />
  <div class="list">
    {#each rows as row}
      <ButtonAtom class="row" aria-pressed={selected === row} onclick={() => choose(row)}>
        <span class="identity"
          ><strong>{row.name}</strong>
          <small
            >{row.file ? 'Hermes · GGUF' : 'Ollama'} · {footprint(row)}{row.context
              ? ' · ' + row.context.toLocaleString('en-US') + ' tokens'
              : ''}</small
          ></span
        >
        <span class="status">{status(row, setup)}</span>
      </ButtonAtom>
    {:else}
      <p>
        {setup.catalog.length
          ? 'No models match these filters.'
          : 'No local models found. Check Hermes downloads or Ollama and refresh.'}
      </p>
    {/each}
  </div>
</section>

<style>
  section {
    min-width: 0;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  h2 {
    font-size: 18px;
    font-weight: 550;
    margin: 0;
  }
  h2 span {
    color: var(--muted);
    font-size: 14px;
    margin-left: 4px;
  }
  select {
    font-size: 13px;
    border-radius: 20px;
  }
  input {
    width: 100%;
    margin: 12px 0;
    height: 38px;
    border-radius: 10px;
    background: #0002;
    border: 1px solid #ffffff25;
    color: inherit;
    padding: 0 12px;
  }
  .list {
    display: grid;
    gap: 6px;
  }
  .list :global(.row) {
    width: 100%;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    text-align: left;
    gap: 12px;
    height: auto;
    padding: 13px 15px;
    border-radius: 13px;
    border: 1px solid #ffffff14;
    background: #ffffff06;
  }
  .list :global(.row[aria-pressed='true']) {
    background: #e5e8f019;
    border-color: #e5e8f08c;
    color: var(--pearl);
  }
  .identity {
    display: grid;
    min-width: 0;
    gap: 5px;
    overflow-wrap: anywhere;
  }
  strong {
    font-weight: 550;
    font-size: 14px;
  }
  small,
  .status {
    color: var(--muted);
    font-size: 12px;
  }
  .status {
    flex-shrink: 0;
    text-align: right;
  }
  @media (max-width: 870px) {
    .list :global(.row) {
      align-items: start;
      gap: 6px;
      flex-direction: column;
    }
  }
</style>
