<script lang="ts">
  import type { RehearsalReport, Services } from '../native';
  let { report, broker }: { report?: RehearsalReport; broker?: Services['limits']['rehearse'] } = $props();
  let stored = $state.raw<RehearsalReport>();
  let error = $state(false);
  const current = $derived(report ?? stored);
  const usd = (v: number) => '$' + (v / 1_000_000).toFixed(4);
  async function load() {
    if (!broker) return;
    error = false;
    try {
      stored = await broker({ action: 'status' });
    } catch {
      stored = undefined;
      error = true;
    }
  }
</script>

<section aria-label="Rehearsal budget">
  {#if broker}
    <h4>Live voice · Off</h4>
    <p>
      Shared example ledger only. No account charges. Clearing usage leaves limits and reservations intact.
    </p>
    <button type="button" onclick={load}>Check rehearsal budget</button>
    {#if error}<p role="alert">Budget unavailable. Voice remains local.</p>{/if}
  {/if}
  {#if current}
    <p>Estimated ceiling {usd(current.proposed)} per example · {current.zone} · USD</p>
    {#each [current.day, current.month] as p, i}
      <p>
        <strong>{i ? 'Month' : 'Day'} · {usd(p.remaining)} left</strong>
        {p.warned ? ' · Warning' : ''}<br />Reserved {usd(p.reserved)} · Settled {usd(p.settled)} · Resets {p.reset}
      </p>
    {/each}
    {#if current.last}<p>Last closure · {current.last}</p>{/if}
  {/if}
</section>

<style>
  p {
    color: var(--muted);
    line-height: 1.55;
    font-size: 12px;
  }
  strong {
    color: var(--text);
  }
</style>
