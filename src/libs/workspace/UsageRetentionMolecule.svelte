<script lang="ts">
  import type { Conversation } from '../runtime';
  import { ButtonAtom } from '../ui/button';
  let { session, settled }: { session: Conversation; settled: number } = $props();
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

<footer>
  <div>
    <h4>Stored on this PC</h4>
    <p>
      Clearing statistics keeps the operation IDs and outcomes needed to prevent duplicate work. Hermes keeps
      the conversation in Atrium’s separate home.
    </p>
  </div>
  {#if confirming}
    <p>
      Remove this profile’s totals, model breakdown and daily activity? This cannot be undone. Your
      conversation and pending work will be kept.
    </p>
    <ButtonAtom disabled={clearing} onclick={() => (confirming = false)}>Keep totals</ButtonAtom>
    <ButtonAtom disabled={clearing || !!session.operation} onclick={clear}>Remove totals</ButtonAtom>
  {:else if settled}
    <ButtonAtom
      disabled={!!session.operation}
      onclick={() => {
        confirming = true;
        status = '';
      }}>Clear usage…</ButtonAtom
    >
  {/if}
</footer>
<div role="status">{status}</div>

<style>
  h4 {
    margin: 0;
    font-size: 16px;
  }
  p {
    margin: 6px 0;
    color: var(--muted);
  }
  footer {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    padding: 22px 0;
    margin-top: 20px;
    border-top: 1px solid var(--line);
  }
  footer div {
    flex: 1 1 65%;
  }
  footer p {
    max-width: 76ch;
    font-size: 13px;
  }
</style>
