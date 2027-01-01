<script lang="ts">
  import type { RouteFilter } from '../../native';
  let {
    clear,
    filter,
    turns,
  }: { clear: (f: RouteFilter) => Promise<void>; filter: RouteFilter; turns: number } = $props();
  let confirm = $state(false);
  let busy = $state(false);
  let problem = $state('');
  async function remove() {
    busy = true;
    try {
      await clear(filter);
    } catch {
      problem = 'Could not clear scoped usage. Wait for active work and try again.';
    } finally {
      busy = false;
      confirm = false;
    }
  }
</script>

{#if confirm}
  <p>
    Remove all measurements for {turns} matching turns in this profile, including child usage? Operation receipts
    and budgets stay intact. This is permanent.
  </p>
  <button type="button" disabled={busy} onclick={() => (confirm = false)}>Keep usage</button>
  <button type="button" disabled={busy} onclick={remove}>Remove matching usage</button>
{:else}
  <button type="button" onclick={() => (confirm = true)}>Clear filtered usage…</button>
{/if}
{#if problem}<p role="alert">{problem}</p>{/if}
