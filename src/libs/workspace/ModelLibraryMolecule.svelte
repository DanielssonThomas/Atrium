<script lang="ts">
  import { isSaved, modelStatus, key, type ModelChoice, type ModelPicker } from './model-picker.svelte';
  import type { Setup } from '../native';
  import { ButtonAtom } from '../ui/button';
  import { footprint } from './model-import.svelte';
  let {
    setup,
    selected,
    picker,
    rows,
    cloud = [],
    connected = false,
    running = false,
    loaded = [],
  }: {
    setup: Setup;
    selected?: ModelChoice;
    picker: ModelPicker;
    rows: ModelChoice[];
    cloud?: string[];
    connected?: boolean;
    running?: boolean;
    loaded?: string[];
  } = $props();
  const files = $derived(setup.catalog.filter((m) => m.file).length);
  const total = $derived(setup.catalog.length + cloud.length);

  let list: HTMLDivElement;
  const selection = $derived(selected && key(selected));
  $effect(() => {
    if (!selection) return;
    const row = list.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!row) return;
    const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
    if (offset < 0 || offset + row.offsetHeight > list.clientHeight)
      list.scrollTop += offset - (list.clientHeight - row.offsetHeight) / 2;
  });
</script>

<section aria-label="Model library">
  <header>
    <h2>Models <span>{total}</span></h2>
    <select aria-label="Model source" bind:value={picker.source}>
      <option value="all">All sources</option><option value="hermes">Hermes ({files})</option>
      <option value="ollama">Ollama ({setup.catalog.length - files})</option>
      <option value="chatgpt">ChatGPT ({cloud.length})</option>
    </select>
  </header>
  <input
    type="search"
    aria-label="Search models"
    placeholder="Search name or architecture"
    bind:value={picker.query}
  />
  <div class="list" bind:this={list}>
    {#each rows as row}
      <ButtonAtom
        class="row"
        data-active={isSaved(row, setup) && connected}
        aria-pressed={selected === row}
        onclick={() => picker.choose(row)}
      >
        <span class="identity">
          <strong>{row.name}</strong>
          <small>
            {#if row.provider === 'chatgpt'}
              ChatGPT · Subscription
            {:else}
              {row.file ? 'Hermes · GGUF' : 'Ollama'} · {footprint(row)}{row.context
                ? ` · ${row.context.toLocaleString('en-US')} tokens`
                : ''}
            {/if}
          </small>
        </span>
        <span class="status">
          {#if selected === row}<b>Selected</b>{/if}
          {modelStatus(row, setup, connected, running, loaded)}
        </span>
      </ButtonAtom>
    {:else}
      <p>
        {total
          ? 'No models match these filters.'
          : 'No models found. Refresh local sources or sign in to ChatGPT.'}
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
    flex-wrap: wrap;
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
    margin: 9px 0;
    height: 38px;
    border-radius: 10px;
    background: #0002;
    border: 1px solid #ffffff25;
    color: inherit;
    padding: 0 12px;
  }
  .list {
    max-height: clamp(280px, calc(100vh - 428px), 750px);
    overflow-y: auto;
    scrollbar-width: thin;
    padding: 2px 6px 6px 2px;
    display: grid;
    gap: 5px;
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
    padding: 9px 15px;
    border-radius: 13px;
    border: 1px solid #ffffff14;
    background: #ffffff06;
  }
  .list :global(.row[aria-pressed='true']) {
    background: #e5e8f019;
    border-color: #e5e8f08c;
    color: var(--pearl);
  }
  .list :global(.row[data-active='true']) {
    box-shadow: inset 3px 0 #9fe2cb;
    background-color: #81e7c110;
  }
  .list :global(.row[data-active='true'] .status) {
    color: #b2e9d8;
  }
  .identity {
    display: grid;
    min-width: 0;
    gap: 3px;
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
    display: grid;
    gap: 3px;
    flex-shrink: 0;
    text-align: right;
  }
  b {
    color: var(--pearl);
    font-weight: 550;
  }
  @media (max-width: 870px) {
    .status {
      display: flex;
      gap: 8px;
    }
    .list :global(.row) {
      align-items: start;
      gap: 6px;
      flex-direction: column;
    }
  }
</style>
