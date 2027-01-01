<script lang="ts">
  import type { Line } from '../native';
  import ActivityMolecule from './ActivityMolecule.svelte';
  import GrowthMolecule from './GrowthMolecule.svelte';
  import RetentionMolecule from './RetentionMolecule.svelte';
  import type { MemoryReport } from './report';

  let {
    profile,
    history,
    read,
    forget,
  }: {
    profile: string;
    history: Line[] | undefined;
    read: () => Promise<MemoryReport>;
    forget?: () => Promise<void>;
  } = $props();
  let report = $state<MemoryReport | null>(null);
  let status = $state<'loading' | 'ready' | 'unavailable'>('loading');
  let query = $state('');
  const matches = (value: string) => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());

  $effect(() => {
    // Bind each request to this profile and discard late responses on switch or unmount.
    void profile;
    let active = true;
    report = null;
    status = 'loading';
    query = '';
    read()
      .then((value) => {
        if (!active) return;
        report = value;
        status = 'ready';
      })
      .catch(() => {
        if (active) status = 'unavailable';
      });
    return () => {
      active = false;
    };
  });
</script>

<section class="memory" aria-label="Memory for {profile}">
  <header>
    <span class="eyebrow">MEMORY / LOCAL</span>
    <h3>{profile}</h3>
    <p>Current conversation and authorized Hermes memory</p>
  </header>
  {#if status === 'loading'}
    <p role="status">Loading memory sources…</p>
  {:else if status === 'unavailable'}
    <p role="status">Memory sources are unavailable. Check the connection and try again.</p>
  {:else if report}
    <GrowthMolecule observations={report.observations} messages={history?.length ?? null} />
    {#if forget && report.observations.length}
      <RetentionMolecule
        {forget}
        onClear={() => {
          if (report) report.observations = [];
        }}
      />
    {/if}
    <ActivityMolecule days={report.days} />
    <section aria-labelledby="sources-heading">
      <div class="section-title">
        <h4 id="sources-heading">Source layers</h4>
        <span>INSPECT</span>
      </div>
      <label class="search"
        >Search entries <input type="search" bind:value={query} placeholder="Search memory" /></label
      >
      <h5>Current conversation <span>· {profile}</span></h5>
      {#if history === undefined}<p>Conversation unavailable.</p>{:else}
        <ul class="entries">
          {#each history.filter((line) => matches(line.text)) as line}<li>
              <small>{line.role}</small>{line.text}
            </li>{:else}<li>No matching conversation entries.</li>{/each}
        </ul>
      {/if}
      <h5>Durable preferences <span>· Hermes USER.md</span></h5>
      {#if report.preferences === null}<p>Preferences unavailable.</p>{:else}
        <ul class="entries">
          {#each report.preferences.filter(matches) as entry}<li>{entry}</li>{:else}<li>
              No matching preferences.
            </li>{/each}
        </ul>
      {/if}
      <h5>Memory notes <span>· Hermes MEMORY.md</span></h5>
      {#if report.notes === null}<p>Memory notes unavailable.</p>{:else}
        <ul class="entries">
          {#each report.notes.filter(matches) as entry}<li>{entry}</li>{:else}<li>
              No matching memory notes.
            </li>{/each}
        </ul>
      {/if}
      <h5>Searchable history <span>· Hermes</span></h5>
      <p>
        Older session search is unavailable in this view. Conversation entries above are the currently
        supplied transcript.
      </p>
    </section>
  {/if}
</section>

<style>
  .memory {
    min-width: 0;
    color: var(--text);
    overflow-wrap: anywhere;
  }
  header {
    padding-bottom: 16px;
    border-bottom: 1px solid #ffffff20;
  }
  .eyebrow,
  span {
    color: var(--muted);
    font-size: 10px;
    letter-spacing: 0.12em;
  }
  h3 {
    font-size: 22px;
    margin: 8px 0 2px;
  }
  h4 {
    margin: 0;
    font-size: 15px;
  }
  h5 {
    margin: 20px 0 8px;
    font-size: 13px;
  }
  h5 span {
    color: var(--muted);
    font-weight: normal;
  }
  p {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
  }
  section section {
    padding: 18px 0;
    border-bottom: 1px solid #ffffff20;
  }
  .section-title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  label {
    display: block;
    color: var(--muted);
    font-size: 11px;
  }
  input {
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
  input:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 8px 0;
  }
  li {
    font-size: 12px;
    line-height: 1.5;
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
    color: var(--muted);
  }
</style>
