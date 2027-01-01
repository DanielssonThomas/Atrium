<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import { contextUsage } from './contextUsage';

  let {
    profile,
    session,
    tokens,
    limit,
    source,
    busy,
    restart,
    hasDraft,
    observed = null,
    lastInput = null,
    lastOutput = null,
  }: {
    profile: string;
    session: string;
    tokens: number | null;
    limit: number | null;
    source: string | null;
    busy: boolean;
    restart: (expected: string) => Promise<void>;
    hasDraft: boolean;
    observed?: number | null;
    lastInput?: number | null;
    lastOutput?: number | null;
  } = $props();
  let confirming = $state(false);
  let pending = $state(false);
  let error = $state('');
  let generation = 0;
  const usage = $derived(contextUsage(tokens, limit));
  const input = $derived(contextUsage(lastInput, null).used);
  const output = $derived(contextUsage(lastOutput, null).used);
  const observation = $derived(
    observed != null &&
      Number.isFinite(observed) &&
      observed >= 0 &&
      Number.isFinite(new Date(observed * 1000).getTime())
      ? new Date(observed * 1000).toLocaleString()
      : null,
  );
  $effect(() => {
    session;
    confirming = false;
    pending = false;
    error = '';
    generation += 1;
  });
  $effect(() => {
    if (busy) confirming = false;
  });
  async function start() {
    if (!confirming || pending || busy || !session) return;
    const expected = session;
    const current = generation;
    pending = true;
    error = '';
    try {
      await restart(expected);
      if (current === generation) confirming = false;
    } catch (e) {
      if (current === generation) error = String(e);
    } finally {
      if (current === generation) pending = false;
    }
  }
</script>

<section aria-label="Conversation context">
  <h3>Context · {profile}</h3>
  <p>Reported tokens: {usage.used?.toLocaleString() ?? 'Unknown'}</p>
  <p>Source: {source || 'Unknown'}</p>
  <p>Observed: {observation ?? 'Unknown'}</p>
  <p>Context window: {usage.capacity?.toLocaleString() ?? 'Unknown'}</p>
  <p>Remaining: {usage.remaining?.toLocaleString() ?? 'Unknown'}</p>
  {#if usage.percent != null && usage.capacity != null && usage.used != null}
    <p>{usage.percent}% occupied</p>
    <progress aria-label="Context occupancy" value={Math.min(usage.used, usage.capacity)} max={usage.capacity}
    ></progress>
  {:else}
    <p>Occupancy: Unknown</p>
  {/if}
  <p>Last turn input: {input?.toLocaleString() ?? 'Unknown'}</p>
  <p>Last turn output: {output?.toLocaleString() ?? 'Unknown'}</p>
  <details>
    <summary>Session details</summary>
    <p>Session: {session || 'Unknown'}</p>
  </details>
  {#if confirming}
    <p>
      Start a fresh conversation? Messages, approvals and handoff do not transfer. Your profile, usage, memory
      and earlier records remain.{hasDraft ? ' Your draft is retained.' : ''}
    </p>
    <ButtonAtom disabled={pending} onclick={() => (confirming = false)}>Cancel</ButtonAtom>
    <ButtonAtom disabled={pending || busy || !session} onclick={start}>Start fresh conversation</ButtonAtom>
  {:else}
    <ButtonAtom disabled={pending || busy || !session} onclick={() => (confirming = true)}
      >Start fresh…</ButtonAtom
    >
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
</section>

<style>
  section {
    width: 295px;
    max-width: 100%;
  }
  progress {
    width: 100%;
    accent-color: var(--pearl);
  }
</style>
