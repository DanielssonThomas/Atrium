<script lang="ts">
  import { tick } from 'svelte';
  import type { Line } from '../native';
  import type { MemoryReport } from './report';
  let { profile, history, report }: { profile: string; history: Line[] | undefined; report: MemoryReport } =
    $props();
  let query = $state('');
  const matches = (value: string) => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

  export async function inspect(id: string) {
    query = '';
    await tick();
    inspector?.querySelector<HTMLElement>('#' + id)?.focus();
  }
  let inspector = $state<HTMLElement>();
</script>

<section bind:this={inspector} class="inspector" aria-labelledby="sources-heading">
  <div class="section-title">
    <h4 id="sources-heading">Source layers</h4>
    <span>INSPECT</span>
  </div>
  <label class="search"
    >Search entries <input type="search" bind:value={query} placeholder="Search memory" /></label
  >
  <div class="source-grid">
    <section class="source" id="conversation" tabindex="-1" aria-labelledby="conversation-heading">
      <h5 id="conversation-heading">Current conversation <span>· {profile}</span></h5>
      {#if history === undefined}<p>Conversation unavailable.</p>{:else}
        <ul class="entries">
          {#each history.filter((line) => matches(line.text)) as line}<li>
              <small>{line.role}</small>{line.text}
            </li>{:else}<li>
              {query.trim() ? 'No matching conversation entries.' : 'No conversation entries yet.'}
            </li>{/each}
        </ul>
      {/if}
    </section>
    <section class="source" id="preferences" tabindex="-1" aria-labelledby="preferences-heading">
      <h5 id="preferences-heading">Durable preferences <span>· Hermes USER.md</span></h5>
      {#if report.preferences === null}<p>Preferences unavailable.</p>{:else}
        <ul class="entries">
          {#each report.preferences.filter(matches) as entry}<li>{entry}</li>{:else}<li>
              {query.trim() ? 'No matching preferences.' : 'No durable preferences yet.'}
            </li>{/each}
        </ul>
      {/if}
    </section>
    <section class="source" id="notes" tabindex="-1" aria-labelledby="notes-heading">
      <h5 id="notes-heading">Memory notes <span>· Hermes MEMORY.md</span></h5>
      {#if report.notes === null}<p>Memory notes unavailable.</p>{:else}
        <ul class="entries">
          {#each report.notes.filter(matches) as entry}<li>{entry}</li>{:else}<li>
              {query.trim() ? 'No matching memory notes.' : 'No memory notes yet.'}
            </li>{/each}
        </ul>
      {/if}
    </section>
    <div class="source">
      <h5>Searchable history <span>· Hermes</span></h5>
      <p>
        Older session search is unavailable in this view. Conversation entries above are the currently
        supplied transcript.
      </p>
    </div>
  </div>
</section>

<style>
  span,
  label,
  small {
    color: var(--muted);
  }
  span {
    font-size: 10px;
    letter-spacing: 0.12em;
  }
  h4 {
    margin: 0;
    font-size: 15px;
  }
  h5 {
    margin: 0 0 8px;
    font-size: 13px;
  }
  p,
  li {
    font-size: 12px;
    line-height: 1.5;
  }
  p {
    color: var(--muted);
  }

  .source-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    margin-top: 20px;
  }
  .inspector,
  .source {
    min-width: 0;
    padding: 20px;
    border: 1px solid #ffffff20;
    border-radius: 12px;
    background: #ffffff08;
  }
  .inspector {
    margin-top: 16px;
  }
  .source {
    padding: 16px;
  }
  .source:focus {
    outline: 2px solid var(--focus);
  }
  .section-title {
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
  .search {
    display: block;
    margin-top: 16px;
    max-width: 440px;
    font-size: 11px;
  }
  input {
    box-sizing: border-box;
    display: block;
    width: 100%;
    margin-top: 5px;
    padding: 8px;
    color: inherit;
    background: #ffffff0a;
    border: 1px solid #ffffff36;
    border-radius: 6px;
    font: inherit;
    color-scheme: dark;
  }
  input:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0;
  }
  .entries li {
    padding: 8px 10px;
    margin: 5px 0;
    background: #ffffff08;
    border-radius: 6px;
    white-space: pre-wrap;
  }
  small {
    display: block;
  }
  @media (max-width: 700px) {
    .source-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
