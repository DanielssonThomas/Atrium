<script lang="ts">
  import { ButtonAtom } from '../ui/button';
  import { downloadCsv } from '../memory';
  import { plan, reportCsv } from './plan';

  let {
    active,
    hits,
    calibrated,
    phrase,
  }: { active: boolean; hits: number; calibrated: boolean; phrase: string } = $props();
  const counts = $state<number[]>([]);
  let start = $state<number | null>(null);
  let notice = $state('');
  const step = $derived(plan[counts.length]);
  const intended = plan.filter((p) => p.kind === 'intended').length;
  const misses = $derived(counts.slice(0, intended).filter((n) => n === 0).length);
  const falseHits = $derived(counts.slice(intended).reduce((a, b) => a + b, 0));
  const extras = $derived(counts.slice(0, intended).reduce((sum, hits) => sum + Math.max(0, hits - 1), 0));
  $effect.pre(() => {
    if (start !== null && (!active || hits < start)) {
      start = null;
      notice = 'Attempt interrupted. Repeat it when ready.';
    }
  });
  function attempt() {
    if (!active || !step) return;
    if (start === null) {
      start = hits;
      notice = '';
    } else {
      const count = hits - start;
      if (count < 0) return;
      counts.push(count);
      notice = `Attempt ${counts.length} recorded · ${count} ${count === 1 ? 'hit' : 'hits'}.`;
      start = null;
    }
  }
  function undo() {
    if (start === null) counts.pop();
    start = null;
    notice = 'Repeat the current attempt.';
  }
</script>

<section aria-label="Guided wake trials">
  <header>
    <strong>{counts.length} of {plan.length} attempts</strong>
    <span>{calibrated ? 'Calibrated' : 'Uncalibrated'}</span>
  </header>
  <progress aria-label="Completed attempts" value={counts.length} max={plan.length}></progress>
  {#if step}
    <p>
      <strong>{step.kind === 'intended' ? `Say “${phrase}”` : 'No wake intended'}</strong> · {step.delivery}
    </p>
    <p>{step.condition} · {step.distance === 'Any' ? 'Any distance' : step.distance}</p>
    <p>
      Start the attempt, {step.delivery === 'Speaker playback' ? 'play one clip' : 'speak once'}, then wait a
      moment before finishing.
    </p>
  {:else}
    <p>
      Script finished. Review each condition in the export. These counts alone do not qualify the detector.
    </p>
  {/if}
  <div>
    {#if step}<ButtonAtom disabled={!active} onclick={attempt}
        >{start === null ? 'Start attempt' : 'Finish attempt'}</ButtonAtom
      >{/if}
    {#if counts.length || start !== null}
      <ButtonAtom onclick={undo}>{start !== null ? 'Cancel attempt' : 'Undo last'}</ButtonAtom>
    {/if}
    <ButtonAtom
      disabled={!counts.length || start !== null}
      onclick={() => downloadCsv('wake-trials.csv', reportCsv(counts, calibrated))}
      >Export attempts</ButtonAtom
    >
  </div>
  <p role="status">{start === null ? notice : `In progress · ${hits - start} hits`}</p>
  {#if counts.length}
    <p>
      Missed {misses} of {Math.min(counts.length, intended)} intended wakes · {extras} extra {extras === 1
        ? 'hit'
        : 'hits'}
    </p>
    {#if counts.length > intended}<p>
        {falseHits} false activations in {counts.length - intended} negative trials
      </p>{/if}
  {/if}
</section>

<style>
  section {
    border-top: 1px solid var(--line);
    padding-top: 16px;
  }
  header,
  div {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }
  header {
    justify-content: space-between;
  }
  progress {
    width: 100%;
    accent-color: var(--pearl);
    margin-top: 8px;
  }
  p,
  span {
    color: var(--muted);
    line-height: 1.5;
  }
  strong {
    color: var(--text);
  }
</style>
