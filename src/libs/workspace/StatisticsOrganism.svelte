<script lang="ts">
  import type { Conversation } from '../runtime';
  import { ButtonAtom } from '../ui/button';
  import { ActivityMolecule } from '../memory';
  let { session }: { session: Conversation } = $props();
  const usage = $derived(session.snapshot?.usage ?? session.setup?.usage);
  const activity = $derived(usage?.settled && !session.operation ? session.activity() : null);
  let confirming = $state(false);
  let clearing = $state(false);
  let status = $state('');
  async function clear() {
    clearing = true;
    try {
      await session.clearUsage();
      status = 'Local usage cleared.';
    } catch (e) {
      status = String(e);
    } finally {
      confirming = clearing = false;
    }
  }
</script>

<h3>Current profile · Local conversation</h3>
{#if usage}
  <dl>
    <dt>Settled turns</dt>
    <dd>{usage.settled.toLocaleString()}</dd>
    <dt>Reported tokens</dt>
    <dd>{usage.tokens?.toLocaleString() ?? 'Unknown'}</dd>
  </dl>
  {#if usage.settled}
    {#if usage.input != null && usage.output != null}
      <p>{usage.input.toLocaleString()} input · {usage.output.toLocaleString()} output</p>
    {/if}
    <p>
      {usage.covered} of {usage.settled} turns reported both input and output tokens. The total excludes incomplete
      reports.
    </p>
    <progress aria-label="Token reporting coverage" value={usage.covered} max={usage.settled}></progress>
  {:else}
    <p>Usage appears after Hermes confirms the first completed turn.</p>
  {/if}
  {#if activity}
    {#await activity}
      <p>Loading retained activity…</p>
    {:then days}
      <ActivityMolecule {days} />
    {:catch}
      <p>Daily activity unavailable. Reopen Statistics after the current operation finishes.</p>
    {/await}
  {/if}
  <h3>Stored on this PC</h3>
  <p>
    Usage is stored separately from operation IDs, message hashes and outcomes. Hermes keeps the conversation
    in Atrium’s separate home.
  </p>
  {#if confirming}
    <p>
      Remove this profile’s local usage totals and daily activity? This cannot be undone. Your conversation
      and pending work will be kept.
    </p>
    <ButtonAtom disabled={clearing} onclick={() => (confirming = false)}>Keep totals</ButtonAtom>
    <ButtonAtom disabled={clearing} onclick={clear}>Remove totals</ButtonAtom>
  {:else if usage.settled}
    <ButtonAtom
      disabled={!!session.operation}
      onclick={() => {
        confirming = true;
        status = '';
      }}>Clear usage…</ButtonAtom
    >
  {/if}
  {#if status}<p role="status">{status}</p>{/if}
{:else}
  <p>Usage data is unavailable. Check your connection and local storage.</p>
{/if}

<style>
  dt {
    font-size: 14px;
    color: var(--muted);
  }
  dd {
    font-size: 26px;
    margin: 6px 0 20px;
  }
  progress {
    width: 100%;
    accent-color: #c3ceda;
  }
</style>
