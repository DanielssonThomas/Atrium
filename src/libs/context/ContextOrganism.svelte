<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import ContinuityMolecule from './ContinuityMolecule.svelte';
  import type { Compression } from '../native';
  import { contextUsage } from './contextUsage';

  let {
    profile,
    session,
    tokens,
    limit,
    source,
    busy,
    restart,
    renew,
    handoff,
    compression,
    refresh,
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
    renew?: (expected: string, note: string) => Promise<void>;
    handoff?: string | null;
    compression?: (expected: string, percent?: number, previous?: number) => Promise<Compression>;
    refresh?: () => Promise<void>;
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
  <h3>{profile}</h3>
  {#if usage.percent != null && usage.capacity != null && usage.used != null}
    <strong>{usage.percent}% occupied</strong>
    <progress aria-label="Context occupancy" value={Math.min(usage.used, usage.capacity)} max={usage.capacity}
    ></progress>
  {:else if usage.used == null}
    <p class="notice">Context usage is unknown. Hermes hasn’t reported a live reading for this session.</p>
  {/if}
  {#if usage.used != null}<p>Reported tokens: {usage.used.toLocaleString()}</p>{/if}
  {#if usage.capacity != null || usage.used != null}
    <p>Context window: {usage.capacity?.toLocaleString() ?? 'Unknown'}</p>
  {/if}
  {#if usage.remaining != null}<p>Remaining: {usage.remaining.toLocaleString()}</p>{/if}
  {#if source}<p>Source: {source}</p>{/if}
  {#if observation}<p>Observed: {observation}</p>{/if}
  {#if input != null || output != null}
    <div class="turn">
      <p>Last turn input: {input?.toLocaleString() ?? 'Unavailable'}</p>
      <p>Last turn output: {output?.toLocaleString() ?? 'Unavailable'}</p>
      <small>These token counts cover one turn. Window usage can differ.</small>
    </div>
  {/if}
  <details>
    <summary>Session details</summary>
    <p>Session: {session || 'Unknown'}</p>
  </details>
  {#if handoff}
    <article>
      <h4>Next message includes this handoff</h4>
      <p style="white-space: pre-wrap; overflow-wrap: anywhere">{handoff}</p>
    </article>
  {/if}
  {#if confirming}
    <p>
      Start a fresh conversation? Messages, approvals and handoff do not transfer. Your profile, usage, memory
      and earlier records remain.{hasDraft ? ' Your draft is retained.' : ''}
    </p>
    <ButtonAtom disabled={pending} onclick={() => (confirming = false)}>Cancel</ButtonAtom>
    <ButtonAtom disabled={pending || busy || !session} onclick={start}>Start fresh conversation</ButtonAtom>
  {:else}
    {#key session}
      <ContinuityMolecule {session} {busy} {renew} {compression} {refresh} />
    {/key}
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
  h3 {
    margin-top: 0;
  }
  .notice,
  small {
    color: var(--muted);
    line-height: 1.55;
  }
  .turn {
    border-block: 1px solid #ffffff20;
    padding-bottom: 14px;
  }
  details {
    margin-block: 16px;
    overflow-wrap: anywhere;
  }
  summary {
    cursor: pointer;
  }
  progress {
    width: 100%;
    accent-color: var(--pearl);
  }
</style>
