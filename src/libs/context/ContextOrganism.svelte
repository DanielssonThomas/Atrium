<script lang="ts">
  import { ButtonAtom } from '../ui/button';

  let {
    profile,
    session,
    tokens,
    limit,
    source,
    busy,
    restart,
    hasDraft,
  }: {
    profile: string;
    session: string;
    tokens: number | null;
    limit: number | null;
    source: string | null;
    busy: boolean;
    restart: (expected: string) => Promise<void>;
    hasDraft: boolean;
  } = $props();
  let confirming = $state(false);
  let pending = $state(false);
  let error = $state('');
  let generation = 0;
  const validTokens = $derived(tokens != null && Number.isFinite(tokens) && tokens >= 0 ? tokens : null);
  const validLimit = $derived(limit != null && Number.isFinite(limit) && limit > 0 ? limit : null);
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
  <p>Reported tokens: {validTokens?.toLocaleString() ?? 'Unknown'}</p>
  <p>Source: {source || 'Unknown'}</p>
  <p>Context window: {validLimit?.toLocaleString() ?? 'Unknown'}</p>
  {#if validTokens != null && validLimit != null}
    <p>{Math.round((100 * validTokens) / validLimit)}% occupied · last Hermes snapshot</p>
    <progress aria-label="Context occupancy" value={Math.min(validTokens, validLimit)} max={validLimit}
    ></progress>
  {/if}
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
