<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import { nativeReview } from './maintenance/policy';
  import type { Line, Provider } from '../native';
  import MemoryLayersMolecule from './MemoryLayersMolecule.svelte';
  import SourcesMolecule from './SourcesMolecule.svelte';
  import ActivityMolecule from './ActivityMolecule.svelte';
  import GrowthMolecule from './GrowthMolecule.svelte';
  import RetentionMolecule from './RetentionMolecule.svelte';
  import type { MemoryReport } from './report';

  let {
    profile,
    sessionKey,
    back,
    provider,
    history,
    read,
    waiting = false,
    saveSharing,
    forget,
  }: {
    profile: string;
    sessionKey?: string;
    back?: () => void;
    provider?: Provider;
    history: Line[] | undefined;
    read: () => Promise<MemoryReport>;
    waiting?: boolean;
    saveSharing?: (enabled: boolean) => Promise<void>;
    forget?: () => Promise<void>;
  } = $props();
  let revision = $state(0);
  let report = $state<MemoryReport | null>(null);
  let status = $state<'loading' | 'ready' | 'unavailable'>('loading');
  let sources = $state<SourcesMolecule>();
  $effect(() => {
    // Bind each request to this profile and discard late responses on switch or unmount.
    void profile;
    void sessionKey;
    void revision;
    void provider;
    let active = true;
    report = null;
    status = 'loading';

    if (waiting) return;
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
    {#if back}<ButtonAtom onclick={back}>Back</ButtonAtom>{/if}
    <ButtonAtom aria-label="Refresh memory" disabled={status === 'loading'} onclick={() => revision++}
      >Refresh</ButtonAtom
    >
    <h3>{profile}</h3>
    <p>
      Current conversation · {provider === 'chatgpt'
        ? 'ChatGPT profile'
        : provider
          ? 'Local Hermes profile'
          : 'Store unknown'}
    </p>
    <p>Native records only. Refresh after source edits. Relationship mapping is disabled.</p>
    <section aria-label="Scheduled review">
      <strong>Scheduled review · Off</strong>
      <p>{nativeReview} No scheduled model calls or edits. Last run · Never.</p>
    </section>
  </header>
  {#if status === 'loading'}
    <p role="status">Loading memory sources…</p>
  {:else if status === 'unavailable'}
    <p role="status">Memory sources are unavailable. Check the connection and try again.</p>
  {:else if report}
    <MemoryLayersMolecule
      {saveSharing}
      {provider}
      {history}
      {report}
      inspect={(id) => sources?.inspect(id)}
    />
    <div class="overview">
      <div class="panel growth">
        <GrowthMolecule observations={report.observations} messages={history?.length ?? null} />
        {#if report.historical.length}
          <details>
            <summary>Earlier counts · store unknown</summary>
            <p>
              Earlier versions didn’t record which memory store supplied these counts. They’re kept separate
              from current comparisons.
            </p>
            <ul>
              {#each report.historical as day}<li>
                  {day.date} · Preferences {day.preferences ?? '—'} · Notes {day.notes ?? '—'}
                </li>{/each}
            </ul>
          </details>
        {/if}
        {#if forget}
          <RetentionMolecule
            {forget}
            onClear={() => {
              if (report) report = { ...report, observations: [], historical: [] };
            }}
          />
        {/if}
      </div>
      <div class="panel activity"><ActivityMolecule days={report.days} /></div>
    </div>
    {#key profile}
      <SourcesMolecule bind:this={sources} {profile} {report} {history} />
    {/key}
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
  h3 {
    font-size: 22px;
    margin: 8px 0 2px;
  }
  p {
    font-size: 13px;
    line-height: 1.5;
    color: var(--muted);
  }
  .overview {
    display: grid;
    gap: 16px;
    margin-top: 20px;
    grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  }
  .panel {
    min-width: 0;
    padding: 20px;
    border: 1px solid #ffffff20;
    border-radius: 12px;
    background: #ffffff08;
  }
  @media (max-width: 700px) {
    .overview {
      grid-template-columns: 1fr;
    }
  }
</style>
