<script lang="ts">
  import { onMount } from 'svelte';
  import { ButtonAtom } from '../../ui/button';
  import type { BoardCheck, Services } from '../../native';
  import GovernanceMolecule from './GovernanceMolecule.svelte';

  let {
    profile,
    name,
    services,
  }: {
    profile: string;
    name: string;
    services: Pick<Services, 'kanban' | 'governance'>;
  } = $props();

  let check = $state<BoardCheck | null>(null);
  let preview = $state(false);
  let busy = $state(false);
  let inspected = $state(false);
  let issue = $state('');
  let disposed = false;
  let timer: ReturnType<typeof setTimeout>;
  const labels = {
    checking: 'Checking',
    working: 'Working',
    stale: 'Heartbeat stale',
    blocked: 'Blocked',
    cancelled: 'Cancelled',
    completed: 'Completed',
  };
  const ongoing = $derived(check && ['working', 'checking', 'stale'].includes(check.phase));
  const canStart = $derived(!check || check.phase === 'completed' || check.phase === 'cancelled');
  const timestamp = (value: number) => new Date(value * 1000).toLocaleString();

  async function update(action: 'status' | 'start' | 'cancel') {
    if (busy || disposed) return;
    busy = true;
    issue = '';
    preview = false;
    clearTimeout(timer);
    try {
      const next = await services.kanban(profile, action, check);
      if (disposed) return;
      check = next;
      if (next && (next.phase === 'working' || next.phase === 'checking')) {
        timer = setTimeout(() => update('status'), 2500);
      }
    } catch (error) {
      issue = String(error);
    } finally {
      busy = false;
      inspected = true;
    }
  }

  onMount(() => {
    void update('status');
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  });
</script>

<section aria-label="Kanban activity">
  <header>
    <h3>{name} · Independent work</h3>
    <ButtonAtom disabled={busy} onclick={() => update('status')}>Refresh</ButtonAtom>
  </header>
  <article>
    <h4>Kanban continuity check</h4>
    <p role="status">
      {issue ? 'Status unavailable' : check ? labels[check.phase] : busy ? 'Checking' : 'No check yet'}
    </p>
    {#if issue}
      <p role="alert">{issue}</p>
    {:else if check}
      <dl>
        <dt>Task</dt>
        <dd>{check.task}</dd>
        <dt>Attempt</dt>
        <dd>{check.attempt ?? 'Waiting for claim'}</dd>
        <dt>Worker PID</dt>
        <dd>{check.worker ?? 'Waiting for binding'}</dd>
        <dt>Operation</dt>
        <dd>{check.operation}</dd>
        {#if check.heartbeat}
          <dt>Last heartbeat</dt>
          <dd>{timestamp(check.heartbeat)}</dd>
          <dt>Board samples</dt>
          <dd>{check.samples} of 6</dd>
        {/if}
        {#if check.ended}<dt>Ended</dt>
          <dd>{timestamp(check.ended)}</dd>{/if}
      </dl>
      {#if check.phase === 'completed'}
        <p>All six integrity checks passed. Hermes recorded one completed run.</p>
      {:else if check.phase === 'stale' || check.phase === 'blocked'}
        <p>Completion is unconfirmed. Inspect this task in Hermes before taking further action.</p>
      {/if}
      {#if ongoing && check.attempt}
        <ButtonAtom disabled={busy} onclick={() => update('cancel')}>Cancel check</ButtonAtom>
      {/if}
    {/if}
    {#if !issue && canStart}
      {#if preview}
        <p>
          Approve one local task for {name}? An independent worker checks this profile’s isolated Kanban board
          six times over 15 seconds and saves the result. It can finish after you exit. No model, personal
          files or external services are used.
        </p>
        <ButtonAtom disabled={busy} onclick={() => update('start')}>Approve check</ButtonAtom>
        <ButtonAtom onclick={() => (preview = false)}>Dismiss</ButtonAtom>
      {:else}
        <ButtonAtom disabled={busy} onclick={() => (preview = true)}>Preview check</ButtonAtom>
      {/if}
    {/if}
  </article>
  {#if inspected}
    <GovernanceMolecule {profile} request={services.governance} activity />
  {/if}
</section>

<style>
  section {
    max-width: 760px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  article {
    border: 1px solid var(--line);
    border-radius: 16px;
    padding: 22px;
    background: #ffffff06;
  }
  h4 {
    margin: 0;
  }
  p,
  dt {
    color: var(--muted);
    line-height: 1.5;
  }
  p[role='status'] {
    color: var(--pearl);
    font-size: 20px;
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
</style>
