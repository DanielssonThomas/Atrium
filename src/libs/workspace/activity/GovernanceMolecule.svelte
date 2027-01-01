<script lang="ts">
  import { onMount } from 'svelte';
  import { ButtonAtom } from '../../ui/button';
  import type { Services } from '../../native';

  let {
    profile,
    request,
    activity = false,
  }: {
    profile: string;
    request: Services['governance'];
    activity?: boolean;
  } = $props();

  let report = $state<Awaited<ReturnType<typeof request>>>();
  let issue = $state('');
  let busy = $state(false);
  let disposed = false;
  const stamp = (seconds: number) => new Date(seconds * 1000).toLocaleString();

  async function refresh(check: boolean) {
    if (busy) return;
    busy = true;
    issue = '';
    report = undefined;
    const owner = profile;
    try {
      const result = await request(owner, check);
      if (!disposed && owner === profile) report = result;
    } catch (error) {
      if (!disposed && owner === profile) issue = String(error);
    } finally {
      busy = false;
    }
  }

  onMount(() => {
    void refresh(false);
    return () => {
      disposed = true;
    };
  });
</script>

<section aria-label="Axiom governance">
  <h3>Axiom · Coding workers</h3>
  <p>
    Coding unavailable. Workers need verified policy and hooks before the first task request. Chat remains
    available.
  </p>
  {#if busy}
    <p role="status">Checking local worker state…</p>
  {:else if issue}
    <p role="alert">{issue}</p>
  {/if}
  {#if activity}
    <p>Worker checks add five diagnostic decisions. Match a board refusal by its run and attempt.</p>
    {#each report?.receipts ?? [] as entry}
      <details>
        <summary>{entry.route} · {entry.decision} · {stamp(entry.checked)}</summary>
        <dl>
          <dt>Sequence</dt>
          <dd>{entry.sequence}</dd>
          <dt>Worker session</dt>
          <dd>{entry.session}</dd>
          <dt>Run</dt>
          <dd>{entry.run}</dd>
          <dt>Attempt</dt>
          <dd>{entry.attempt}</dd>
          <dt>Process instance</dt>
          <dd>{entry.instance}</dd>
          <dt>Expected</dt>
          <dd>{entry.expected ?? 'No approved release'}</dd>
          <dt>Observed</dt>
          <dd>{entry.observed ?? 'No verified load'}</dd>
        </dl>
      </details>
    {:else}
      {#if report}<p>Check workers in Settings → Governance to see local admission decisions.</p>{/if}
    {/each}
  {:else}
    <dl>
      <dt>Approved release</dt>
      <dd>{report?.approved ?? 'None verified'}</dd>
      <dt>Installed adapter</dt>
      <dd>{report?.installed ?? (report ? 'Not installed' : 'Unknown')}</dd>
      <dt>Loaded adapter</dt>
      <dd>{report?.loaded ?? 'No verified load'}</dd>
      <dt>Last decision</dt>
      <dd>{report?.receipts[0] ? stamp(report.receipts[0].checked) : 'None recorded'}</dd>
    </dl>
    {#if report}
      <p>Unavailable routes · {report.routes.join(', ')}</p>
    {/if}
    <p>
      Current releases lack a qualified pre-execution check. After a compatible installation, recheck each
      route. No tasks, models or personal files are used.
    </p>
    <ButtonAtom disabled={busy} onclick={() => refresh(true)}>Check workers</ButtonAtom>
  {/if}
</section>

<style>
  section {
    margin-block: 20px;
  }
  p,
  dt {
    color: var(--muted);
    line-height: 1.5;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 18px;
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  details {
    border-top: 1px solid var(--line);
    padding-block: 10px;
  }
  summary {
    cursor: pointer;
  }
</style>
